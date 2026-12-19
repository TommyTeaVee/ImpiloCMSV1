// Newsletter subscribers. Public: subscribe and unsubscribe. Staff: list, export, remove.
const prisma = require("../lib/prisma");
const { sendMail, isEmail, oneLine } = require("../lib/mailer");

const SITE = (process.env.SITE_URL || "https://impilomag.co.za").replace(/\/$/, "");
const API_PUBLIC = (process.env.API_PUBLIC_URL || "https://api.impilomag.co.za").replace(/\/$/, "");
const SOURCES = new Set(["magazine", "company-site", "games", "article", "import", "other"]);

const unsubscribeUrl = (token) => `${API_PUBLIC}/api/subscribers/unsubscribe?token=${encodeURIComponent(token)}`;

function welcomeText(name, token) {
  return `Hi ${name || "there"},

Thank you for subscribing to Impilo Magazine. We'll send you new issues, stories, events and features.

Read the latest issue: ${SITE}

Don't want these emails? Unsubscribe with one click: ${unsubscribeUrl(token)}

Impilo Magazine
${SITE}`;
}

// POST /api/subscribers   { email, fullName?, source? }   (public, rate limited)
async function subscribe(req, res) {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const fullName = oneLine(req.body?.fullName ?? req.body?.fullname ?? "", 120) || null;
    // the company site's box sends no source: tell it from the page it was sent from
    const fromCompanySite = /^https:\/\/co\.impilomag\.co\.za\//.test(String(req.get("referer") || ""));
    const source = SOURCES.has(req.body?.source) ? req.body.source : fromCompanySite ? "company-site" : "other";
    // bots fill every field; people never see this one
    if (req.body?.website) return res.json({ success: true });
    if (!isEmail(email)) return res.status(400).json({ success: false, message: "Please enter a valid email address." });

    const existing = await prisma.subscriber.findUnique({ where: { email } });
    if (existing && existing.status === "SUBSCRIBED") {
      return res.json({ success: true, already: true, message: "You're already subscribed. Thank you!" });
    }

    const saved = existing
      ? await prisma.subscriber.update({
          where: { email },
          data: { status: "SUBSCRIBED", unsubscribedAt: null, fullName: fullName || existing.fullName, source },
        })
      : await prisma.subscriber.create({ data: { email, fullName, source } });

    res.status(201).json({ success: true, message: "You're subscribed. Welcome to Impilo!" });

    sendMail({
      to: saved.email,
      subject: "Welcome to Impilo Magazine",
      text: welcomeText(saved.fullName, saved.unsubscribeToken),
      replyTo: "info@impilomag.co.za",
      headers: { "List-Unsubscribe": `<${unsubscribeUrl(saved.unsubscribeToken)}>` },
    }).catch(() => {});
  } catch (error) {
    console.error("Subscribe error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
}

const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0a08;color:#f4efe4;font:16px/1.6 Arial,sans-serif;padding:20px}main{max-width:460px;text-align:center}h1{font:700 30px Georgia,serif;color:#d4af37;margin:0 0 10px}a{color:#d4af37}</style></head>
<body><main>${body}</main></body></html>`;

// GET /api/subscribers/unsubscribe?token=...   (the link in every email)
async function unsubscribe(req, res) {
  const token = String(req.query.token || "");
  res.set("Content-Type", "text/html; charset=utf-8");
  try {
    const sub = token ? await prisma.subscriber.findUnique({ where: { unsubscribeToken: token } }) : null;
    if (!sub) return res.status(404).send(page("Link not found", `<h1>Link not found</h1><p>This unsubscribe link isn't valid. Email <a href="mailto:info@impilomag.co.za">info@impilomag.co.za</a> and we'll remove you.</p>`));
    if (sub.status !== "UNSUBSCRIBED") {
      await prisma.subscriber.update({ where: { id: sub.id }, data: { status: "UNSUBSCRIBED", unsubscribedAt: new Date() } });
    }
    return res.send(page("Unsubscribed", `<h1>You're unsubscribed</h1><p>We won't email you any more. Changed your mind? Sign up again any time on <a href="${SITE}">Impilo Magazine</a>.</p>`));
  } catch (error) {
    console.error("Unsubscribe error:", error);
    return res.status(500).send(page("Error", `<h1>Something went wrong</h1><p>Please try again, or email <a href="mailto:info@impilomag.co.za">info@impilomag.co.za</a>.</p>`));
  }
}

// GET /api/subscribers?q=&status=&page=   (staff)
async function listSubscribers(req, res) {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
    const pageNo = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const q = String(req.query.q || "").trim().slice(0, 80);
    const status = ["SUBSCRIBED", "UNSUBSCRIBED"].includes(req.query.status) ? req.query.status : undefined;
    const where = {
      ...(status ? { status } : {}),
      ...(q ? { OR: [{ email: { contains: q, mode: "insensitive" } }, { fullName: { contains: q, mode: "insensitive" } }] } : {}),
    };
    const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [total, active, newThisMonth, rows] = await Promise.all([
      prisma.subscriber.count({ where }),
      prisma.subscriber.count({ where: { status: "SUBSCRIBED" } }),
      prisma.subscriber.count({ where: { status: "SUBSCRIBED", createdAt: { gte: since30 } } }),
      prisma.subscriber.findMany({
        where, orderBy: { createdAt: "desc" }, skip: (pageNo - 1) * limit, take: limit,
        select: { id: true, email: true, fullName: true, source: true, status: true, createdAt: true, unsubscribedAt: true },
      }),
    ]);
    res.set("Cache-Control", "no-store");
    return res.json({ total, active, newThisMonth, page: pageNo, pages: Math.max(1, Math.ceil(total / limit)), subscribers: rows });
  } catch (error) {
    console.error("List subscribers error:", error);
    return res.status(500).json({ message: "Unable to load subscribers" });
  }
}

// GET /api/subscribers/export   (staff) — subscribed people as CSV, for a newsletter tool
async function exportSubscribers(req, res) {
  try {
    const rows = await prisma.subscriber.findMany({ where: { status: "SUBSCRIBED" }, orderBy: { createdAt: "asc" } });
    // a cell starting with = + - @ would run as a formula in Excel: prefix it with '
    const cell = (v) => {
      let s = String(v ?? "");
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [["email", "name", "source", "subscribed_on"].join(",")].concat(
      rows.map((r) => [r.email, r.fullName, r.source, r.createdAt.toISOString().slice(0, 10)].map(cell).join(","))
    );
    res.set("Content-Type", "text/csv; charset=utf-8");
    res.set("Content-Disposition", `attachment; filename="impilo-subscribers-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.set("Cache-Control", "no-store");
    return res.send("\uFEFF" + lines.join("\r\n"));
  } catch (error) {
    console.error("Export subscribers error:", error);
    return res.status(500).json({ message: "Unable to export subscribers" });
  }
}

// DELETE /api/subscribers/:id   (staff) — removes the person entirely (a POPIA deletion request)
async function deleteSubscriber(req, res) {
  try {
    const removed = await prisma.subscriber.deleteMany({ where: { id: String(req.params.id) } });
    if (!removed.count) return res.status(404).json({ message: "Subscriber not found" });
    return res.json({ message: "Subscriber removed" });
  } catch (error) {
    console.error("Delete subscriber error:", error);
    return res.status(500).json({ message: "Unable to remove the subscriber" });
  }
}

module.exports = { subscribe, unsubscribe, listSubscribers, exportSubscribers, deleteSubscriber };

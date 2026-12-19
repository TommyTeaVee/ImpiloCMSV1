// Contact form → saved here (the CMS Leads inbox) and emailed to the right team inbox.
// The sender gets a short confirmation. Saving comes first, so a failed email never loses a message.
const prisma = require("../lib/prisma");
const { sendMail, isEmail, oneLine } = require("../lib/mailer");

const TOPICS = {
  GENERAL: { label: "General question", inbox: "info@impilomag.co.za" },
  EDITORIAL: { label: "Story idea or correction", inbox: "info@impilomag.co.za" },
  ADVERTISING: { label: "Advertising or partnership", inbox: "sales@impilomag.co.za" },
  COVERAGE: { label: "Event coverage or live streaming", inbox: "sales@impilomag.co.za" },
  TALENT: { label: "Talent and the agency", inbox: "agency@impilomag.co.za" },
};
const STATUSES = ["NEW", "CONTACTED", "WON", "LOST", "SPAM"];
const text = (v, max) => String(v ?? "").trim().slice(0, max);

// POST /api/enquiries   (public, rate limited)
async function createEnquiry(req, res) {
  try {
    const b = req.body || {};
    if (b.website) return res.status(201).json({ success: true }); // hidden field: bots only

    const topic = TOPICS[b.topic] ? b.topic : "GENERAL";
    const name = oneLine(b.name, 120);
    const email = text(b.email, 254).toLowerCase();
    const phone = oneLine(b.phone, 40).replace(/[^\d+()\s-]/g, "");
    const company = oneLine(b.company, 160) || null;
    const message = text(b.message, 5000);
    const eventDate = oneLine(b.eventDate, 40) || null;
    const sourcePage = oneLine(b.sourcePage || req.get("referer") || "", 300) || null;

    const problems = [];
    if (!name) problems.push("your name");
    if (!isEmail(email) && phone.replace(/\D/g, "").length < 9) problems.push("an email address or phone number");
    if (message.length < 5) problems.push("a message");
    if (problems.length) return res.status(400).json({ success: false, message: `Please add ${problems.join(", ")}.` });

    const saved = await prisma.enquiry.create({
      data: { topic, name, email: isEmail(email) ? email : null, phone: phone || null, company, message, eventDate, sourcePage },
    });

    res.status(201).json({ success: true, message: "Thank you. Your message is with our team and we'll reply soon." });

    // emails after answering: the visitor doesn't wait for them
    const t = TOPICS[topic];
    const lines = [
      `New message from the website: ${t.label}`,
      "",
      `Name:    ${name}`,
      saved.email ? `Email:   ${saved.email}` : null,
      saved.phone ? `Phone:   ${saved.phone}` : null,
      company ? `Company: ${company}` : null,
      eventDate ? `Event date: ${eventDate}` : null,
      sourcePage ? `Sent from: ${sourcePage}` : null,
      "",
      message,
      "",
      "Open it in the CMS: https://impilomag.co.za/admin/leads",
    ].filter((l) => l !== null);

    const delivered = await sendMail({
      to: t.inbox,
      subject: `${t.label}: ${name}${company ? ` (${company})` : ""}`,
      text: lines.join("\n"),
      replyTo: saved.email || undefined,
      from: "Impilo website <no-reply@impilomag.co.za>",
    });
    if (delivered) await prisma.enquiry.update({ where: { id: saved.id }, data: { emailed: true } }).catch(() => {});

    if (saved.email) {
      await sendMail({
        to: saved.email,
        subject: "We received your message",
        replyTo: t.inbox,
        text: `Hi ${name},

Thank you for contacting Impilo. Your message about "${t.label.toLowerCase()}" is with our team, and we'll reply from ${t.inbox}, usually within a few working days.

Your message:
${message}

Impilo Magazine
https://impilomag.co.za`,
      });
    }
  } catch (error) {
    console.error("Create enquiry error:", error);
    if (!res.headersSent) res.status(500).json({ success: false, message: "Something went wrong. Please try again or email info@impilomag.co.za." });
  }
}

// GET /api/enquiries?status=&topic=&q=&page=   (staff)
async function listEnquiries(req, res) {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const q = text(req.query.q, 80);
    const where = {
      ...(STATUSES.includes(req.query.status) ? { status: req.query.status } : { status: { not: "SPAM" } }),
      ...(TOPICS[req.query.topic] ? { topic: req.query.topic } : {}),
      ...(q
        ? { OR: ["name", "email", "company", "message"].map((f) => ({ [f]: { contains: q, mode: "insensitive" } })) }
        : {}),
    };
    const [total, counts, rows] = await Promise.all([
      prisma.enquiry.count({ where }),
      prisma.enquiry.groupBy({ by: ["status"], _count: { id: true } }),
      prisma.enquiry.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * limit, take: limit }),
    ]);
    res.set("Cache-Control", "no-store");
    return res.json({
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count.id])),
      topics: Object.fromEntries(Object.entries(TOPICS).map(([k, v]) => [k, v.label])),
      enquiries: rows,
    });
  } catch (error) {
    console.error("List enquiries error:", error);
    return res.status(500).json({ message: "Unable to load enquiries" });
  }
}

// PATCH /api/enquiries/:id   { status?, notes?, followUpAt? }   (staff)
async function updateEnquiry(req, res) {
  try {
    const data = {};
    if (req.body?.status !== undefined) {
      if (!STATUSES.includes(req.body.status)) return res.status(400).json({ message: "Unknown status" });
      data.status = req.body.status;
    }
    if (req.body?.notes !== undefined) data.notes = text(req.body.notes, 5000) || null;
    if (req.body?.followUpAt !== undefined) {
      const d = req.body.followUpAt ? new Date(req.body.followUpAt) : null;
      if (d && Number.isNaN(d.getTime())) return res.status(400).json({ message: "Invalid follow-up date" });
      data.followUpAt = d;
    }
    const updated = await prisma.enquiry.update({ where: { id: String(req.params.id) }, data });
    return res.json({ enquiry: updated });
  } catch (error) {
    if (error?.code === "P2025") return res.status(404).json({ message: "Enquiry not found" });
    console.error("Update enquiry error:", error);
    return res.status(500).json({ message: "Unable to update the enquiry" });
  }
}

// DELETE /api/enquiries/:id   (admin/editor) — e.g. a POPIA deletion request
async function deleteEnquiry(req, res) {
  try {
    const removed = await prisma.enquiry.deleteMany({ where: { id: String(req.params.id) } });
    if (!removed.count) return res.status(404).json({ message: "Enquiry not found" });
    return res.json({ message: "Enquiry deleted" });
  } catch (error) {
    console.error("Delete enquiry error:", error);
    return res.status(500).json({ message: "Unable to delete the enquiry" });
  }
}

module.exports = { createEnquiry, listEnquiries, updateEnquiry, deleteEnquiry, TOPICS };

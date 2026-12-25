// CMS → Models → Applications: model applications from apply.impilomag.co.za.
// They stay in the registration database (read and updated through src/lib/regDb.js); the CMS keeps its own
// notes and the link to the model page made from an application (ApplicationReview).
//   GET    /api/applications              list (?status=pending|shortlisted|approved|rejected)
//   GET    /api/applications/:id          one application with every photo
//   PATCH  /api/applications/:id          { status?, notes?, notify? }   notify = email the applicant
//   POST   /api/applications/:id/accept   creates a draft model page from it (story, photos, comp card, socials)
const prisma = require("../lib/prisma");
const { regDb } = require("../lib/regDb");
const { normalizeMediaUrl } = require("../lib/mediaUrl");
const { sendMail, isEmail } = require("../lib/mailer");

const STATUSES = ["pending", "shortlisted", "approved", "rejected"];
const AGENCY = process.env.MODEL_BOOKING_EMAIL || "agency@impilomag.co.za";
const PHOTO_FIELDS = [
  ["profileImage", "Profile"], ["fullBodyImage", "Full body"], ["fullDress", "Dress"], ["fullShorts", "Shorts"],
  ["fullJeans", "Jeans"], ["closeForward", "Close-up, front"], ["closeLeft", "Close-up, left"], ["closeRight", "Close-up, right"],
  ["sportswear", "Sportswear"], ["summerwear", "Summerwear"], ["swimwear", "Swimwear"],
];

const url = (v) => (v ? normalizeMediaUrl(v) : null);
const ageOf = (dob) => {
  if (!dob) return null;
  const d = new Date(dob);
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  if (now < new Date(now.getFullYear(), d.getMonth(), d.getDate())) a -= 1;
  return a;
};
const photosOf = (r) => [
  ...PHOTO_FIELDS.filter(([f]) => r[f]).map(([f, label]) => ({ field: f, label, url: url(r[f]) })),
  ...(r.extraImages || []).filter(Boolean).map((u, i) => ({ field: "extra", label: `Extra ${i + 1}`, url: url(u) })),
].filter((p) => p.url);

const cm = (v) => (v || v === 0 ? (v < 3 ? `${Math.round(v * 100)} cm` : `${Math.round(v)} cm`) : null);
function statsOf(r) {
  return [
    ["Height", cm(r.height)], ["Bust", cm(r.bust)], ["Waist", cm(r.waist)], ["Hips", cm(r.hips)],
    ["Shoe", r.shoe], ["Hair", r.hairColor], ["Eyes", r.eyeColor],
  ].filter(([, v]) => v);
}

const handleLink = (base, v) => {
  const s = String(v || "").trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s.replace(/^http:/i, "https:");
  return base + s.replace(/^@/, "");
};

async function reviewsFor(ids) {
  if (!ids.length) return {};
  const rows = await prisma.applicationReview.findMany({ where: { registrationId: { in: ids } } });
  return Object.fromEntries(rows.map((r) => [r.registrationId, r]));
}

function fail(res, error, what) {
  console.error(`${what} error:`, error.message);
  if (error.status === 503) return res.status(503).json({ message: "The CMS can't reach the applications yet: add REG_DATABASE_URL to the backend's .env (see the deploy steps)." });
  return res.status(500).json({ message: `Unable to ${what.toLowerCase()}` });
}

// GET /api/applications
async function listApplications(req, res) {
  try {
    const { rows } = await regDb().query(
      `SELECT id, "createdAt", "fullName", email, phone, dob, gender, "modelType", height, status, "profileImage", "fullBodyImage", instagram
         FROM "Registration" ORDER BY "createdAt" DESC`
    );
    const reviews = await reviewsFor(rows.map((r) => r.id));
    const counts = { all: rows.length, pending: 0, shortlisted: 0, approved: 0, rejected: 0 };
    rows.forEach((r) => { const s = STATUSES.includes(r.status) ? r.status : "pending"; counts[s] += 1; });
    const want = STATUSES.includes(req.query.status) ? req.query.status : null;
    const applications = rows
      .filter((r) => !want || (STATUSES.includes(r.status) ? r.status : "pending") === want)
      .map((r) => ({
        id: r.id, createdAt: r.createdAt, name: r.fullName, email: r.email, phone: r.phone, gender: r.gender,
        age: ageOf(r.dob), modelType: r.modelType, height: cm(r.height),
        status: STATUSES.includes(r.status) ? r.status : "pending",
        photo: url(r.profileImage) || url(r.fullBodyImage),
        instagram: r.instagram || null,
        hasNotes: Boolean(reviews[r.id]?.notes), articleId: reviews[r.id]?.articleId || null,
      }));
    return res.json({ applications, counts });
  } catch (error) {
    return fail(res, error, "Load applications");
  }
}

async function loadOne(id) {
  const { rows } = await regDb().query('SELECT * FROM "Registration" WHERE id = $1', [id]);
  return rows[0] || null;
}

// GET /api/applications/:id
async function getApplication(req, res) {
  try {
    const r = await loadOne(req.params.id);
    if (!r) return res.status(404).json({ message: "Application not found" });
    const review = await prisma.applicationReview.findUnique({ where: { registrationId: r.id } });
    let article = null;
    if (review?.articleId) {
      article = await prisma.article.findUnique({ where: { id: review.articleId }, select: { id: true, slug: true, status: true, title: true } });
    }
    return res.json({
      application: {
        id: r.id, createdAt: r.createdAt, name: r.fullName, email: r.email, phone: r.phone, dob: r.dob, age: ageOf(r.dob),
        gender: r.gender, modelType: r.modelType, bio: r.bio, allergiesOrSkin: r.allergiesOrSkin,
        portfolio: r.portfolio, agency: r.agency, visualArts: r.visualArts || [],
        weight: r.weight, stats: statsOf(r),
        socials: {
          instagram: handleLink("https://instagram.com/", r.instagram),
          tiktok: handleLink("https://www.tiktok.com/@", r.tiktok),
          facebook: handleLink("https://facebook.com/", r.facebook),
        },
        status: STATUSES.includes(r.status) ? r.status : "pending",
        photos: photosOf(r),
        notes: review?.notes || "",
        article,
      },
    });
  } catch (error) {
    return fail(res, error, "Load the application");
  }
}

function statusEmail(r, status) {
  const first = String(r.fullName || "").split(/\s+/)[0] || "there";
  if (status === "approved") {
    return {
      subject: "Welcome to Impilo Models",
      text: `Hi ${first},

Thank you for applying to Impilo Models. We loved your application and we'd like to work with you.

We're preparing your model page on impilomag.co.za and will be in touch soon about your profile, photos and next steps. If you have new photos, videos or a showreel, reply to this email with links.

Welcome to Impilo.

Impilo Models
${AGENCY} · impilomag.co.za/models`,
    };
  }
  if (status === "rejected") {
    return {
      subject: "Your Impilo Models application",
      text: `Hi ${first},

Thank you for applying to Impilo Models and for the time you put into your application.

We aren't able to take your application further right now. This isn't a judgement of you: we work on a small number of profiles at a time, matched to the jobs we have. You're welcome to apply again in six months with new photos.

We wish you every success.

Impilo Models
${AGENCY}`,
    };
  }
  return null;
}

// PATCH /api/applications/:id   { status?, notes?, notify? }
async function updateApplication(req, res) {
  try {
    const r = await loadOne(req.params.id);
    if (!r) return res.status(404).json({ message: "Application not found" });
    const { status, notes, notify } = req.body || {};
    let emailed = false;
    if (status !== undefined) {
      if (!STATUSES.includes(status)) return res.status(400).json({ message: "Unknown status" });
      await regDb().query('UPDATE "Registration" SET status = $1, "updatedAt" = now() WHERE id = $2', [status, r.id]);
      const mail = notify && status !== r.status ? statusEmail(r, status) : null;
      if (mail && isEmail(r.email)) {
        emailed = await sendMail({ to: r.email, subject: mail.subject, text: mail.text, replyTo: AGENCY, from: `Impilo Models <${AGENCY}>` });
      }
    }
    if (notes !== undefined) {
      const clean = typeof notes === "string" ? notes.slice(0, 4000) : "";
      await prisma.applicationReview.upsert({
        where: { registrationId: r.id },
        update: { notes: clean, reviewedById: req.user?.id || null },
        create: { registrationId: r.id, notes: clean, reviewedById: req.user?.id || null },
      });
    }
    return res.json({ ok: true, emailed });
  } catch (error) {
    return fail(res, error, "Update the application");
  }
}

const slugify = (s) => String(s || "model").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "model";

async function mediaFor(link, name, caption) {
  const found = await prisma.mediaAsset.findFirst({ where: { url: link } });
  if (found) return found.id;
  const made = await prisma.mediaAsset.create({
    data: { type: "IMAGE", provider: "R2", url: link, filename: decodeURIComponent(link.split("/").pop() || "photo.jpg"), caption: caption || null, altText: name },
  });
  return made.id;
}

// POST /api/applications/:id/accept — a draft model page from the application
async function acceptApplication(req, res) {
  try {
    const r = await loadOne(req.params.id);
    if (!r) return res.status(404).json({ message: "Application not found" });
    const existing = await prisma.applicationReview.findUnique({ where: { registrationId: r.id } });
    if (existing?.articleId) {
      const a = await prisma.article.findUnique({ where: { id: existing.articleId }, select: { id: true } });
      if (a) return res.json({ articleId: a.id, existed: true });
    }

    const name = String(r.fullName || "").trim() || "New model";
    let slug = slugify(name);
    for (let n = 2; await prisma.article.findUnique({ where: { slug }, select: { id: true } }); n += 1) slug = `${slugify(name)}-${n}`;

    const photos = photosOf(r);
    const hero = photos.find((p) => p.field === "fullBodyImage") || photos[0];
    const portrait = photos.find((p) => p.field === "profileImage" && p !== hero) || photos.find((p) => p !== hero);
    const L = (role) => ({ editorialLayout: { role, template: "MODEL_EDITORIAL", theme: "BROWN_NUDE" } });
    const typeLabel = r.modelType === "InHouse" ? "Impilo in-house model" : "Featured model";
    const bio = String(r.bio || "").split(/\n{2,}|\r\n\r\n/).map((s) => s.trim()).filter(Boolean);
    const blocks = [
      { type: "TEXT", content: { text: "IMPILO MODELS", ...L("eyebrow") } },
      { type: "HEADING", content: { text: name, ...L("title") } },
      { type: "TEXT", content: { text: typeLabel, ...L("deck") } },
    ];
    if (hero) blocks.push({ type: "IMAGE", content: L("hero"), mediaId: await mediaFor(hero.url, name, hero.label) });
    if (portrait) blocks.push({ type: "IMAGE", content: L("portrait"), mediaId: await mediaFor(portrait.url, name, portrait.label) });
    (bio.length ? bio : [`Write ${name.split(/\s+/)[0]}'s story here: where they're from, what drives them, the shows and shoots they've done, and what's next.`])
      .forEach((text) => blocks.push({ type: "TEXT", content: { text, ...L("body-full") } }));

    const authorId = req.user?.id
      || (await prisma.user.findFirst({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true } }))?.id;
    const article = await prisma.article.create({
      data: {
        title: name, slug, excerpt: typeLabel, status: "DRAFT", authorId,
        wordCount: blocks.reduce((n, b) => n + (b.content.text ? b.content.text.split(/\s+/).length : 0), 0),
        blocks: { create: blocks.map((b, position) => ({ ...b, position })) },
      },
      select: { id: true },
    });

    const socials = {};
    for (const [k, base] of [["instagram", "https://instagram.com/"], ["tiktok", "https://www.tiktok.com/@"], ["facebook", "https://facebook.com/"]]) {
      const l = handleLink(base, r[k]);
      if (l) socials[k] = l;
    }
    if (r.portfolio && /^https?:\/\//i.test(r.portfolio)) socials.website = r.portfolio.replace(/^http:/i, "https:");
    await prisma.modelProfile.create({
      data: {
        articleId: article.id,
        coverUrl: (hero || portrait)?.url || null,
        coverLines: [],
        categories: r.modelType === "InHouse" && (r.visualArts || []).length ? ["editorial", "creative"] : ["editorial"],
        stats: statsOf(r),
        socials,
        representation: r.modelType === "InHouse" ? "inhouse" : "featured",
        agencyName: r.modelType === "InHouse" ? null : (r.agency || null),
        portfolio: photos.map((p) => ({ kind: "image", url: p.url, poster: "", title: "", caption: "", category: /close/i.test(p.label) ? "studio" : "", credit: "", date: "" })),
      },
    });

    await prisma.applicationReview.upsert({
      where: { registrationId: r.id },
      update: { articleId: article.id, reviewedById: req.user?.id || null },
      create: { registrationId: r.id, articleId: article.id, reviewedById: req.user?.id || null },
    });
    if (r.status !== "approved") {
      await regDb().query('UPDATE "Registration" SET status = $1, "updatedAt" = now() WHERE id = $2', ["approved", r.id]);
    }
    let emailed = false;
    if (req.body?.notify && r.status !== "approved" && isEmail(r.email)) {
      const mail = statusEmail(r, "approved");
      emailed = await sendMail({ to: r.email, subject: mail.subject, text: mail.text, replyTo: AGENCY, from: `Impilo Models <${AGENCY}>` });
    }
    return res.status(201).json({ articleId: article.id, emailed });
  } catch (error) {
    return fail(res, error, "Create the model page");
  }
}

module.exports = { listApplications, getApplication, updateApplication, acceptApplication, STATUSES };

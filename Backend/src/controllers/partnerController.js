// Partners: the relationships Impilo keeps after a lead is won.
// Staff only. Every message here may be shown in the CMS, so it is written in plain language.

const crypto = require("crypto");
const prisma = require("../lib/prisma");

const TYPES = {
  ADVERTISER: "Advertiser",
  COLLABORATOR: "Editorial collaborator",
  CONTRIBUTOR: "Contributor",
  VENUE: "Venue / location",
  AGENCY: "Agency",
  AFFILIATE: "Affiliate",
  OTHER: "Other",
};
const STATUSES = ["ACTIVE", "PAUSED", "ENDED"];
const DEALS = { FREE: "Free (editorial)", PAID: "Paid", EXCHANGE: "Exchange" };

const MAX_ITEMS = 40;
const text = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const longText = (v, max) => String(v ?? "").trim().slice(0, max);
const orNull = (v) => (v ? v : null);

function cleanUrl(v) {
  const s = text(v, 500);
  if (!s) return null;
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function cleanDate(v) {
  if (v === null || v === "") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

const newId = () => crypto.randomUUID().slice(0, 8);

// [{ id, text, done, doneAt }]
function cleanPromises(list) {
  if (!Array.isArray(list)) return undefined;
  return list
    .slice(0, MAX_ITEMS)
    .map((p) => ({
      id: text(p?.id, 20) || newId(),
      text: text(p?.text, 200),
      done: Boolean(p?.done),
      doneAt: p?.done ? (cleanDate(p?.doneAt) || new Date()).toISOString() : null,
    }))
    .filter((p) => p.text);
}

// [{ id, title, url }]
function cleanStories(list) {
  if (!Array.isArray(list)) return undefined;
  return list
    .slice(0, MAX_ITEMS)
    .map((s) => ({ id: text(s?.id, 20) || newId(), title: text(s?.title, 200), url: cleanUrl(s?.url) }))
    .filter((s) => s.title || s.url);
}

// Build the fields to save from a request body; returns { data } or { error }
function readBody(b, { creating }) {
  const data = {};
  if (creating || b.name !== undefined) {
    data.name = text(b.name, 160);
    if (!data.name) return { error: "Please give the partner a name." };
  }
  if (b.type !== undefined) {
    if (!TYPES[b.type]) return { error: "Please choose a partner type." };
    data.type = b.type;
  }
  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status)) return { error: "Please choose Active, Paused or Ended." };
    data.status = b.status;
  }
  if (b.deal !== undefined) {
    if (!DEALS[b.deal]) return { error: "Please choose Free, Paid or Exchange." };
    data.deal = b.deal;
  }
  for (const k of ["amount", "contactName", "phone", "instagram", "facebook", "tiktok"]) {
    if (b[k] !== undefined) data[k] = orNull(text(b[k], k === "phone" ? 40 : 160));
  }
  if (b.email !== undefined) {
    const e = text(b.email, 254).toLowerCase();
    if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return { error: "That email address doesn't look right." };
    data.email = orNull(e);
  }
  if (b.website !== undefined) {
    const raw = text(b.website, 500);
    const u = cleanUrl(raw);
    if (raw && !u) return { error: "That website address doesn't look right." };
    data.website = u;
  }
  if (b.notes !== undefined) data.notes = orNull(longText(b.notes, 5000));
  for (const k of ["startedAt", "endsAt", "followUpAt"]) {
    if (b[k] !== undefined) {
      const d = cleanDate(b[k]);
      if (d === undefined) return { error: "One of the dates doesn't look right." };
      data[k] = d;
    }
  }
  for (const k of ["weGive", "theyGive"]) {
    if (b[k] !== undefined) {
      const v = cleanPromises(b[k]);
      if (v === undefined) return { error: "The promise list couldn't be read." };
      data[k] = v;
    }
  }
  if (b.stories !== undefined) {
    const v = cleanStories(b.stories);
    if (v === undefined) return { error: "The stories list couldn't be read." };
    data.stories = v;
  }
  return { data };
}

const openCount = (list) => (Array.isArray(list) ? list.filter((p) => !p.done).length : 0);

// GET /api/partners?q=&type=&status=&due=1
async function listPartners(req, res) {
  try {
    const q = text(req.query.q, 80);
    const where = {};
    if (STATUSES.includes(req.query.status)) where.status = req.query.status;
    else if (req.query.status !== "ALL") where.status = { in: ["ACTIVE", "PAUSED"] };
    if (TYPES[req.query.type]) where.type = req.query.type;
    if (q) {
      where.OR = ["name", "contactName", "email", "notes", "website", "instagram"].map((f) => ({ [f]: { contains: q, mode: "insensitive" } }));
    }
    const soon = new Date(Date.now() + 7 * 24 * 3600 * 1000);
    if (req.query.due === "1") where.followUpAt = { lte: soon };

    const [rows, counts, dueSoon] = await Promise.all([
      prisma.partner.findMany({ where, orderBy: [{ followUpAt: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }], take: 300 }),
      prisma.partner.groupBy({ by: ["status"], _count: { id: true } }),
      prisma.partner.count({ where: { status: { in: ["ACTIVE", "PAUSED"] }, followUpAt: { lte: soon } } }),
    ]);
    const all = await prisma.partner.findMany({ where: { status: { in: ["ACTIVE", "PAUSED"] } }, select: { weGive: true } });
    res.json({
      partners: rows.map((p) => ({ ...p, openWeGive: openCount(p.weGive), openTheyGive: openCount(p.theyGive) })),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count.id])),
      dueSoon,
      openPromises: all.reduce((n, p) => n + openCount(p.weGive), 0),
      types: TYPES,
      deals: DEALS,
    });
  } catch (error) {
    console.error("List partners error:", error);
    res.status(error?.code === "P2021" ? 503 : 500).json({
      message: error?.code === "P2021" ? "Partners aren't set up on the server yet (database update missing)." : "Partners couldn't be loaded. Please try again.",
    });
  }
}

// POST /api/partners   { ...fields }  or  { fromEnquiryId }
async function createPartner(req, res) {
  try {
    const b = req.body || {};

    if (b.fromEnquiryId) {
      const id = String(b.fromEnquiryId);
      const existing = await prisma.partner.findUnique({ where: { enquiryId: id } });
      if (existing) return res.json({ partner: existing, existed: true });
      const lead = await prisma.enquiry.findUnique({ where: { id } });
      if (!lead) return res.status(404).json({ message: "That lead no longer exists." });

      const typeByTopic = { ADVERTISING: "ADVERTISER", TALENT: "AGENCY", COVERAGE: "VENUE", EDITORIAL: "COLLABORATOR" };
      const partner = await prisma.$transaction(async (tx) => {
        const created = await tx.partner.create({
          data: {
            name: text(lead.company || lead.name, 160),
            contactName: lead.company ? text(lead.name, 160) : null,
            email: lead.email || null,
            phone: lead.phone || null,
            type: typeByTopic[lead.topic] || "COLLABORATOR",
            deal: lead.topic === "ADVERTISING" ? "PAID" : "FREE",
            notes: [lead.notes, `From their message (${new Date(lead.createdAt).toLocaleDateString("en-ZA")}): ${lead.message}`].filter(Boolean).join("\n\n").slice(0, 5000),
            startedAt: new Date(),
            enquiryId: lead.id,
          },
        });
        if (lead.status !== "WON") await tx.enquiry.update({ where: { id: lead.id }, data: { status: "WON" } });
        return created;
      });
      return res.status(201).json({ partner, existed: false });
    }

    const { data, error } = readBody(b, { creating: true });
    if (error) return res.status(400).json({ message: error });
    if (!data.startedAt) data.startedAt = new Date();
    const partner = await prisma.partner.create({ data });
    res.status(201).json({ partner });
  } catch (error) {
    console.error("Create partner error:", error);
    if (error?.code === "P2002") {
      const existing = await prisma.partner.findUnique({ where: { enquiryId: String(req.body?.fromEnquiryId) } }).catch(() => null);
      if (existing) return res.json({ partner: existing, existed: true });
    }
    res.status(500).json({ message: "The partner couldn't be saved. Please try again." });
  }
}

// PATCH /api/partners/:id   { any fields }
async function updatePartner(req, res) {
  try {
    const { data, error } = readBody(req.body || {}, { creating: false });
    if (error) return res.status(400).json({ message: error });
    if (!Object.keys(data).length) return res.status(400).json({ message: "Nothing to save." });
    const partner = await prisma.partner.update({ where: { id: String(req.params.id) }, data });
    res.json({ partner: { ...partner, openWeGive: openCount(partner.weGive), openTheyGive: openCount(partner.theyGive) } });
  } catch (error) {
    if (error?.code === "P2025") return res.status(404).json({ message: "This partner no longer exists. Refresh the page." });
    console.error("Update partner error:", error);
    res.status(500).json({ message: "Your changes couldn't be saved. Please try again." });
  }
}

// DELETE /api/partners/:id
async function deletePartner(req, res) {
  try {
    const removed = await prisma.partner.deleteMany({ where: { id: String(req.params.id) } });
    if (!removed.count) return res.status(404).json({ message: "This partner no longer exists." });
    res.json({ success: true });
  } catch (error) {
    console.error("Delete partner error:", error);
    res.status(500).json({ message: "The partner couldn't be deleted. Please try again." });
  }
}

module.exports = { listPartners, createPartner, updatePartner, deletePartner, TYPES, DEALS };

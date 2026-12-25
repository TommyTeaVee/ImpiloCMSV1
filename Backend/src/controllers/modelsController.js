// Impilo Models.
//
// A model = a PUBLISHED article in the "Model Editorial" or "Model Comp Card" layout (the story and the
// photos), plus an optional ModelProfile (CMS → Models → Profile): cover, cover lines, comp-card stats,
// categories, booking and social links.
//   GET /api/models            list (impilomag.co.za/models and co.impilomag.co.za/models.html)
//   GET /api/models/:slug      one model's full page (impilomag.co.za/models/:slug)
const prisma = require("../lib/prisma");
const { normalizeMediaUrl } = require("../lib/mediaUrl");
const { ITEM_CATEGORIES, cleanItem, presentItem, itemFromBlock } = require("../lib/portfolio");
const instagram = require("../lib/instagram");

const MODEL_LAYOUTS = ["MODEL_EDITORIAL", "COMP_CARD"];
const SITE = process.env.PUBLIC_SITE_URL || "https://impilomag.co.za";
const DEFAULT_BOOKING_EMAIL = process.env.MODEL_BOOKING_EMAIL || "agency@impilomag.co.za";
const DEFAULT_BOOKING_PHONE = process.env.MODEL_BOOKING_WHATSAPP || "27688542416";
const CATEGORIES = ["runway", "editorial", "commercial", "fitness", "pageant", "beauty", "plus-size", "creative"];
const SOCIALS = ["instagram", "tiktok", "x", "facebook", "youtube", "linkedin", "website"];
const THEMES = [
  "royal", "noir", "amethyst", "sapphire", "rose", "emerald", "teal", "midnight", "mocha", "scarlet", "rosegold", "copper", "graphite",
  "blush", "sunshine", "pearl", "champagne", "ivory", "lavender", "mint", "coral",
  "artdeco", "marble", "ndebele", "shweshwe",
];

const isModel = {
  OR: MODEL_LAYOUTS.map((id) => ({ blocks: { some: { content: { path: ["editorialLayout", "template"], equals: id } } } })),
};

const textOf = (block) => {
  const c = block?.content || {};
  if (typeof c.text === "string" && c.text.trim()) return c.text.trim();
  const walk = (n) => (n?.text || "") + (Array.isArray(n?.content) ? n.content.map(walk).join(" ") : "");
  return c.richText ? walk(c.richText).replace(/\s+/g, " ").trim() : "";
};
const roleOf = (block) => block?.content?.editorialLayout?.role || "";
const urlOf = (b) => normalizeMediaUrl(b.media?.url || b.content?.url || "") || null;

const inHouse = (p) => p?.representation === "inhouse";

// The profile as the public sees it (with defaults filled in)
function presentProfile(p, fallbackCover) {
  const socials = {};
  const raw = (p?.socials && typeof p.socials === "object") ? p.socials : {};
  SOCIALS.forEach((k) => { if (typeof raw[k] === "string" && /^https:\/\//.test(raw[k])) socials[k] = raw[k]; });
  return {
    cover: (p?.coverUrl && normalizeMediaUrl(p.coverUrl)) || fallbackCover || null,
    coverLines: Array.isArray(p?.coverLines) ? p.coverLines.filter((x) => typeof x === "string" && x.trim()).slice(0, 4) : [],
    location: p?.location || "",
    categories: (p?.categories || []).filter((c) => CATEGORIES.includes(c)),
    stats: Array.isArray(p?.stats) ? p.stats.filter((r) => Array.isArray(r) && r[0] && r[1]).slice(0, 12) : [],
    socials,
    // Only in-house models are booked through Impilo; featured models are represented by their own agency
    representation: inHouse(p) ? "inhouse" : "featured",
    booking: inHouse(p) ? { email: p?.bookingEmail || DEFAULT_BOOKING_EMAIL, whatsapp: p?.bookingPhone || DEFAULT_BOOKING_PHONE } : null,
    agency: inHouse(p) ? null : {
      name: p?.agencyName || "",
      url: /^https:\/\//.test(p?.agencyUrl || "") ? p.agencyUrl : "",
      email: p?.agencyEmail || "",
    },
    theme: THEMES.includes(p?.theme) ? p.theme : "royal",
    featured: Boolean(p?.featured),
  };
}

// The profile's own showcase (photos, videos, audio); empty means "use the story's photos and videos"
const portfolioOf = (p) => (Array.isArray(p?.portfolio) ? p.portfolio : []).map(cleanItem).filter(Boolean).map(presentItem);
const storyItems = (blocks) => blocks.map(itemFromBlock).filter(Boolean);

function cardOf(a) {
  const images = a.blocks.filter((b) => b.type === "IMAGE" && (b.media?.url || b.content?.url));
  const deck = a.blocks.find((b) => roleOf(b) === "deck");
  const portrait = images.find((b) => roleOf(b) === "portrait") || images[1] || images[0];
  const profile = presentProfile(a.modelProfile, portrait ? urlOf(portrait) : null);
  return {
    name: a.title,
    slug: a.slug,
    subtitle: (deck && textOf(deck)) || a.excerpt || "",
    photo: profile.cover,
    location: profile.location,
    categories: profile.categories,
    featured: profile.featured,
    representation: profile.representation,
    instagram: profile.socials.instagram || null,
    url: `${SITE}/models/${a.slug}`,
    articleUrl: `${SITE}/articles/${a.slug}`,
    publishedAt: a.publishedAt,
  };
}

// GET /api/models
async function listModels(req, res) {
  try {
    const articles = await prisma.article.findMany({
      where: { status: "PUBLISHED", ...isModel },
      orderBy: { title: "asc" },
      select: {
        title: true, slug: true, excerpt: true, publishedAt: true, modelProfile: true,
        blocks: { orderBy: { position: "asc" }, select: { type: true, content: true, media: { select: { url: true } } } },
      },
    });
    const models = articles
      .map((a) => ({ ...cardOf(a), sortOrder: a.modelProfile?.sortOrder ?? 0 }))
      .sort((x, y) => Number(y.featured) - Number(x.featured) || x.sortOrder - y.sortOrder || x.name.localeCompare(y.name))
      .map(({ sortOrder, ...m }) => m);
    res.set("Cache-Control", "public, max-age=300");
    return res.json({ models });
  } catch (error) {
    console.error("List models error:", error);
    return res.status(500).json({ message: "Unable to load models" });
  }
}

const MODEL_SELECT = {
  id: true, title: true, slug: true, status: true, excerpt: true, publishedAt: true, updatedAt: true, modelProfile: true,
  blocks: { orderBy: { position: "asc" }, include: { media: true } },
};

// The full model page (public page and CMS preview)
function buildModel(article) {
  const images = article.blocks.filter((b) => b.type === "IMAGE" && (b.media?.url || b.content?.url));
  const portrait = images.find((b) => roleOf(b) === "portrait") || images[1] || images[0];
  const deck = article.blocks.find((b) => roleOf(b) === "deck");
  const blocks = article.blocks.map((b) => (b.media ? { ...b, media: { ...b.media, url: normalizeMediaUrl(b.media.url) } } : b));
  return {
    id: article.id, name: article.title, slug: article.slug, status: article.status,
    subtitle: (deck && textOf(deck)) || article.excerpt || "",
    publishedAt: article.publishedAt, updatedAt: article.updatedAt,
    profile: presentProfile(article.modelProfile, portrait ? urlOf(portrait) : null),
    photos: (portfolioOf(article.modelProfile).length ? portfolioOf(article.modelProfile) : storyItems(article.blocks))
      .map((x) => ({ ...x, alt: x.title || article.title })),
    storyPhotos: storyItems(article.blocks),
    defaultCover: portrait ? urlOf(portrait) : null,
    instagram: publicInstagram(article.modelProfile),
    blocks,
  };
}

// The Instagram snapshot as the page shows it: one or two accounts, each with its numbers and latest 12 photos
function oneAccount(d, fallbackLabel) {
  if (!d?.username) return null;
  return {
    username: d.username, label: d.label || fallbackLabel, name: d.name, bio: d.bio, avatar: d.avatar ? normalizeMediaUrl(d.avatar) : null,
    followers: d.followers ?? null, following: d.following ?? null, posts: d.posts ?? null,
    avgLikes: d.avgLikes ?? null, avgComments: d.avgComments ?? null, engagement: d.engagement ?? null,
    media: (d.media || []).filter((m) => m.image).slice(0, 12).map((m) => ({ ...m, image: normalizeMediaUrl(m.image) })),
    syncedAt: d.syncedAt, error: d.error || null,
  };
}
function publicInstagram(p) {
  const d = p?.instagramData;
  const main = oneAccount(d, "Model");
  if (!main) return null;
  const second = d.second && !d.second.error ? oneAccount(d.second, "Second account") : null;
  const accounts = [main, second].filter(Boolean);
  return { ...main, accounts, totalFollowers: accounts.reduce((n, a) => n + (a.followers || 0), 0) };
}
const allPhotos = (d) => [d, d?.second].filter((a) => a?.username).flatMap((a) =>
  (a.media || []).filter((m) => m.image).map((m) => ({ ...m, image: normalizeMediaUrl(m.image), account: a.username })));

// POST /api/models/admin/:articleId/instagram — look the model's account(s) up on Instagram and save a snapshot
async function syncInstagramAdmin(req, res) {
  try {
    const article = await prisma.article.findUnique({ where: { id: req.params.articleId }, select: { id: true, modelProfile: true } });
    if (!article) return res.status(404).json({ message: "Model not found" });
    const snap = await instagram.syncProfile(article.modelProfile, req.body || {});
    const socials = { ...(article.modelProfile?.socials || {}) };
    if (!socials.instagram && snap.username) socials.instagram = `https://instagram.com/${snap.username}`;
    await prisma.modelProfile.upsert({
      where: { articleId: article.id },
      update: { instagramData: snap, instagramSyncedAt: new Date(), socials },
      create: { articleId: article.id, instagramData: snap, instagramSyncedAt: new Date(), socials, coverLines: [], stats: [], categories: [] },
    });
    return res.json({ instagram: publicInstagram({ instagramData: snap }), all: allPhotos(snap), secondError: snap.second?.error || null });
  } catch (error) {
    if (error instanceof instagram.InstagramError) return res.status(error.status).json({ message: error.message });
    console.error("Instagram sync error:", error);
    return res.status(500).json({ message: "Unable to reach Instagram" });
  }
}

// POST /api/models/admin/:articleId/story-photo   { role: "hero" | "portrait", url } — sets the story's photo
async function setStoryPhotoAdmin(req, res) {
  try {
    const { role, url } = req.body || {};
    if (!["hero", "portrait"].includes(role) || !/^https:\/\//.test(String(url || ""))) return res.status(400).json({ message: "Pick a photo." });
    const article = await prisma.article.findUnique({
      where: { id: req.params.articleId },
      select: { id: true, title: true, blocks: { orderBy: { position: "asc" }, select: { id: true, type: true, position: true, content: true } } },
    });
    if (!article) return res.status(404).json({ message: "Model not found" });
    const media = (await prisma.mediaAsset.findFirst({ where: { url } }))
      || (await prisma.mediaAsset.create({ data: { type: "IMAGE", provider: "R2", url, filename: decodeURIComponent(url.split("/").pop() || "photo.jpg"), altText: article.title } }));
    const existing = article.blocks.find((b) => b.type === "IMAGE" && roleOf(b) === role);
    if (existing) {
      await prisma.articleBlock.update({ where: { id: existing.id }, data: { mediaId: media.id } });
    } else {
      const template = article.blocks.find((b) => b.content?.editorialLayout?.template)?.content.editorialLayout;
      const anchor = [...article.blocks].reverse().find((b) => ["deck", "title", "hero"].includes(roleOf(b)));
      const position = anchor ? anchor.position + 1 : 0;
      await prisma.$transaction([
        prisma.articleBlock.updateMany({ where: { articleId: article.id, position: { gte: position } }, data: { position: { increment: 1 } } }),
        prisma.articleBlock.create({
          data: {
            articleId: article.id, type: "IMAGE", position, mediaId: media.id,
            content: { editorialLayout: { role, template: template?.template || "MODEL_EDITORIAL", theme: template?.theme || "BROWN_NUDE" } },
          },
        }),
      ]);
    }
    return res.json({ ok: true });
  } catch (error) {
    console.error("Story photo error:", error);
    return res.status(500).json({ message: "Unable to set the photo" });
  }
}

// GET /api/models/:slug — the model page: profile + the article (blocks with media)
async function getModel(req, res) {
  try {
    const article = await prisma.article.findFirst({ where: { slug: req.params.slug, status: "PUBLISHED", ...isModel }, select: MODEL_SELECT });
    if (!article) return res.status(404).json({ message: "Model not found" });
    res.set("Cache-Control", "public, max-age=300");
    return res.json({ model: buildModel(article) });
  } catch (error) {
    console.error("Get model error:", error);
    return res.status(500).json({ message: "Unable to load the model" });
  }
}

// GET /api/models/admin/:articleId/preview — the same page for the CMS preview, drafts included
async function previewModelAdmin(req, res) {
  try {
    const article = await prisma.article.findUnique({ where: { id: req.params.articleId }, select: MODEL_SELECT });
    if (!article) return res.status(404).json({ message: "Model not found" });
    res.set("Cache-Control", "no-store");
    return res.json({ model: buildModel(article) });
  } catch (error) {
    console.error("Preview model error:", error);
    return res.status(500).json({ message: "Unable to load the preview" });
  }
}

// ------------------------------------------------------------ CMS → Models

async function listModelsAdmin(req, res) {
  try {
    const articles = await prisma.article.findMany({
      where: isModel,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true, title: true, slug: true, status: true, updatedAt: true, publishedAt: true, modelProfile: true,
        blocks: { where: { type: "IMAGE" }, orderBy: { position: "asc" }, take: 2, select: { content: true, media: { select: { url: true } } } },
      },
    });
    return res.json({
      models: articles.map((a) => {
        const img = a.blocks[1] || a.blocks[0];
        const profile = presentProfile(a.modelProfile, img ? urlOf(img) : null);
        return {
          id: a.id, name: a.title, slug: a.slug, status: a.status, updatedAt: a.updatedAt, publishedAt: a.publishedAt,
          photo: profile.cover, hasProfile: Boolean(a.modelProfile), featured: profile.featured, representation: profile.representation,
        };
      }),
    });
  } catch (error) {
    console.error("List models (admin) error:", error);
    return res.status(500).json({ message: "Unable to load models" });
  }
}

// GET /api/models/admin/:articleId/profile — the editable profile + the article's photos to pick a cover from
async function getProfileAdmin(req, res) {
  try {
    const article = await prisma.article.findUnique({
      where: { id: req.params.articleId },
      select: {
        id: true, title: true, slug: true, status: true, excerpt: true, modelProfile: true,
        blocks: { orderBy: { position: "asc" }, select: { type: true, content: true, media: { select: { url: true, caption: true, provider: true, externalId: true, credit: true } } } },
      },
    });
    if (!article) return res.status(404).json({ message: "Model not found" });
    const p = article.modelProfile || {};
    const imageBlocks = article.blocks.filter((b) => b.type === "IMAGE" && (b.media?.url || b.content?.url));
    const deck = article.blocks.find((b) => roleOf(b) === "deck");
    const storyText = article.blocks.filter((b) => b.type === "TEXT" && !["eyebrow", "deck"].includes(roleOf(b))).map(textOf).filter(Boolean);
    return res.json({
      model: {
        id: article.id, name: article.title, slug: article.slug, status: article.status,
        subtitle: (deck && textOf(deck)) || article.excerpt || "",
        storyWords: storyText.join(" ").split(/\s+/).filter(Boolean).length,
        storyStart: (storyText[0] || "").slice(0, 220),
      },
      photos: [...new Set(imageBlocks.map(urlOf).filter(Boolean))],
      storyPhotos: storyItems(article.blocks),
      options: { instagramReady: instagram.configured(), themes: THEMES, itemCategories: ITEM_CATEGORIES, categories: CATEGORIES, socials: SOCIALS, defaultEmail: DEFAULT_BOOKING_EMAIL, defaultWhatsapp: DEFAULT_BOOKING_PHONE },
      profile: {
        coverUrl: p.coverUrl || "", coverLines: Array.isArray(p.coverLines) ? p.coverLines : [], location: p.location || "",
        categories: p.categories || [], stats: Array.isArray(p.stats) ? p.stats : [], socials: p.socials || {},
        bookingEmail: p.bookingEmail || "", bookingPhone: p.bookingPhone || "", featured: Boolean(p.featured), sortOrder: p.sortOrder || 0,
        representation: p.representation === "inhouse" ? "inhouse" : "featured",
        agencyName: p.agencyName || "", agencyUrl: p.agencyUrl || "", agencyEmail: p.agencyEmail || "",
        theme: THEMES.includes(p.theme) ? p.theme : "royal",
        instagram: publicInstagram(p),
        instagramAll: allPhotos(p.instagramData),
        instagram2: p.socials?.instagram2 || "", instagram2Label: p.socials?.instagram2Label || "", instagramLabel: p.socials?.instagramLabel || "",
        portfolio: portfolioOf(p),
      },
    });
  } catch (error) {
    console.error("Get model profile error:", error);
    return res.status(500).json({ message: "Unable to load the profile" });
  }
}

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function cleanSocial(key, value) {
  let v = str(value, 300);
  if (!v) return "";
  const handle = v.replace(/^@/, "");
  if (!/^https?:\/\//i.test(v)) {
    // a bare @handle becomes the profile link
    const base = { instagram: "https://instagram.com/", tiktok: "https://www.tiktok.com/@", x: "https://x.com/", facebook: "https://facebook.com/", youtube: "https://youtube.com/@", linkedin: "https://linkedin.com/in/" }[key];
    v = base ? base + handle : `https://${v}`;
  }
  v = v.replace(/^http:\/\//i, "https://");
  try { new URL(v); return v; } catch { return ""; }
}

// PUT /api/models/admin/:articleId/profile
async function saveProfileAdmin(req, res) {
  try {
    const article = await prisma.article.findUnique({ where: { id: req.params.articleId }, select: { id: true } });
    if (!article) return res.status(404).json({ message: "Model not found" });
    const b = req.body || {};
    const email = str(b.bookingEmail, 160);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ message: "Check the booking email." });
    const phone = str(b.bookingPhone, 20).replace(/[^\d]/g, "").replace(/^0/, "27");
    if (phone && !/^\d{10,15}$/.test(phone)) return res.status(400).json({ message: "Check the WhatsApp number." });
    const socials = {};
    SOCIALS.forEach((k) => { const v = cleanSocial(k, b.socials?.[k]); if (v) socials[k] = v; });
    // a second Instagram account (e.g. styling/makeup) and what each one is for
    const ig2 = cleanSocial("instagram", b.instagram2);
    if (ig2) socials.instagram2 = ig2;
    if (ig2 && str(b.instagram2Label, 40)) socials.instagram2Label = str(b.instagram2Label, 40);
    if (str(b.instagramLabel, 40)) socials.instagramLabel = str(b.instagramLabel, 40);
    const data = {
      coverUrl: str(b.coverUrl, 600) || null,
      coverLines: (Array.isArray(b.coverLines) ? b.coverLines : []).map((x) => str(x, 80)).filter(Boolean).slice(0, 4),
      location: str(b.location, 120) || null,
      categories: (Array.isArray(b.categories) ? b.categories : []).filter((c) => CATEGORIES.includes(c)),
      stats: (Array.isArray(b.stats) ? b.stats : []).map((r) => [str(r?.[0], 30), str(r?.[1], 40)]).filter((r) => r[0] && r[1]).slice(0, 12),
      socials,
      bookingEmail: email || null,
      representation: b.representation === "inhouse" ? "inhouse" : "featured",
      agencyName: str(b.agencyName, 120) || null,
      agencyUrl: (() => { const u = str(b.agencyUrl, 300).replace(/^http:\/\//i, "https://"); if (!u) return null; const full = /^https:\/\//i.test(u) ? u : `https://${u}`; try { new URL(full); return full; } catch { return null; } })(),
      agencyEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str(b.agencyEmail, 160)) ? str(b.agencyEmail, 160) : null,
      theme: THEMES.includes(b.theme) ? b.theme : null,
      bookingPhone: phone || null,
      featured: Boolean(b.featured),
      portfolio: (Array.isArray(b.portfolio) ? b.portfolio : []).map(cleanItem).filter(Boolean).slice(0, 80),
      sortOrder: Number.isInteger(b.sortOrder) ? b.sortOrder : parseInt(b.sortOrder, 10) || 0,
    };
    await prisma.modelProfile.upsert({ where: { articleId: article.id }, update: data, create: { articleId: article.id, ...data } });
    return res.json({ ok: true });
  } catch (error) {
    console.error("Save model profile error:", error);
    return res.status(500).json({ message: "Unable to save the profile" });
  }
}

module.exports = { syncInstagramAdmin, setStoryPhotoAdmin, THEMES, listModels, getModel, previewModelAdmin, listModelsAdmin, getProfileAdmin, saveProfileAdmin, MODEL_LAYOUTS, CATEGORIES, SOCIALS };

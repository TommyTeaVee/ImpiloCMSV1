// Public list of Impilo models: every PUBLISHED article in the "Model Editorial" or
// "Model Comp Card" layout. Used by the models page on co.impilomag.co.za (GET /api/models).
// Editors add a model by publishing an article in one of those layouts; nothing else to set.
const prisma = require("../lib/prisma");
const { normalizeMediaUrl } = require("../lib/mediaUrl");

const MODEL_LAYOUTS = ["MODEL_EDITORIAL", "COMP_CARD"];
const SITE = process.env.PUBLIC_SITE_URL || "https://impilomag.co.za";

const textOf = (block) => {
  const c = block?.content || {};
  if (typeof c.text === "string" && c.text.trim()) return c.text.trim();
  const walk = (n) => (n?.text || "") + (Array.isArray(n?.content) ? n.content.map(walk).join(" ") : "");
  return c.richText ? walk(c.richText).replace(/\s+/g, " ").trim() : "";
};
const roleOf = (block) => block?.content?.editorialLayout?.role || "";

async function listModels(req, res) {
  try {
    const articles = await prisma.article.findMany({
      where: {
        status: "PUBLISHED",
        OR: MODEL_LAYOUTS.map((id) => ({
          blocks: { some: { content: { path: ["editorialLayout", "template"], equals: id } } },
        })),
      },
      orderBy: { title: "asc" },
      select: {
        title: true, slug: true, excerpt: true, publishedAt: true,
        blocks: { orderBy: { position: "asc" }, select: { type: true, content: true, media: { select: { url: true } } } },
      },
    });

    const models = articles.map((a) => {
      const images = a.blocks.filter((b) => b.type === "IMAGE" && (b.media?.url || b.content?.url));
      const deck = a.blocks.find((b) => roleOf(b) === "deck");
      const portrait = images.find((b) => roleOf(b) === "portrait") || images[1] || images[0];
      return {
        name: a.title,
        slug: a.slug,
        subtitle: (deck && textOf(deck)) || a.excerpt || "",
        photo: portrait ? normalizeMediaUrl(portrait.media?.url || portrait.content?.url) : null,
        url: `${SITE}/articles/${a.slug}`,
        publishedAt: a.publishedAt,
      };
    });

    res.set("Cache-Control", "public, max-age=300");
    return res.json({ models });
  } catch (error) {
    console.error("List models error:", error);
    return res.status(500).json({ message: "Unable to load models" });
  }
}

// CMS → Models: every model article in any status (drafts too), newest first.
async function listModelsAdmin(req, res) {
  try {
    const articles = await prisma.article.findMany({
      where: {
        OR: MODEL_LAYOUTS.map((id) => ({
          blocks: { some: { content: { path: ["editorialLayout", "template"], equals: id } } },
        })),
      },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true, title: true, slug: true, status: true, updatedAt: true, publishedAt: true,
        blocks: { where: { type: "IMAGE" }, orderBy: { position: "asc" }, take: 2, select: { content: true, media: { select: { url: true } } } },
      },
    });
    return res.json({
      models: articles.map((a) => {
        const img = a.blocks[1] || a.blocks[0];
        return {
          id: a.id, name: a.title, slug: a.slug, status: a.status, updatedAt: a.updatedAt, publishedAt: a.publishedAt,
          photo: img ? normalizeMediaUrl(img.media?.url || img.content?.url) : null,
        };
      }),
    });
  } catch (error) {
    console.error("List models (admin) error:", error);
    return res.status(500).json({ message: "Unable to load models" });
  }
}

module.exports = { listModels, listModelsAdmin, MODEL_LAYOUTS };

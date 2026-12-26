// Article categories for the CMS.
//   GET    /api/categories                     anyone: every category with its article count
//   POST   /api/categories                     ADMIN / EDITOR: { name, description? }
//   PATCH  /api/categories/:id                 ADMIN / EDITOR: rename / describe
//   DELETE /api/categories/:id                 ADMIN / EDITOR: removes the category from every article
//   PUT    /api/categories/article/:articleId  ADMIN / EDITOR any article, WRITER their own: { categoryIds: [] }

const express = require("express");
const prisma = require("../lib/prisma");
const { authenticate, requireRole } = require("../middleware/authMiddleware");

const router = express.Router();
const STAFF = new Set(["ADMIN", "EDITOR"]);

const slugify = (s) =>
  String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

const cleanName = (s) => String(s || "").replace(/\s+/g, " ").trim().slice(0, 60);

router.get("/", async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true, description: true, _count: { select: { articles: true } } },
    });
    res.json({ categories: categories.map(({ _count, ...c }) => ({ ...c, articleCount: _count.articles })) });
  } catch (error) {
    console.error("List categories error:", error);
    res.status(500).json({ message: "Unable to load categories" });
  }
});

router.post("/", authenticate, requireRole("ADMIN", "EDITOR"), async (req, res) => {
  try {
    const name = cleanName(req.body?.name);
    const slug = slugify(name);
    if (!name || !slug) return res.status(400).json({ message: "Give the category a name." });
    const existing = await prisma.category.findUnique({ where: { slug } });
    if (existing) return res.json({ message: `"${existing.name}" already exists`, category: existing });
    const category = await prisma.category.create({
      data: { name, slug, description: cleanName(req.body?.description) || null },
    });
    res.status(201).json({ message: `Category "${name}" added`, category });
  } catch (error) {
    console.error("Create category error:", error);
    res.status(500).json({ message: "Unable to add the category" });
  }
});

router.patch("/:id", authenticate, requireRole("ADMIN", "EDITOR"), async (req, res) => {
  try {
    const data = {};
    if (req.body?.name !== undefined) {
      data.name = cleanName(req.body.name);
      if (!data.name) return res.status(400).json({ message: "The name can't be empty." });
    }
    if (req.body?.description !== undefined) data.description = cleanName(req.body.description) || null;
    const category = await prisma.category.update({ where: { id: req.params.id }, data });
    res.json({ message: "Category saved", category });
  } catch (error) {
    if (error.code === "P2025") return res.status(404).json({ message: "Category not found" });
    console.error("Update category error:", error);
    res.status(500).json({ message: "Unable to save the category" });
  }
});

router.delete("/:id", authenticate, requireRole("ADMIN", "EDITOR"), async (req, res) => {
  try {
    const category = await prisma.category.delete({ where: { id: req.params.id } }); // links cascade
    res.json({ message: `Category "${category.name}" removed` });
  } catch (error) {
    if (error.code === "P2025") return res.status(404).json({ message: "Category not found" });
    console.error("Delete category error:", error);
    res.status(500).json({ message: "Unable to remove the category" });
  }
});

router.put("/article/:articleId", authenticate, requireRole("ADMIN", "EDITOR", "WRITER"), async (req, res) => {
  try {
    const article = await prisma.article.findUnique({
      where: { id: req.params.articleId },
      select: { id: true, title: true, authorId: true },
    });
    if (!article) return res.status(404).json({ message: "Article not found" });
    if (!STAFF.has(req.user.role) && article.authorId !== req.user.id) {
      return res.status(403).json({ message: "Writers can only categorise their own articles." });
    }

    const wanted = [...new Set((Array.isArray(req.body?.categoryIds) ? req.body.categoryIds : []).map(String))].slice(0, 10);
    const found = wanted.length
      ? await prisma.category.findMany({ where: { id: { in: wanted } }, select: { id: true } })
      : [];
    const ids = found.map((c) => c.id);

    await prisma.$transaction([
      prisma.articleCategory.deleteMany({ where: { articleId: article.id } }),
      ...(ids.length
        ? [prisma.articleCategory.createMany({ data: ids.map((categoryId) => ({ articleId: article.id, categoryId })) })]
        : []),
    ]);

    const categories = await prisma.articleCategory.findMany({
      where: { articleId: article.id },
      select: { category: { select: { id: true, name: true, slug: true } } },
    });
    res.json({ message: `Categories saved for "${article.title}"`, categories });
  } catch (error) {
    console.error("Set article categories error:", error);
    res.status(500).json({ message: "Unable to save the categories" });
  }
});

module.exports = router;

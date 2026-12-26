// Article housekeeping for the CMS: delete, unpublish, duplicate.
//
// Who may do what:
//   delete     ADMIN / EDITOR any article; WRITER only their own DRAFT. First delete = Trash (ARCHIVED),
//              delete from the Trash = gone for good. Refused while placed in a magazine issue.
//   restore    Trash -> DRAFT
//   unpublish  ADMIN / EDITOR: takes a PUBLISHED or APPROVED article back to DRAFT (off the site)
//   duplicate  ADMIN / EDITOR / WRITER (a WRITER only their own articles): a new DRAFT copy

const prisma = require("../lib/prisma");

const STAFF = new Set(["ADMIN", "EDITOR"]);

async function findArticle(id) {
  return prisma.article.findUnique({
    where: { id },
    select: {
      id: true, title: true, slug: true, excerpt: true, status: true, wordCount: true, authorId: true,
      magazinePages: { select: { id: true, issue: { select: { title: true } } } },
      blocks: { orderBy: { position: "asc" }, select: { type: true, position: true, content: true, mediaId: true } },
    },
  });
}

// DELETE /api/articles/manage/:id
// First delete moves the article to the Trash (status ARCHIVED: off the site, kept with all its blocks).
// Deleting it again from the Trash, or ?permanent=1, removes it for good.
async function deleteArticle(req, res) {
  try {
    const article = await findArticle(req.params.id);
    if (!article) return res.status(404).json({ message: "Article not found" });

    const isStaff = STAFF.has(req.user.role);
    const mine = article.authorId === req.user.id;
    const trashed = article.status === "ARCHIVED";
    if (!isStaff && !(mine && (article.status === "DRAFT" || trashed))) {
      return res.status(403).json({ message: "Writers can only delete their own drafts." });
    }

    if (article.magazinePages.length) {
      const issues = [...new Set(article.magazinePages.map((p) => p.issue?.title).filter(Boolean))];
      return res.status(409).json({
        message: `This article is placed in ${issues.length ? `"${issues.join('", "')}"` : "a magazine issue"}. Remove it from the issue first, then delete it.`,
      });
    }

    const permanent = trashed || req.query.permanent === "1";
    if (!permanent) {
      await prisma.article.update({ where: { id: article.id }, data: { status: "ARCHIVED" } });
      return res.json({ message: `"${article.title}" moved to the Trash`, trashed: true });
    }

    const result = await prisma.article.deleteMany({ where: { id: article.id } }); // blocks, revisions, quiz, tags cascade
    if (!result.count) return res.status(404).json({ message: "Article was already deleted" });
    return res.json({ message: `"${article.title}" deleted for good`, deleted: true });
  } catch (error) {
    console.error("Delete article error:", error);
    return res.status(500).json({ message: "Unable to delete the article" });
  }
}

// POST /api/articles/:id/restore  (Trash -> Drafts)
async function restoreArticle(req, res) {
  try {
    const article = await findArticle(req.params.id);
    if (!article) return res.status(404).json({ message: "Article not found" });
    if (article.status !== "ARCHIVED") return res.status(400).json({ message: "That article is not in the Trash." });
    if (!STAFF.has(req.user.role) && article.authorId !== req.user.id) {
      return res.status(403).json({ message: "Writers can only restore their own articles." });
    }
    await prisma.article.update({
      where: { id: article.id },
      data: { status: "DRAFT", publishedAt: null, publishedById: null, approvedAt: null, approvedById: null },
    });
    return res.json({ message: `"${article.title}" restored to Drafts` });
  } catch (error) {
    console.error("Restore article error:", error);
    return res.status(500).json({ message: "Unable to restore the article" });
  }
}

// POST /api/articles/:id/unpublish
async function unpublishArticle(req, res) {
  try {
    const article = await findArticle(req.params.id);
    if (!article) return res.status(404).json({ message: "Article not found" });
    if (!["PUBLISHED", "APPROVED"].includes(article.status)) {
      return res.status(400).json({ message: "Only published or approved articles can be unpublished." });
    }
    await prisma.article.update({
      where: { id: article.id },
      data: { status: "DRAFT", publishedAt: null, publishedById: null, approvedAt: null, approvedById: null },
    });
    return res.json({ message: `"${article.title}" is off the site and back to draft` });
  } catch (error) {
    console.error("Unpublish article error:", error);
    return res.status(500).json({ message: "Unable to unpublish the article" });
  }
}

async function freeSlug(base) {
  const root = `${String(base || "article").replace(/-copy(-\d+)?$/, "")}-copy`;
  for (let n = 1; n < 50; n++) {
    const candidate = n === 1 ? root : `${root}-${n}`;
    const taken = await prisma.article.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!taken) return candidate;
  }
  return `${root}-${Date.now()}`;
}

// POST /api/articles/:id/duplicate
async function duplicateArticle(req, res) {
  try {
    const article = await findArticle(req.params.id);
    if (!article) return res.status(404).json({ message: "Article not found" });
    if (!STAFF.has(req.user.role) && article.authorId !== req.user.id) {
      return res.status(403).json({ message: "Writers can only duplicate their own articles." });
    }

    const copy = await prisma.article.create({
      data: {
        title: `${article.title} (copy)`,
        slug: await freeSlug(article.slug),
        excerpt: article.excerpt,
        status: "DRAFT",
        wordCount: article.wordCount,
        authorId: req.user.id,
        blocks: {
          create: article.blocks.map((b, index) => ({
            type: b.type, position: index, content: b.content || {}, mediaId: b.mediaId || null,
          })),
        },
      },
      select: { id: true, title: true, slug: true },
    });
    return res.status(201).json({ message: `Copy created: "${copy.title}"`, article: copy });
  } catch (error) {
    console.error("Duplicate article error:", error);
    return res.status(500).json({ message: "Unable to duplicate the article" });
  }
}

module.exports = { deleteArticle, restoreArticle, unpublishArticle, duplicateArticle };

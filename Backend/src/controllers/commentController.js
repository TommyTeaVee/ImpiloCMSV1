// Readers' comments ("Readers' Digest").
//
// Every comment starts as PENDING: only its author sees it ("waiting for approval") until an editor
// approves it in CMS → Comments. Editors can also hide, remove or feature a comment; featured
// comments appear on the Readers' Digest page and on Readers' Digest pages inside an issue.
// Readers comment with their reader tag (@username) — the anonymous profile every visitor gets.
const prisma = require("../lib/prisma");

const MAX_LENGTH = 1500;
const MAX_LINKS = 2;
const STAFF = ["ADMIN", "EDITOR", "MODERATOR"];
const PUBLIC_USER = { select: { id: true, username: true, displayName: true, avatarUrl: true, role: true } };

const presentUser = (u) =>
  u ? { id: u.id, tag: u.username, name: u.displayName || null, avatarUrl: u.avatarUrl || null, staff: u.role !== "READER" } : null;

const present = (c, likedIds = new Set()) => ({
  id: c.id,
  articleId: c.articleId,
  parentId: c.parentId,
  content: c.content,
  status: c.status,
  featured: c.featured,
  likesCount: c.likesCount,
  liked: likedIds.has(c.id),
  createdAt: c.createdAt,
  user: presentUser(c.user),
});

function cleanContent(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// GET /api/comments/me — who am I commenting as
async function getCommenter(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, ...PUBLIC_USER });
  return res.json({ user: presentUser(user) });
}

// GET /api/comments/article/:articleId — approved comments (+ the viewer's own pending ones)
async function getArticleComments(req, res) {
  try {
    const { articleId } = req.params;
    const viewerId = req.user?.id || null;

    const visible = await prisma.comment.findMany({
      where: { articleId, status: "VISIBLE" },
      orderBy: { createdAt: "asc" },
      take: 500,
      include: { user: PUBLIC_USER },
    });
    const mine = viewerId
      ? await prisma.comment.findMany({
          where: { articleId, userId: viewerId, status: "PENDING" },
          orderBy: { createdAt: "asc" },
          include: { user: PUBLIC_USER },
        })
      : [];
    const liked = viewerId && visible.length
      ? new Set((await prisma.commentLike.findMany({
          where: { userId: viewerId, commentId: { in: visible.map((c) => c.id) } },
          select: { commentId: true },
        })).map((l) => l.commentId))
      : new Set();

    const all = [...visible, ...mine].map((c) => present(c, liked));
    const topLevel = all.filter((c) => !c.parentId || !all.some((p) => p.id === c.parentId));
    const threads = topLevel
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)) // newest conversations first
      .map((c) => ({ ...c, replies: all.filter((r) => r.parentId === c.id) }));

    return res.json({ count: visible.length, comments: threads });
  } catch (error) {
    console.error("Get article comments error:", error);
    return res.status(500).json({ message: "Unable to load comments" });
  }
}

// POST /api/comments/article/:articleId   { content, parentId? }
async function createComment(req, res) {
  try {
    const { articleId } = req.params;
    const content = cleanContent(req.body?.content);
    const parentId = typeof req.body?.parentId === "string" ? req.body.parentId : null;

    if (content.length < 2) return res.status(400).json({ message: "Write a little more before posting." });
    if (content.length > MAX_LENGTH) return res.status(400).json({ message: `Comments can be up to ${MAX_LENGTH} characters.` });
    if ((content.match(/https?:\/\/|www\./gi) || []).length > MAX_LINKS) {
      return res.status(400).json({ message: "Too many links in one comment." });
    }

    const article = await prisma.article.findFirst({ where: { id: articleId, status: "PUBLISHED" }, select: { id: true } });
    if (!article) return res.status(404).json({ message: "Article not found" });

    if (parentId) {
      const parent = await prisma.comment.findFirst({ where: { id: parentId, articleId, status: "VISIBLE" }, select: { parentId: true } });
      if (!parent) return res.status(400).json({ message: "That comment is no longer available to reply to." });
      if (parent.parentId) return res.status(400).json({ message: "Replies can only go one level deep." });
    }

    // the same reader may not have more than 5 comments waiting at once
    const waiting = await prisma.comment.count({ where: { userId: req.user.id, status: "PENDING" } });
    if (waiting >= 5) return res.status(429).json({ message: "You have 5 comments waiting for approval. Please wait for an editor." });

    const duplicate = await prisma.comment.findFirst({
      where: { userId: req.user.id, articleId, content, createdAt: { gt: new Date(Date.now() - 10 * 60 * 1000) } },
      select: { id: true },
    });
    if (duplicate) return res.status(409).json({ message: "You already posted that." });

    const comment = await prisma.comment.create({
      data: { articleId, userId: req.user.id, parentId, content, status: "PENDING" },
      include: { user: PUBLIC_USER },
    });
    return res.status(201).json({ message: "Thanks! An editor will review your comment shortly.", comment: { ...present(comment), replies: [] } });
  } catch (error) {
    console.error("Create comment error:", error);
    return res.status(500).json({ message: "Unable to post comment" });
  }
}

// POST /api/comments/:id/like — toggle
async function toggleLike(req, res) {
  try {
    const { id } = req.params;
    const comment = await prisma.comment.findFirst({ where: { id, status: "VISIBLE" }, select: { id: true } });
    if (!comment) return res.status(404).json({ message: "Comment not found" });
    const key = { commentId_userId: { commentId: id, userId: req.user.id } };
    const existing = await prisma.commentLike.findUnique({ where: key });
    const [, updated] = await prisma.$transaction(
      existing
        ? [prisma.commentLike.delete({ where: key }), prisma.comment.update({ where: { id }, data: { likesCount: { decrement: 1 } }, select: { likesCount: true } })]
        : [prisma.commentLike.create({ data: { commentId: id, userId: req.user.id } }), prisma.comment.update({ where: { id }, data: { likesCount: { increment: 1 } }, select: { likesCount: true } })]
    );
    return res.json({ liked: !existing, likesCount: Math.max(0, updated.likesCount) });
  } catch (error) {
    if (error.code === "P2002") return res.json({ liked: true });
    console.error("Like comment error:", error);
    return res.status(500).json({ message: "Unable to like comment" });
  }
}

// POST /api/comments/:id/report   { reason? }
async function reportComment(req, res) {
  try {
    const { id } = req.params;
    const comment = await prisma.comment.findFirst({ where: { id, status: "VISIBLE" }, select: { id: true } });
    if (!comment) return res.status(404).json({ message: "Comment not found" });
    const reason = cleanContent(req.body?.reason).slice(0, 300) || null;
    await prisma.commentReport.upsert({
      where: { commentId_userId: { commentId: id, userId: req.user.id } },
      update: { reason, status: "OPEN" },
      create: { commentId: id, userId: req.user.id, reason },
    });
    return res.json({ message: "Thanks. An editor will look at it." });
  } catch (error) {
    console.error("Report comment error:", error);
    return res.status(500).json({ message: "Unable to report comment" });
  }
}

// GET /api/comments/counts?ids=a,b,c — approved comments per article (flipbook bubbles)
async function getCounts(req, res) {
  try {
    const ids = String(req.query.ids || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 100);
    if (!ids.length) return res.json({ counts: {} });
    const rows = await prisma.comment.groupBy({ by: ["articleId"], where: { articleId: { in: ids }, status: "VISIBLE" }, _count: { _all: true } });
    const counts = Object.fromEntries(ids.map((id) => [id, 0]));
    rows.forEach((r) => { counts[r.articleId] = r._count._all; });
    res.set("Cache-Control", "public, max-age=60");
    return res.json({ counts });
  } catch (error) {
    console.error("Comment counts error:", error);
    return res.status(500).json({ message: "Unable to load comment counts" });
  }
}

// GET /api/comments/digest?limit=24&before=ISO — featured comments, newest first
async function getDigest(req, res) {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 24, 1), 60);
    const ids = String(req.query.ids || "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 30);
    // ?latest=1 -> newest approved comments that are not picks (the "Latest from readers" list)
    const latest = req.query.latest === "1";
    const where = ids.length
      ? { id: { in: ids }, status: "VISIBLE" }
      : latest
        ? { featured: false, status: "VISIBLE", parentId: null, ...(req.query.before ? { createdAt: { lt: new Date(req.query.before) } } : {}) }
        : { featured: true, status: "VISIBLE", ...(req.query.before ? { featuredAt: { lt: new Date(req.query.before) } } : {}) };
    const comments = await prisma.comment.findMany({
      where,
      orderBy: latest ? [{ createdAt: "desc" }] : [{ featuredAt: "desc" }, { createdAt: "desc" }],
      take: ids.length ? ids.length : limit,
      include: { user: PUBLIC_USER, article: { select: { title: true, slug: true } } },
    });
    res.set("Cache-Control", "public, max-age=30");
    return res.json({
      comments: comments.map((c) => ({ ...present(c), featuredAt: c.featuredAt, article: c.article })),
    });
  } catch (error) {
    console.error("Readers digest error:", error);
    return res.status(500).json({ message: "Unable to load the Readers' Digest" });
  }
}

// ------------------------------------------------------------ CMS → Comments

// GET /api/comments/admin?view=PENDING|VISIBLE|HIDDEN|REMOVED|REPORTED|FEATURED&q=&page=
async function adminList(req, res) {
  try {
    const view = String(req.query.view || "PENDING").toUpperCase();
    const q = String(req.query.q || "").trim();
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const take = 50;
    const where = {
      ...(view === "REPORTED" ? { reports: { some: { status: "OPEN" } } }
        : view === "FEATURED" ? { featured: true }
        : ["PENDING", "VISIBLE", "HIDDEN", "REMOVED"].includes(view) ? { status: view } : {}),
      ...(q ? { OR: [{ content: { contains: q, mode: "insensitive" } }, { user: { username: { contains: q, mode: "insensitive" } } }] } : {}),
    };
    const [total, rows, summary] = await Promise.all([
      prisma.comment.count({ where }),
      prisma.comment.findMany({
        where,
        orderBy: { createdAt: view === "PENDING" ? "asc" : "desc" }, // oldest waiting first
        skip: (page - 1) * take,
        take,
        include: {
          user: PUBLIC_USER,
          article: { select: { id: true, title: true, slug: true } },
          parent: { select: { content: true, user: { select: { username: true } } } },
          reports: { where: { status: "OPEN" }, select: { reason: true, createdAt: true } },
        },
      }),
      adminSummaryData(),
    ]);
    return res.json({
      total, page, pages: Math.max(1, Math.ceil(total / take)), summary,
      comments: rows.map((c) => ({
        ...present(c),
        featuredAt: c.featuredAt,
        article: c.article,
        replyTo: c.parent ? { tag: c.parent.user?.username, content: c.parent.content.slice(0, 160) } : null,
        reports: c.reports,
      })),
    });
  } catch (error) {
    console.error("Admin comments error:", error);
    return res.status(500).json({ message: "Unable to load comments" });
  }
}

async function adminSummaryData() {
  const [pending, reported, featured] = await Promise.all([
    prisma.comment.count({ where: { status: "PENDING" } }),
    prisma.comment.count({ where: { reports: { some: { status: "OPEN" } } } }),
    prisma.comment.count({ where: { featured: true } }),
  ]);
  return { pending, reported, featured };
}

async function adminSummary(req, res) {
  try { return res.json(await adminSummaryData()); }
  catch (error) { console.error("Comment summary error:", error); return res.status(500).json({ message: "Unable to load summary" }); }
}

// PATCH /api/comments/admin/:id   { status?: VISIBLE|HIDDEN|REMOVED, featured?: boolean }
async function adminUpdate(req, res) {
  try {
    const { id } = req.params;
    const current = await prisma.comment.findUnique({ where: { id }, select: { status: true, featured: true } });
    if (!current) return res.status(404).json({ message: "Comment not found" });
    const data = { moderatedById: req.user.id, moderatedAt: new Date() };
    if (req.body?.status !== undefined) {
      if (!["VISIBLE", "HIDDEN", "REMOVED", "PENDING"].includes(req.body.status)) return res.status(400).json({ message: "Unknown status" });
      data.status = req.body.status;
      if (req.body.status !== "VISIBLE") data.featured = false;
    }
    if (req.body?.featured !== undefined) {
      const on = Boolean(req.body.featured);
      if (on && (data.status || current.status) !== "VISIBLE") data.status = "VISIBLE"; // featuring approves it
      data.featured = on;
      data.featuredAt = on ? (current.featured ? undefined : new Date()) : null;
    }
    const updated = await prisma.comment.update({ where: { id }, data, include: { user: PUBLIC_USER } });
    // a decision closes open reports
    if (data.status && data.status !== current.status) {
      await prisma.commentReport.updateMany({ where: { commentId: id, status: "OPEN" }, data: { status: "RESOLVED" } });
    }
    return res.json({ comment: present(updated) });
  } catch (error) {
    console.error("Update comment error:", error);
    return res.status(500).json({ message: "Unable to update comment" });
  }
}

// POST /api/comments/admin/:id/dismiss-reports — keep the comment, close its reports
async function adminDismissReports(req, res) {
  try {
    await prisma.commentReport.updateMany({ where: { commentId: req.params.id, status: "OPEN" }, data: { status: "DISMISSED" } });
    return res.json({ ok: true });
  } catch (error) {
    console.error("Dismiss reports error:", error);
    return res.status(500).json({ message: "Unable to dismiss reports" });
  }
}

// DELETE /api/comments/admin/:id — gone for good (replies too)
async function adminDelete(req, res) {
  try {
    await prisma.comment.delete({ where: { id: req.params.id } });
    return res.json({ ok: true });
  } catch (error) {
    if (error.code === "P2025") return res.status(404).json({ message: "Comment not found" });
    console.error("Delete comment error:", error);
    return res.status(500).json({ message: "Unable to delete comment" });
  }
}

module.exports = {
  STAFF, getCommenter, getArticleComments, createComment, toggleLike, reportComment, getCounts, getDigest,
  adminList, adminSummary, adminUpdate, adminDismissReports, adminDelete,
};

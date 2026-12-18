const prisma = require("../lib/prisma");

const USER_ROLES = [
  "ADMIN",
  "EDITOR",
  "WRITER",
  "READER",
  "MODERATOR"
];

/*
 * ==========================================
 * LIST USERS
 * ==========================================
 */

// Readers are anonymous profiles made by the magazine (no email, no password); there are many,
// so they are listed separately, a page at a time, with what they have done on the site.
async function getReaders(req, res) {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const q = String(req.query.q || "").trim().slice(0, 60);
    const sort = req.query.sort === "oldest" ? "asc" : "desc";

    const where = { role: "READER", ...(q ? { username: { contains: q, mode: "insensitive" } } : {}) };
    const since7 = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [total, newThisWeek, readers] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.count({ where: { role: "READER", createdAt: { gte: since7 } } }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: sort },
        skip: (page - 1) * limit,
        take: limit,
        select: { id: true, username: true, createdAt: true, usernameChangedAt: true },
      }),
    ]);

    const ids = readers.map((r) => r.id);
    const [games, points, quizzes, reading, events] = ids.length
      ? await Promise.all([
          prisma.gameScore.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _count: { id: true }, _max: { score: true, createdAt: true } }),
          prisma.pointsTransaction.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _sum: { points: true } }),
          prisma.quizAttempt.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _count: { id: true } }),
          prisma.readingProgress.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _max: { lastReadAt: true } }),
          prisma.readerEvent.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _max: { createdAt: true } }),
        ])
      : [[], [], [], [], []];

    const by = (rows) => new Map(rows.map((r) => [r.userId, r]));
    const g = by(games), pt = by(points), qz = by(quizzes), rd = by(reading), ev = by(events);
    const latest = (...dates) => dates.filter(Boolean).sort((a, b) => new Date(b) - new Date(a))[0] || null;

    return res.json({
      total,
      newThisWeek,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      readers: readers.map((r) => ({
        id: r.id,
        username: r.username,
        joined: r.createdAt,
        renamed: Boolean(r.usernameChangedAt),
        gamesPlayed: g.get(r.id)?._count.id || 0,
        bestScore: g.get(r.id)?._max.score ?? null,
        points: pt.get(r.id)?._sum.points || 0,
        quizzes: qz.get(r.id)?._count.id || 0,
        lastActive: latest(g.get(r.id)?._max.createdAt, rd.get(r.id)?._max.lastReadAt, ev.get(r.id)?._max.createdAt, r.createdAt),
      })),
    });
  } catch (error) {
    console.error("Get readers error:", error);
    return res.status(500).json({ message: "Unable to retrieve readers" });
  }
}

async function getUsers(req, res) {
  try {
    if (req.query.type === "readers") return getReaders(req, res);
    // staff (everyone who is not a reader) unless ?type=all is asked for
    const where = req.query.type === "all" ? {} : { role: { not: "READER" } };

    const users = await prisma.user.findMany({
      where,
      select: {
        id: true,
        username: true,
        displayName: true,
        email: true,
        role: true,
        avatarUrl: true,
        createdAt: true,
        updatedAt: true
      },
      orderBy: {
        createdAt: "desc"
      }
    });

    return res.json({
      users
    });

  } catch (error) {
    console.error(
      "Get users error:",
      error
    );

    return res.status(500).json({
      message: "Unable to retrieve users"
    });
  }
}


/*
 * ==========================================
 * GET SINGLE USER
 * ==========================================
 */

async function getUser(req, res) {
  try {
    const { id } = req.params;

    const user =
      await prisma.user.findUnique({
        where: {
          id
        },
        select: {
          id: true,
          username: true,
          displayName: true,
          email: true,
          role: true,
          avatarUrl: true,
          createdAt: true,
          updatedAt: true
        }
      });

    if (!user) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    return res.json({
      user
    });

  } catch (error) {
    console.error(
      "Get user error:",
      error
    );

    return res.status(500).json({
      message: "Unable to retrieve user"
    });
  }
}


/*
 * ==========================================
 * CHANGE USER ROLE
 * ==========================================
 */

async function updateUserRole(req, res) {
  try {

    const { id } = req.params;
    const { role } = req.body;


    // ==================================================
    // VALIDATE ROLE
    // ==================================================

    if (!role) {

      return res.status(400).json({
        message: "Role is required"
      });

    }


    if (!USER_ROLES.includes(role)) {

      return res.status(400).json({
        message: "Invalid user role",
        allowedRoles: USER_ROLES
      });

    }


    // ==================================================
    // PREVENT SELF ROLE CHANGE
    // ==================================================

    if (id === req.user.id) {

      return res.status(400).json({
        message:
          "You cannot change your own role"
      });

    }


    // ==================================================
    // FIND TARGET USER
    // ==================================================

    const existingUser =
      await prisma.user.findUnique({

        where: {
          id
        },

        select: {
          id: true,
          role: true
        }

      });


    if (!existingUser) {

      return res.status(404).json({
        message: "User not found"
      });

    }


    // ==================================================
    // EDITOR PERMISSION RESTRICTION
    // ==================================================

    /*
     * Editors can manage users, but they
     * cannot create another ADMIN or change
     * an existing ADMIN.
     */

    if (req.user.role === "EDITOR") {

      if (
        existingUser.role === "ADMIN" ||
        role === "ADMIN"
      ) {

        return res.status(403).json({
          message:
            "Editors cannot modify administrator roles"
        });

      }

    }


    // ==================================================
    // UPDATE ROLE
    // ==================================================

    const user =
      await prisma.user.update({

        where: {
          id
        },

        data: {
          role
        },

        select: {
          id: true,
          username: true,
          displayName: true,
          email: true,
          role: true,
          avatarUrl: true,
          createdAt: true,
          updatedAt: true
        }

      });


    return res.json({

      message:
        "User role updated successfully",

      user

    });


  } catch (error) {

    console.error(
      "Update user role error:",
      error
    );

    return res.status(500).json({
      message:
        "Unable to update user role"
    });

  }
}


module.exports = {
  getUsers,
  getUser,
  updateUserRole
};
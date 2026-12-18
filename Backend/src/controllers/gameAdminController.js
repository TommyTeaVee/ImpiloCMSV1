// Staff view of the game leaderboards (CMS → Leaderboard).
// Readers are anonymous accounts, so staff see the username and a short id, never an email.

const prisma = require("../lib/prisma");
const { GAMES } = require("./gameScoreController");

const DAY = 24 * 60 * 60 * 1000;
const shortId = (id) => String(id).slice(0, 8);

function sinceOf(period) {
  if (period === "week") return new Date(Date.now() - 7 * DAY);
  if (period === "month") return new Date(Date.now() - 30 * DAY);
  return null;
}

// A run worth a second look: near the game's ceiling, or a finished run close to the fastest allowed.
function suspicious(row) {
  const rules = GAMES[row.game];
  if (!rules) return false;
  if (row.score >= rules.maxScore * 0.9) return true;
  if (row.completed && row.durationMs !== null && row.durationMs < rules.minDurationMs * 1.5) return true;
  return false;
}

// GET /api/games/admin/overview?game=sudoku&period=all|week|month&limit=50
async function getAdminOverview(req, res) {
  try {
    const game = String(req.query.game || "").toLowerCase();
    const period = ["week", "month"].includes(req.query.period) ? req.query.period : "all";
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
    const since = sinceOf(period);

    // totals for every game (for the cards at the top)
    const games = await Promise.all(
      Object.keys(GAMES).map(async (id) => {
        const where = { game: id, ...(since ? { createdAt: { gte: since } } : {}) };
        const [runs, completed, players, last] = await Promise.all([
          prisma.gameScore.count({ where }),
          prisma.gameScore.count({ where: { ...where, completed: true } }),
          prisma.gameScore.groupBy({ by: ["userId"], where }).then((r) => r.length),
          prisma.gameScore.findFirst({ where, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
        ]);
        return { id, runs, completed, players, lastPlayed: last?.createdAt || null, completedOnly: GAMES[id].completedOnly };
      })
    );

    if (!GAMES[game]) {
      return res.json({ period, games, game: null, players: [], recent: [] });
    }

    const rules = GAMES[game];
    const where = { game, ...(since ? { createdAt: { gte: since } } : {}) };
    const boardWhere = rules.completedOnly ? { ...where, completed: true } : where;

    const [best, counts, recentRows] = await Promise.all([
      prisma.gameScore.groupBy({
        by: ["userId"],
        where: boardWhere,
        _max: { score: true, createdAt: true },
        orderBy: { _max: { score: "desc" } },
        take: limit,
      }),
      prisma.gameScore.groupBy({ by: ["userId"], where, _count: { id: true } }),
      prisma.gameScore.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true, userId: true, game: true, score: true, mode: true, mistakes: true,
          durationMs: true, completed: true, createdAt: true,
        },
      }),
    ]);

    const userIds = [...new Set([...best.map((b) => b.userId), ...recentRows.map((r) => r.userId)])];
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, username: true, displayName: true, role: true },
    });
    const userOf = new Map(users.map((u) => [u.id, u]));
    const runsOf = new Map(counts.map((c) => [c.userId, c._count.id]));
    const nameOf = (id) => {
      const u = userOf.get(id);
      return u ? u.displayName || u.username || "reader" : "deleted reader";
    };

    const players = best.map((b, index) => ({
      rank: index + 1,
      userId: b.userId,
      shortId: shortId(b.userId),
      name: nameOf(b.userId),
      role: userOf.get(b.userId)?.role || null,
      best: b._max.score,
      runs: runsOf.get(b.userId) || 0,
      lastPlayed: b._max.createdAt,
    }));

    const recent = recentRows.map((r) => ({
      ...r,
      shortId: shortId(r.userId),
      name: nameOf(r.userId),
      suspicious: suspicious(r),
    }));

    res.set("Cache-Control", "no-store");
    return res.json({ period, games, game, rules, players, recent });
  } catch (error) {
    console.error("Game admin overview error:", error);
    return res.status(500).json({ message: "Unable to load the game leaderboards" });
  }
}

// DELETE /api/games/admin/scores/:id   — remove one run (e.g. an impossible score)
async function deleteScore(req, res) {
  try {
    const removed = await prisma.gameScore.deleteMany({ where: { id: String(req.params.id) } });
    if (!removed.count) return res.status(404).json({ message: "Score not found" });
    return res.json({ message: "Score removed" });
  } catch (error) {
    console.error("Delete game score error:", error);
    return res.status(500).json({ message: "Unable to remove the score" });
  }
}

// DELETE /api/games/admin/players/:userId?game=sudoku   — remove all of a player's runs in one game
async function deletePlayerScores(req, res) {
  try {
    const game = String(req.query.game || "").toLowerCase();
    if (!GAMES[game]) return res.status(400).json({ message: "Choose a game" });
    const removed = await prisma.gameScore.deleteMany({ where: { userId: String(req.params.userId), game } });
    return res.json({ message: `${removed.count} score(s) removed`, count: removed.count });
  } catch (error) {
    console.error("Delete player scores error:", error);
    return res.status(500).json({ message: "Unable to remove the scores" });
  }
}

module.exports = { getAdminOverview, deleteScore, deletePlayerScores };

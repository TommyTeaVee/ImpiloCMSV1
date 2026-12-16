// Scores from the embedded games (games.impilomag.co.za/<game>/).
//
// The game itself never holds a login token: it reports a finished run to the magazine page, and the
// page (which holds the reader's token) posts it here. Scores are still produced in the reader's
// browser, so they are checked for plausibility below, but they cannot be made cheat-proof.

const jwt = require("jsonwebtoken");
const prisma = require("../lib/prisma");

// Known games and their rules. A game not listed here is refused.
//   maxScore       anything above is impossible in that game
//   minDurationMs  a completed run faster than this is not believable
//   completedOnly  only finished/solved runs count on the leaderboard
const GAMES = {
  stickman: { maxScore: 1_000_000, minDurationMs: 5_000, completedOnly: false },
  sudoku: { maxScore: 6_000, minDurationMs: 30_000, completedOnly: true },
  crossword: { maxScore: 4_000, minDurationMs: 20_000, completedOnly: true },
};

const int = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : null);
const text = (v, max) => (typeof v === "string" && /^[A-Za-z0-9_.:-]{1,64}$/.test(v) ? v.slice(0, max) : null);

function gameOf(req, res) {
  const game = String(req.params.game || "").toLowerCase();
  if (!GAMES[game]) {
    res.status(404).json({ message: "Unknown game" });
    return null;
  }
  return game;
}

// The signed-in user if a valid token was sent; never fails the request.
function optionalUserId(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  try {
    return jwt.verify(header.slice(7), process.env.JWT_SECRET, { algorithms: ["HS256"] }).userId || null;
  } catch {
    return null;
  }
}

// POST /api/games/:game/scores   (signed-in reader)
async function submitScore(req, res) {
  try {
    const game = gameOf(req, res);
    if (!game) return;
    const rules = GAMES[game];
    const b = req.body || {};

    const runId = text(b.runId, 64);
    const score = int(b.score, 0, rules.maxScore);
    if (!runId || score === null) {
      return res.status(400).json({ message: "A run id and a valid score are required" });
    }

    const completed = b.completed === true;
    const durationMs = int(b.durationMs, 0, 24 * 60 * 60 * 1000);
    if (completed && durationMs !== null && durationMs < rules.minDurationMs) {
      return res.status(400).json({ message: "That run was too fast to count" });
    }

    const data = {
      userId: req.user.id,
      game,
      runId,
      mode: text(b.mode, 24) ?? (b.stage !== undefined ? text(String(b.stage), 24) : null),
      score,
      xp: int(b.xp, 0, 1_000_000),
      level: int(b.level, 0, 10_000),
      mistakes: int(b.mistakes, 0, 100_000),
      durationMs,
      completed,
    };

    // The same run sent twice (retry, two tabs) is stored once.
    const saved = await prisma.gameScore.upsert({
      where: { userId_game_runId: { userId: req.user.id, game, runId } },
      update: {},
      create: data,
    });

    return res.status(201).json({ message: "Score saved", id: saved.id });
  } catch (error) {
    console.error("Submit game score error:", error);
    return res.status(500).json({ message: "Unable to save the score" });
  }
}

// GET /api/games/:game/leaderboard?limit=20&period=all|week|month   (public)
// One row per player: their best score. Other players' ids are not sent; the caller's own row
// is marked with isMe (when it sends its token), and their rank is included even if outside the top.
async function getGameLeaderboard(req, res) {
  try {
    const game = gameOf(req, res);
    if (!game) return;
    const rules = GAMES[game];
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
    const period = ["week", "month"].includes(req.query.period) ? req.query.period : "all";

    const where = { game };
    if (rules.completedOnly) where.completed = true;
    if (period !== "all") {
      const days = period === "week" ? 7 : 30;
      where.createdAt = { gte: new Date(Date.now() - days * 24 * 60 * 60 * 1000) };
    }

    const best = await prisma.gameScore.groupBy({
      by: ["userId"],
      where,
      _max: { score: true },
      orderBy: { _max: { score: "desc" } },
      take: limit,
    });

    const userIds = best.map((b) => b.userId);
    const [users, rows] = await Promise.all([
      prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, username: true, displayName: true } }),
      // the row behind each best score (for mode and date); earliest one wins a tie
      prisma.gameScore.findMany({
        where: { ...where, userId: { in: userIds } },
        orderBy: [{ score: "desc" }, { createdAt: "asc" }],
        select: { userId: true, score: true, mode: true, createdAt: true },
      }),
    ]);
    const nameOf = new Map(users.map((u) => [u.id, u.displayName || u.username]));
    const rowOf = new Map();
    for (const r of rows) if (!rowOf.has(r.userId)) rowOf.set(r.userId, r);

    const me = optionalUserId(req);
    const entries = best.map((b) => {
      const r = rowOf.get(b.userId);
      return {
        username: nameOf.get(b.userId) || "reader",
        score: b._max.score,
        mode: r?.mode || "",
        date: r ? r.createdAt.toISOString().slice(0, 10) : "",
        isMe: !!me && b.userId === me,
      };
    });

    // the caller's own best and rank, even when they are not in the top list
    let mine = null;
    if (me) {
      const agg = await prisma.gameScore.aggregate({ where: { ...where, userId: me }, _max: { score: true } });
      const myBest = agg._max.score;
      if (myBest !== null) {
        const better = await prisma.gameScore.groupBy({
          by: ["userId"],
          where: { ...where, userId: { not: me } },
          _max: { score: true },
          having: { score: { _max: { gt: myBest } } },
        });
        mine = { score: myBest, rank: better.length + 1 };
      }
    }

    res.set("Cache-Control", "no-store");
    return res.json({ game, period, entries, me: mine });
  } catch (error) {
    console.error("Game leaderboard error:", error);
    return res.status(500).json({ message: "Unable to load the leaderboard" });
  }
}

module.exports = { submitScore, getGameLeaderboard, GAMES };

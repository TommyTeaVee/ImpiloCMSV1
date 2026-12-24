// Airtime prizes, one competition per magazine issue.
//
// Categories: each game (best score in the competition window) and "reading" (active reading time in
// the issue's flipbook). Top 3 in each category win. Nothing is paid automatically: an editor reviews
// the standings (with cheat flags), confirms the winners, the winner claims with a SA cellphone number,
// and the editor marks the airtime as sent. The number is erased once it is sent or forfeited; the rest
// of the record is kept (Consumer Protection Act: competition records for at least 3 years).
const prisma = require("../lib/prisma");
const { GAMES } = require("./gameScoreController");

const GAME_CATEGORIES = Object.keys(GAMES); // stickman, sudoku, crossword
const CATEGORIES = [...GAME_CATEGORIES, "reading"];
const LABELS = { stickman: "Stickman Ninja", sudoku: "Sudoku", crossword: "Crossword", reading: "Top reader" };
const NETWORKS = ["Vodacom", "MTN", "Cell C", "Telkom", "rain", "Other"];
const CLAIM_DAYS = 30;
const DAILY_READING_CAP = 3 * 60 * 60; // seconds of reading that can count per day
const BEAT_SECONDS = 30;
const DEFAULT_PRIZES = [{ rank: 1, amount: 50 }, { rank: 2, amount: 30 }, { rank: 3, amount: 20 }];

const jhbDay = (d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

function cleanPrizes(value) {
  const list = Array.isArray(value) ? value : DEFAULT_PRIZES;
  const out = list
    .map((p) => ({ rank: parseInt(p.rank, 10), amount: parseInt(p.amount, 10) }))
    .filter((p) => p.rank >= 1 && p.rank <= 10 && p.amount >= 1 && p.amount <= 2000)
    .sort((a, b) => a.rank - b.rank);
  return out.length ? out : DEFAULT_PRIZES;
}

// ------------------------------------------------------------ reading time

const issueCache = new Map(); // issueId -> { ok, at }
async function isLiveIssue(issueId) {
  const hit = issueCache.get(issueId);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.ok;
  const issue = await prisma.magazineIssue.findUnique({ where: { id: issueId }, select: { publishedAt: true } });
  const ok = Boolean(issue?.publishedAt && issue.publishedAt <= new Date());
  issueCache.set(issueId, { ok, at: Date.now() });
  return ok;
}

// POST /api/prizes/reading/beat   { issueId, turned }   — every 30 s while the reader is actually reading
async function readingBeat(req, res) {
  try {
    const issueId = typeof req.body?.issueId === "string" ? req.body.issueId : "";
    if (!issueId || !(await isLiveIssue(issueId))) return res.status(204).end();
    const now = new Date();
    const day = jhbDay(now);
    const key = { userId_issueId_day: { userId: req.user.id, issueId, day } };
    const row = await prisma.readingTime.findUnique({ where: key });
    if (!row) {
      await prisma.readingTime.create({ data: { userId: req.user.id, issueId, day, lastBeatAt: now, pages: req.body?.turned ? 1 : 0 } });
      return res.status(204).end();
    }
    const gap = (now - row.lastBeatAt) / 1000;
    if (gap < BEAT_SECONDS - 5) return res.status(204).end(); // too soon: ignore (no double counting)
    // a long gap means the reader went away: start counting again from now, add nothing for the gap
    const add = gap <= 90 ? Math.min(BEAT_SECONDS, Math.round(gap)) : 0;
    await prisma.readingTime.update({
      where: key,
      data: {
        lastBeatAt: now,
        seconds: Math.min(DAILY_READING_CAP, row.seconds + add),
        pages: { increment: req.body?.turned ? 1 : 0 },
      },
    });
    return res.status(204).end();
  } catch (error) {
    console.error("Reading beat error:", error);
    return res.status(204).end(); // never bother the reader with this
  }
}

// ------------------------------------------------------------ standings (with cheat flags)

async function gameStandings(comp, game, limit) {
  const rules = GAMES[game];
  const where = {
    game,
    createdAt: { gte: comp.startsAt, lte: comp.endsAt },
    user: { role: "READER" }, // staff can't win
    ...(rules.completedOnly ? { completed: true } : {}),
  };
  const best = await prisma.gameScore.groupBy({
    by: ["userId"], where, _max: { score: true }, _count: { _all: true }, _min: { durationMs: true },
    orderBy: { _max: { score: "desc" } }, take: limit,
  });
  if (!best.length) return [];
  const users = await prisma.user.findMany({ where: { id: { in: best.map((b) => b.userId) } }, select: { id: true, username: true, createdAt: true } });
  const userOf = new Map(users.map((u) => [u.id, u]));
  const days = Math.max(1, Math.ceil((Math.min(Date.now(), comp.endsAt) - comp.startsAt) / 86400000));
  return best.map((b, i) => {
    const flags = [];
    const next = best[i + 1]?._max.score;
    if (b._min.durationMs !== null && b._min.durationMs < rules.minDurationMs * 2) flags.push("very fast run");
    if (b._count._all / days > 80) flags.push(`${b._count._all} runs (${Math.round(b._count._all / days)}/day)`);
    if (i === 0 && next && b._max.score > next * 2.5) flags.push("far ahead of everyone else");
    if (b._max.score >= rules.maxScore * 0.98) flags.push("near the highest possible score");
    const u = userOf.get(b.userId);
    if (u && u.createdAt > new Date(comp.endsAt - 24 * 3600 * 1000)) flags.push("new reader profile");
    return { userId: b.userId, tag: u?.username || "reader", score: b._max.score, runs: b._count._all, flags };
  });
}

async function readingStandings(comp, limit) {
  const where = {
    day: { gte: jhbDay(comp.startsAt), lte: jhbDay(comp.endsAt) },
    user: { role: "READER" },
    ...(comp.issueId ? { issueId: comp.issueId } : {}),
  };
  const rows = await prisma.readingTime.groupBy({
    by: ["userId"], where, _sum: { seconds: true, pages: true }, _count: { _all: true },
    orderBy: { _sum: { seconds: "desc" } }, take: limit,
  });
  if (!rows.length) return [];
  const users = await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.userId) } }, select: { id: true, username: true } });
  const capped = await prisma.readingTime.groupBy({
    by: ["userId"], where: { ...where, userId: { in: rows.map((r) => r.userId) }, seconds: { gte: DAILY_READING_CAP * 0.95 } }, _count: { _all: true },
  });
  const cappedOf = new Map(capped.map((c) => [c.userId, c._count._all]));
  const tagOf = new Map(users.map((u) => [u.id, u.username]));
  return rows.map((r) => {
    const secs = r._sum.seconds || 0;
    const pages = r._sum.pages || 0;
    const flags = [];
    if (cappedOf.get(r.userId)) flags.push(`hit the 3 h daily limit on ${cappedOf.get(r.userId)} day(s)`);
    if (secs > 1800 && pages < secs / 600) flags.push(`only ${pages} page turns in ${Math.round(secs / 60)} min`);
    return { userId: r.userId, tag: tagOf.get(r.userId) || "reader", score: secs, pages, days: r._count._all, flags };
  });
}

const standingsFor = (comp, category, limit = 10) =>
  category === "reading" ? readingStandings(comp, limit) : gameStandings(comp, category, limit);

// ------------------------------------------------------------ public

const presentCompetition = (c) => ({
  id: c.id, title: c.title, startsAt: c.startsAt, endsAt: c.endsAt, status: c.status,
  prizes: cleanPrizes(c.prizes),
  categories: CATEGORIES.map((id) => ({ id, label: LABELS[id] })),
  issue: c.issue ? { title: c.issue.title, slug: c.issue.slug } : null,
});

// GET /api/prizes/current — the open competition (or the last one, with its winners)
async function getCurrent(req, res) {
  try {
    const now = new Date();
    let comp = await prisma.competition.findFirst({
      where: { status: "OPEN", startsAt: { lte: now }, endsAt: { gte: now } },
      orderBy: { endsAt: "asc" }, include: { issue: { select: { title: true, slug: true } } },
    });
    let winners = [];
    let last = null;
    if (!comp) {
      last = await prisma.competition.findFirst({
        where: { status: { in: ["OPEN", "CLOSED"] }, endsAt: { lt: now } },
        orderBy: { endsAt: "desc" }, include: { issue: { select: { title: true, slug: true } } },
      });
    }
    const shown = comp || last;
    if (shown) {
      const rows = await prisma.prizeWinner.findMany({
        where: { competitionId: shown.id, status: { not: "FORFEITED" } },
        orderBy: [{ category: "asc" }, { rank: "asc" }],
        include: { user: { select: { username: true } } },
      });
      winners = rows.map((w) => ({ category: w.category, label: LABELS[w.category], rank: w.rank, amount: w.amount, tag: w.showTag ? w.user.username : null }));
    }
    res.set("Cache-Control", "public, max-age=60");
    return res.json({ current: comp ? presentCompetition(comp) : null, last: last ? presentCompetition(last) : null, winners });
  } catch (error) {
    console.error("Current prizes error:", error);
    return res.status(500).json({ message: "Unable to load prizes" });
  }
}

// GET /api/prizes/me — my wins (and my reading time in the open competition)
async function getMine(req, res) {
  try {
    const now = new Date();
    await prisma.prizeWinner.updateMany({ where: { userId: req.user.id, status: "AWAITING_CLAIM", claimBy: { lt: now } }, data: { status: "FORFEITED" } });
    const wins = await prisma.prizeWinner.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: "desc" },
      include: { competition: { select: { title: true } } },
    });
    const open = await prisma.competition.findFirst({ where: { status: "OPEN", startsAt: { lte: now }, endsAt: { gte: now } }, orderBy: { endsAt: "asc" } });
    let readingSeconds = null;
    if (open) {
      const sum = await prisma.readingTime.aggregate({
        where: { userId: req.user.id, day: { gte: jhbDay(open.startsAt), lte: jhbDay(open.endsAt) }, ...(open.issueId ? { issueId: open.issueId } : {}) },
        _sum: { seconds: true },
      });
      readingSeconds = sum._sum.seconds || 0;
    }
    return res.json({
      readingSeconds,
      wins: wins.map((w) => ({
        id: w.id, competition: w.competition.title, category: w.category, label: LABELS[w.category], rank: w.rank,
        amount: w.amount, status: w.status, claimBy: w.claimBy, claimedAt: w.claimedAt, sentAt: w.sentAt,
        phoneLast3: w.phoneLast3, network: w.network,
      })),
    });
  } catch (error) {
    console.error("My prizes error:", error);
    return res.status(500).json({ message: "Unable to load your prizes" });
  }
}

// SA cellphone number -> 0XXXXXXXXX (10 digits, 06/07/08), or null
function saMobile(value) {
  let d = String(value || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+27")) d = "0" + d.slice(3);
  else if (d.startsWith("27") && d.length === 11) d = "0" + d.slice(2);
  return /^0[678]\d{8}$/.test(d) ? d : null;
}

// POST /api/prizes/claim/:id   { phone, network, adult, notConnected, consent, showTag }
async function claimPrize(req, res) {
  try {
    const w = await prisma.prizeWinner.findUnique({ where: { id: req.params.id } });
    if (!w || w.userId !== req.user.id) return res.status(404).json({ message: "Prize not found" });
    if (w.status !== "AWAITING_CLAIM") return res.status(409).json({ message: "This prize has already been claimed or has closed." });
    if (w.claimBy < new Date()) {
      await prisma.prizeWinner.update({ where: { id: w.id }, data: { status: "FORFEITED" } });
      return res.status(410).json({ message: "The time to claim this prize has passed." });
    }
    const b = req.body || {};
    const phone = saMobile(b.phone);
    if (!phone) return res.status(400).json({ message: "Enter a South African cellphone number, e.g. 082 123 4567." });
    if (!NETWORKS.includes(b.network)) return res.status(400).json({ message: "Choose your network." });
    if (b.adult !== true || b.notConnected !== true || b.consent !== true) {
      return res.status(400).json({ message: "Please confirm all three statements to claim." });
    }
    await prisma.prizeWinner.update({
      where: { id: w.id },
      data: {
        phone, phoneLast3: phone.slice(-3), network: b.network, declaredAt: new Date(),
        showTag: b.showTag === true, status: "CLAIMED", claimedAt: new Date(),
      },
    });
    return res.json({ message: `Thanks! We'll send R${w.amount} airtime to the number ending ${phone.slice(-3)} soon.` });
  } catch (error) {
    console.error("Claim prize error:", error);
    return res.status(500).json({ message: "Unable to claim the prize" });
  }
}

// ------------------------------------------------------------ CMS → Prizes

async function adminListCompetitions(req, res) {
  try {
    const [comps, issues] = await Promise.all([
      prisma.competition.findMany({
        orderBy: { startsAt: "desc" },
        include: { issue: { select: { id: true, title: true } }, _count: { select: { winners: true } } },
      }),
      prisma.magazineIssue.findMany({ orderBy: { publishedAt: "desc" }, select: { id: true, title: true, publishedAt: true }, take: 50 }),
    ]);
    return res.json({
      issues,
      defaults: { prizes: DEFAULT_PRIZES, categories: CATEGORIES.map((id) => ({ id, label: LABELS[id] })) },
      competitions: comps.map((c) => ({ ...presentCompetition(c), issueId: c.issueId, issueTitle: c.issue?.title || null, winnersCount: c._count.winners })),
    });
  } catch (error) {
    console.error("List competitions error:", error);
    return res.status(500).json({ message: "Unable to load competitions" });
  }
}

function competitionData(b, partial = false) {
  const data = {};
  if (!partial || b.title !== undefined) data.title = String(b.title || "").trim().slice(0, 140);
  if (!partial || b.startsAt !== undefined) data.startsAt = new Date(b.startsAt);
  if (!partial || b.endsAt !== undefined) data.endsAt = new Date(b.endsAt);
  if (!partial || b.prizes !== undefined) data.prizes = cleanPrizes(b.prizes);
  if (b.issueId !== undefined) data.issueId = b.issueId || null;
  if (b.status !== undefined && ["DRAFT", "OPEN", "CLOSED"].includes(b.status)) data.status = b.status;
  return data;
}

async function adminCreateCompetition(req, res) {
  try {
    const data = competitionData(req.body || {});
    if (!data.title) return res.status(400).json({ message: "Give the competition a title." });
    if (isNaN(data.startsAt) || isNaN(data.endsAt) || data.endsAt <= data.startsAt) return res.status(400).json({ message: "Check the start and end dates." });
    const comp = await prisma.competition.create({ data });
    return res.status(201).json({ competition: comp });
  } catch (error) {
    console.error("Create competition error:", error);
    return res.status(500).json({ message: "Unable to create the competition" });
  }
}

async function adminUpdateCompetition(req, res) {
  try {
    const data = competitionData(req.body || {}, true);
    if ((data.startsAt && isNaN(data.startsAt)) || (data.endsAt && isNaN(data.endsAt))) return res.status(400).json({ message: "Check the dates." });
    const comp = await prisma.competition.update({ where: { id: req.params.id }, data });
    return res.json({ competition: comp });
  } catch (error) {
    if (error.code === "P2025") return res.status(404).json({ message: "Competition not found" });
    console.error("Update competition error:", error);
    return res.status(500).json({ message: "Unable to update the competition" });
  }
}

// GET /api/prizes/admin/competitions/:id/standings — top 10 per category, flags, and confirmed winners
async function adminStandings(req, res) {
  try {
    const comp = await prisma.competition.findUnique({ where: { id: req.params.id }, include: { issue: { select: { title: true } } } });
    if (!comp) return res.status(404).json({ message: "Competition not found" });
    const [lists, winners] = await Promise.all([
      Promise.all(CATEGORIES.map((c) => standingsFor(comp, c))),
      prisma.prizeWinner.findMany({ where: { competitionId: comp.id }, include: { user: { select: { username: true } } } }),
    ]);
    return res.json({
      competition: { ...presentCompetition(comp), issueTitle: comp.issue?.title || null },
      categories: CATEGORIES.map((id, i) => ({
        id, label: LABELS[id], unit: id === "reading" ? "seconds" : "points",
        standings: lists[i],
        winners: winners.filter((w) => w.category === id).sort((a, b) => a.rank - b.rank)
          .map((w) => ({ id: w.id, rank: w.rank, amount: w.amount, tag: w.user.username, userId: w.userId, status: w.status, score: w.score })),
      })),
    });
  } catch (error) {
    console.error("Competition standings error:", error);
    return res.status(500).json({ message: "Unable to load standings" });
  }
}

// POST /api/prizes/admin/competitions/:id/winners   { category, userIds: [1st, 2nd, 3rd] }
async function adminConfirmWinners(req, res) {
  try {
    const comp = await prisma.competition.findUnique({ where: { id: req.params.id } });
    if (!comp) return res.status(404).json({ message: "Competition not found" });
    const category = req.body?.category;
    if (!CATEGORIES.includes(category)) return res.status(400).json({ message: "Unknown category" });
    const prizes = cleanPrizes(comp.prizes);
    const userIds = (Array.isArray(req.body?.userIds) ? req.body.userIds : []).filter(Boolean).slice(0, prizes.length);
    if (new Set(userIds).size !== userIds.length) return res.status(400).json({ message: "The same reader can't win twice in one category." });

    const standings = await standingsFor(comp, category, 50);
    const scoreOf = new Map(standings.map((s) => [s.userId, s.score]));
    if (userIds.some((id) => !scoreOf.has(id))) return res.status(400).json({ message: "Winners must come from this category's standings." });

    const existing = await prisma.prizeWinner.findMany({ where: { competitionId: comp.id, category } });
    const locked = existing.filter((w) => ["CLAIMED", "SENT"].includes(w.status));
    if (locked.length) return res.status(409).json({ message: "Some winners in this category already claimed: change them one by one instead." });

    const claimBy = new Date(Date.now() + CLAIM_DAYS * 86400000);
    await prisma.$transaction([
      prisma.prizeWinner.deleteMany({ where: { competitionId: comp.id, category } }),
      ...userIds.map((userId, i) =>
        prisma.prizeWinner.create({
          data: { competitionId: comp.id, userId, category, rank: prizes[i].rank, amount: prizes[i].amount, score: scoreOf.get(userId), claimBy },
        })
      ),
    ]);
    return res.json({ ok: true });
  } catch (error) {
    console.error("Confirm winners error:", error);
    return res.status(500).json({ message: "Unable to confirm the winners" });
  }
}

// GET /api/prizes/admin/winners?status=CLAIMED — the payout list (with numbers, for sending airtime)
async function adminWinners(req, res) {
  try {
    await prisma.prizeWinner.updateMany({ where: { status: "AWAITING_CLAIM", claimBy: { lt: new Date() } }, data: { status: "FORFEITED", phone: null } });
    const status = ["AWAITING_CLAIM", "CLAIMED", "SENT", "FORFEITED"].includes(req.query.status) ? req.query.status : undefined;
    const rows = await prisma.prizeWinner.findMany({
      where: status ? { status } : {},
      orderBy: [{ status: "asc" }, { claimedAt: "asc" }, { createdAt: "desc" }],
      take: 300,
      include: { user: { select: { username: true } }, competition: { select: { title: true } }, sentBy: { select: { username: true } } },
    });
    return res.json({
      winners: rows.map((w) => ({
        id: w.id, competition: w.competition.title, category: w.category, label: LABELS[w.category], rank: w.rank, amount: w.amount,
        tag: w.user.username, status: w.status, claimBy: w.claimBy, claimedAt: w.claimedAt, sentAt: w.sentAt,
        phone: w.phone, phoneLast3: w.phoneLast3, network: w.network, reference: w.reference, note: w.note, sentBy: w.sentBy?.username || null,
      })),
    });
  } catch (error) {
    console.error("Prize winners error:", error);
    return res.status(500).json({ message: "Unable to load winners" });
  }
}

// PATCH /api/prizes/admin/winners/:id   { action: "sent", reference } | { action: "forfeit", note }
async function adminUpdateWinner(req, res) {
  try {
    const w = await prisma.prizeWinner.findUnique({ where: { id: req.params.id } });
    if (!w) return res.status(404).json({ message: "Winner not found" });
    const action = req.body?.action;
    if (action === "sent") {
      if (w.status !== "CLAIMED") return res.status(409).json({ message: "Only claimed prizes can be marked as sent." });
      await prisma.prizeWinner.update({
        where: { id: w.id },
        data: { status: "SENT", sentAt: new Date(), sentById: req.user.id, reference: String(req.body?.reference || "").slice(0, 80) || null, phone: null },
      });
    } else if (action === "forfeit") {
      if (w.status === "SENT") return res.status(409).json({ message: "This prize was already sent." });
      await prisma.prizeWinner.update({ where: { id: w.id }, data: { status: "FORFEITED", note: String(req.body?.note || "").slice(0, 300) || null, phone: null } });
    } else {
      return res.status(400).json({ message: "Unknown action" });
    }
    return res.json({ ok: true });
  } catch (error) {
    console.error("Update winner error:", error);
    return res.status(500).json({ message: "Unable to update the winner" });
  }
}

// GET /api/prizes/admin/competitions/:id/export.csv — the record to keep (no phone numbers)
async function adminExport(req, res) {
  try {
    const comp = await prisma.competition.findUnique({ where: { id: req.params.id } });
    if (!comp) return res.status(404).json({ message: "Competition not found" });
    const rows = await prisma.prizeWinner.findMany({
      where: { competitionId: comp.id }, orderBy: [{ category: "asc" }, { rank: "asc" }],
      include: { user: { select: { username: true } }, sentBy: { select: { username: true } } },
    });
    const cell = (v) => {
      const s = v === null || v === undefined ? "" : String(v);
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const lines = [
      ["competition", "starts", "ends", "category", "rank", "prize_rands", "winner_tag", "score", "status", "declared_at", "claimed_at", "phone_ending", "network", "sent_at", "sent_by", "reference", "note"].join(","),
      ...rows.map((w) => [
        comp.title, comp.startsAt.toISOString(), comp.endsAt.toISOString(), LABELS[w.category], w.rank, w.amount, w.user.username, w.score, w.status,
        w.declaredAt?.toISOString(), w.claimedAt?.toISOString(), w.phoneLast3, w.network, w.sentAt?.toISOString(), w.sentBy?.username, w.reference, w.note,
      ].map(cell).join(",")),
    ];
    res.set("Content-Type", "text/csv; charset=utf-8");
    res.set("Content-Disposition", `attachment; filename="impilo-prizes-${comp.id.slice(0, 8)}.csv"`);
    return res.send(lines.join("\n"));
  } catch (error) {
    console.error("Export winners error:", error);
    return res.status(500).json({ message: "Unable to export" });
  }
}

module.exports = {
  readingBeat, getCurrent, getMine, claimPrize,
  adminListCompetitions, adminCreateCompetition, adminUpdateCompetition, adminStandings,
  adminConfirmWinners, adminWinners, adminUpdateWinner, adminExport,
  CATEGORIES, LABELS, NETWORKS,
};

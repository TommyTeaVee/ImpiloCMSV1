#!/usr/bin/env node
// One-off clean-up: every media address in the database -> the R2 public address.
//
//   node scripts/migrate-media-urls.js            dry run: shows what would change, changes nothing
//   node scripts/migrate-media-urls.js --check    dry run + checks every new address really loads from R2
//   node scripts/migrate-media-urls.js --apply    writes the changes
//   node scripts/migrate-media-urls.js --apply --dedupe
//                                                 also merges library entries that point at the same file
//                                                 (blocks are re-pointed to the oldest entry first)
//
// Take a backup first:  pg_dump "$DATABASE_URL" > before-media-migration.sql
//
// Touches: MediaAsset.url + provider, ArticleBlock.content, ArticleRevision.content,
//          MagazinePage.content, MagazineIssue.coverUrl, User.avatarUrl.

require("dotenv").config();
const { PrismaPg } = require("@prisma/adapter-pg");
const { PrismaClient } = require("@prisma/client");
const { normalizeMediaUrl, normalizeProvider, normalizeJsonUrls, publicBase } = require("../src/lib/mediaUrl");

const APPLY = process.argv.includes("--apply");
const CHECK = process.argv.includes("--check");
const DEDUPE = process.argv.includes("--dedupe");

// The plain client: the app's client rewrites addresses on read, which would hide what is stored.
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const changes = [];
const toCheck = new Set();
const note = (table, id, field, from, to) => {
  changes.push({ table, id, field, from, to });
  if (typeof to === "string" && to.startsWith("http")) toCheck.add(to);
};

async function mediaAssets() {
  const rows = await db.mediaAsset.findMany({ select: { id: true, url: true, provider: true } });
  const odd = [];
  for (const m of rows) {
    const url = m.provider === "YOUTUBE" ? m.url : normalizeMediaUrl(m.url);
    const provider = normalizeProvider(m.provider, m.url);
    if (url !== m.url) note("MediaAsset", m.id, "url", m.url, url);
    if (provider !== m.provider) note("MediaAsset", m.id, "provider", m.provider, provider);
    if (provider === "R2" && !/^https?:\/\//.test(url)) odd.push(m);
    if (APPLY && (url !== m.url || provider !== m.provider)) {
      await db.mediaAsset.update({ where: { id: m.id }, data: { url, provider } });
    }
  }
  if (odd.length) {
    console.log(`\n${odd.length} library entr${odd.length === 1 ? "y has" : "ies have"} no usable address (fix or delete them in the Media Library):`);
    for (const m of odd) console.log(`  ${m.id}  ${m.url}`);
  }
}

async function jsonColumn(model, table, field = "content") {
  const rows = await db[model].findMany({ select: { id: true, [field]: true } });
  for (const r of rows) {
    if (r[field] == null) continue;
    const { value, changed } = normalizeJsonUrls(r[field]);
    if (!changed) continue;
    const before = JSON.stringify(r[field]);
    const after = JSON.stringify(value);
    note(table, r.id, field, `${before.length} chars`, `${after.length} chars`);
    for (const m of after.matchAll(/"(https?:\/\/[^"]+)"/g)) if (m[1].startsWith(publicBase())) toCheck.add(m[1]);
    if (APPLY) await db[model].update({ where: { id: r.id }, data: { [field]: value } });
  }
}

async function stringColumn(model, table, field) {
  const rows = await db[model].findMany({ where: { NOT: { [field]: null } }, select: { id: true, [field]: true } });
  for (const r of rows) {
    const next = normalizeMediaUrl(r[field]);
    if (next === r[field]) continue;
    note(table, r.id, field, r[field], next);
    if (APPLY) await db[model].update({ where: { id: r.id }, data: { [field]: next } });
  }
}

async function dedupe() {
  const rows = await db.mediaAsset.findMany({ where: { provider: { in: ["R2", "CLOUDFRONT"] } }, orderBy: { createdAt: "asc" }, select: { id: true, url: true } });
  const byUrl = new Map();
  for (const m of rows) {
    const url = normalizeMediaUrl(m.url);
    if (!/^https?:\/\//.test(url)) continue;
    if (!byUrl.has(url)) byUrl.set(url, []);
    byUrl.get(url).push(m.id);
  }
  let merged = 0;
  for (const [url, ids] of byUrl) {
    if (ids.length < 2) continue;
    const [keep, ...extra] = ids;
    console.log(`  duplicate x${ids.length}: ${url}  -> keeping ${keep}`);
    if (APPLY) {
      await db.$transaction([
        db.articleBlock.updateMany({ where: { mediaId: { in: extra } }, data: { mediaId: keep } }),
        db.mediaAsset.deleteMany({ where: { id: { in: extra } } }),
      ]);
    }
    merged += extra.length;
  }
  console.log(merged ? `${merged} duplicate entr${merged === 1 ? "y" : "ies"} ${APPLY ? "merged" : "would be merged"}.` : "No duplicates.");
}

async function checkUrls() {
  const list = [...toCheck];
  console.log(`\nChecking ${list.length} address(es) on R2...`);
  const missing = [];
  for (let i = 0; i < list.length; i += 8) {
    await Promise.all(list.slice(i, i + 8).map(async (u) => {
      try {
        const r = await fetch(u, { method: "HEAD" });
        if (!r.ok) missing.push(`${r.status}  ${u}`);
      } catch (e) {
        missing.push(`ERR  ${u}  (${e.message})`);
      }
    }));
  }
  if (missing.length) {
    console.log(`${missing.length} not found on R2 (copy these files into the bucket, same key):`);
    missing.forEach((m) => console.log("  " + m));
  } else console.log("All addresses load.");
}

(async () => {
  console.log(`Public media address: ${publicBase()}`);
  console.log(APPLY ? "MODE: APPLY (writing changes)\n" : "MODE: dry run (nothing is written; add --apply)\n");

  await mediaAssets();
  await jsonColumn("articleBlock", "ArticleBlock");
  await jsonColumn("articleRevision", "ArticleRevision");
  await jsonColumn("magazinePage", "MagazinePage");
  await stringColumn("magazineIssue", "MagazineIssue", "coverUrl");
  await stringColumn("user", "User", "avatarUrl");

  const byTable = {};
  for (const c of changes) byTable[c.table] = (byTable[c.table] || 0) + 1;
  console.log("\nChanges:", Object.keys(byTable).length ? byTable : "none");
  for (const c of changes.slice(0, 40)) console.log(`  ${c.table}.${c.field} ${c.id}\n     ${c.from}\n  -> ${c.to}`);
  if (changes.length > 40) console.log(`  ... and ${changes.length - 40} more`);

  if (DEDUPE) { console.log("\nDuplicates in the Media Library:"); await dedupe(); }
  if (CHECK) await checkUrls();

  await db.$disconnect();
})().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});

// Refreshes the Instagram snapshot (followers, latest posts, photos) of every model with an Instagram link.
// Run by cron once a day:   30 3 * * *  cd /root/ImpiloCMSV1/Backend && node scripts/sync-instagram.js >> /root/instagram-sync.log 2>&1
//   node scripts/sync-instagram.js            all models with Instagram
//   node scripts/sync-instagram.js --featured featured models only
require("dotenv").config();
const prisma = require("../src/lib/prisma");
const ig = require("../src/lib/instagram");

const onlyFeatured = process.argv.includes("--featured");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  if (!ig.configured()) { console.error("IG_ACCESS_TOKEN / IG_BUSINESS_ID are not set in .env"); process.exit(1); }
  const profiles = await prisma.modelProfile.findMany({
    where: onlyFeatured ? { representation: "featured" } : {},
    select: { articleId: true, socials: true, instagramData: true, article: { select: { title: true } } },
  });
  let ok = 0, failed = 0;
  console.log(`${new Date().toISOString()} · Instagram sync · ${profiles.length} profiles`);
  for (const p of profiles) {
    const handle = ig.handleOf(p.socials?.instagram) || ig.handleOf(p.socials?.instagram2);
    if (!handle) continue;
    try {
      const snap = await ig.syncProfile(p);
      await prisma.modelProfile.update({ where: { articleId: p.articleId }, data: { instagramData: snap, instagramSyncedAt: new Date() } });
      ok += 1;
      console.log(`  ✓ ${p.article.title} @${snap.username}: ${snap.followers ?? "?"} followers, ${snap.media.length} posts${snap.second ? ` · @${snap.second.username}${snap.second.error ? ` ✗ ${snap.second.error}` : `: ${snap.second.followers ?? "?"} followers`}` : ""}`);
    } catch (e) {
      failed += 1;
      console.log(`  ✗ ${p.article.title} @${handle}: ${e.message}`);
      if (e.status === 503 || e.status === 429) break; // token problem or hourly limit: stop for today
    }
    await wait(3000);
  }
  console.log(`done: ${ok} updated, ${failed} failed`);
  await prisma.$disconnect();
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });

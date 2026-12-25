// Fills in a Profile (CMS → Models → Profile) for the imported 2025 models: cover poster, location,
// Instagram, and a first guess at categories. Existing profiles are never overwritten.
//   node scripts/seed-model-profiles.js            (shows what it would do)
//   node scripts/seed-model-profiles.js --apply    (saves)
require("dotenv").config();
const prisma = require("../src/lib/prisma");
const models = require("./data/models-2025.json");

const apply = process.argv.includes("--apply");
const guess = (m) => {
  const s = `${m.subtitle} ${(m.bio || []).join(" ")}`.toLowerCase();
  const c = [];
  if (/runway|catwalk|fashion show/.test(s)) c.push("runway");
  if (/pageant|crowned|\bmiss\b|\bmr\b|queen|king/.test(s)) c.push("pageant");
  if (/editorial|photoshoot|shoot/.test(s)) c.push("editorial");
  if (/commercial|brand|campaign|influenc/.test(s)) c.push("commercial");
  if (/fitness|gym|athlet/.test(s)) c.push("fitness");
  if (/beauty|make-?up|skin/.test(s)) c.push("beauty");
  if (/creative|artist|music|singer|actor|actress|presenter/.test(s)) c.push("creative");
  return c.length ? c : ["editorial"];
};
const insta = (v) => {
  const h = String(v || "").trim().replace(/^@/, "");
  if (!h) return null;
  return /^https?:\/\//.test(h) ? h.replace(/^http:/, "https:") : `https://instagram.com/${h}`;
};

(async () => {
  let made = 0, skipped = 0, missing = 0;
  for (const m of models) {
    const article = await prisma.article.findUnique({ where: { slug: m.slug }, select: { id: true, modelProfile: { select: { articleId: true } } } });
    if (!article) { missing++; console.log(`  – ${m.name}: no article with slug ${m.slug} (run import-models.js first)`); continue; }
    if (article.modelProfile) { skipped++; console.log(`  = ${m.name}: already has a profile`); continue; }
    const data = {
      coverUrl: m.poster || null,
      location: m.place || "South Africa",
      categories: guess(m),
      socials: insta(m.instagram) ? { instagram: insta(m.instagram) } : {},
      coverLines: [],
      stats: [],
    };
    console.log(`  + ${m.name}: ${data.categories.join(", ")}${data.socials.instagram ? " · Instagram" : ""}`);
    if (apply) await prisma.modelProfile.create({ data: { articleId: article.id, ...data } });
    made++;
  }
  console.log(`\n${apply ? "Created" : "Would create"} ${made} profile(s); ${skipped} already had one; ${missing} model(s) not found.`);
  if (!apply) console.log("Nothing saved. Run again with --apply to save.");
  await prisma.$disconnect();
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });

// One-time move of newsletter subscribers from the model-registration database into the CMS.
//
//   REG_DATABASE_URL="$(grep ^DATABASE_URL= /root/ImpilRegForm/Backend/.env | cut -d= -f2- | tr -d '"')" \
//     node scripts/import-subscribers.js            # dry run: shows what would be imported
//   ... node scripts/import-subscribers.js --apply  # writes them
//
// Existing CMS subscribers are never changed. Nobody is emailed. Safe to run twice.
require("dotenv").config();
const { Client } = require("pg");
const prisma = require("../src/lib/prisma");

const apply = process.argv.includes("--apply");
const isEmail = (v) => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

(async () => {
  const url = process.env.REG_DATABASE_URL;
  if (!url) {
    console.error("Set REG_DATABASE_URL to the registration database (see the comment at the top).");
    process.exit(1);
  }
  const reg = new Client({ connectionString: url.split("?")[0] });
  await reg.connect();
  const { rows } = await reg.query('SELECT "fullname", "email", "subscribedAt" FROM "Subscriber" ORDER BY "subscribedAt" ASC');
  await reg.end();

  let added = 0, already = 0, invalid = 0;
  for (const r of rows) {
    const email = String(r.email || "").trim().toLowerCase();
    if (!isEmail(email)) { invalid += 1; console.log(`  skip (not an email): ${r.email}`); continue; }
    const exists = await prisma.subscriber.findUnique({ where: { email }, select: { id: true } });
    if (exists) { already += 1; continue; }
    added += 1;
    if (apply) {
      await prisma.subscriber.create({
        data: { email, fullName: r.fullname || null, source: "import", createdAt: r.subscribedAt || new Date() },
      });
    }
  }
  console.log(`\n${rows.length} in the registration database: ${added} ${apply ? "imported" : "to import"}, ${already} already in the CMS, ${invalid} not valid.`);
  if (!apply && added) console.log("Dry run only. Add --apply to import them.");
  await prisma.$disconnect();
})().catch(async (err) => {
  console.error(err.message);
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});

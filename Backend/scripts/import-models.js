// One-time import of the models from the 2025/26 highlights issue into the CMS, as DRAFT articles
// in the "Model Editorial" layout. Review each one in the editor, then publish it.
// Published articles in the Model Editorial or Comp Card layout appear on /api/models
// (used by the models page on co.impilomag.co.za).
//
//   node scripts/import-models.js                    # dry run: checks every photo in R2, writes nothing
//   node scripts/import-models.js --apply            # creates the drafts
//   node scripts/import-models.js --apply --author=you@impilomag.co.za
//
// Safe to run twice: a model whose slug already exists is skipped. Photos that R2 does not have are left out.
require("dotenv").config();
const path = require("path");
const prisma = require("../src/lib/prisma");

const apply = process.argv.includes("--apply");
const authorArg = (process.argv.find((a) => a.startsWith("--author=")) || "").split("=")[1];
const MODELS = require(path.join(__dirname, "data", "models-2025.json"));
const TEMPLATE = "MODEL_EDITORIAL";
const THEME = "BROWN_NUDE";
const MAX_GALLERY = 12;

const layout = (role) => ({ editorialLayout: { role, template: TEMPLATE, theme: THEME } });
const text = (value, role = "body-full") => ({ type: "TEXT", content: { text: value, ...layout(role) } });
const heading = (value, role = "section-heading") => ({ type: "HEADING", content: { text: value, ...layout(role) } });
const image = (url, role, caption = "") => ({ type: "IMAGE", url, caption, content: layout(role) });

async function exists(url) {
  try {
    const res = await fetch(url, { method: "HEAD" });
    return res.ok;
  } catch {
    return false;
  }
}

function blocksFor(model, photos) {
  const [hero, portrait, ...rest] = photos;
  const blocks = [
    text("IMPILO MODELS", "eyebrow"),
    heading(model.name, "title"),
    text([model.subtitle, model.place].filter(Boolean).join(" · "), "deck"),
  ];
  if (hero) blocks.push(image(hero, "hero"));
  if (portrait) blocks.push(image(portrait, "portrait"));
  model.bio.forEach((p) => blocks.push(text(p)));
  if (model.interests.length) {
    blocks.push(heading("Interests & Vision"));
    blocks.push(text(model.interests.join("\n")));
  }
  const gallery = rest.slice(0, MAX_GALLERY);
  if (gallery.length) {
    blocks.push(heading("Gallery"));
    gallery.forEach((url) => blocks.push(image(url, "gallery")));
  }
  blocks.push(heading("Book & Follow"));
  blocks.push(text([
    `Bookings: agency@impilomag.co.za`,
    model.instagram ? `Instagram: ${model.instagram.replace(/^https?:\/\/(www\.)?/, "")}` : "",
  ].filter(Boolean).join("\n")));
  return blocks;
}

const words = (blocks) => blocks.reduce((n, b) => n + (b.content.text ? b.content.text.split(/\s+/).filter(Boolean).length : 0), 0);

(async () => {
  const author = authorArg
    ? await prisma.user.findUnique({ where: { email: authorArg } })
    : await prisma.user.findFirst({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" } });
  if (!author) throw new Error(authorArg ? `No user with email ${authorArg}` : "No ADMIN user found (use --author=email)");
  console.log(`${apply ? "IMPORTING" : "DRY RUN"} · ${MODELS.length} models · author: ${author.email || author.username}\n`);

  let created = 0, skipped = 0, missingPhotos = 0;
  for (const model of MODELS) {
    const taken = await prisma.article.findUnique({ where: { slug: model.slug }, select: { id: true } });
    if (taken) { skipped += 1; console.log(`- ${model.name}: skipped (slug "${model.slug}" already exists)`); continue; }

    const ok = [];
    for (const url of model.photos) {
      if (await exists(url)) ok.push(url);
      else { missingPhotos += 1; console.log(`    missing in R2: ${url}`); }
    }
    const blocks = blocksFor(model, ok);
    console.log(`- ${model.name}: ${ok.length}/${model.photos.length} photos, ${blocks.length} blocks${apply ? "" : " (not written)"}`);
    if (!apply) continue;

    const data = [];
    for (const b of blocks) {
      if (b.type !== "IMAGE") { data.push({ type: b.type, content: b.content }); continue; }
      const media = (await prisma.mediaAsset.findFirst({ where: { url: b.url } }))
        || (await prisma.mediaAsset.create({
          data: { type: "IMAGE", provider: "R2", url: b.url, filename: decodeURIComponent(b.url.split("/").pop()), caption: b.caption || null, altText: model.name },
        }));
      data.push({ type: "IMAGE", content: b.content, mediaId: media.id });
    }

    await prisma.article.create({
      data: {
        title: model.name,
        slug: model.slug,
        excerpt: [model.subtitle, model.place].filter(Boolean).join(" · "),
        status: "DRAFT",
        wordCount: words(blocks),
        authorId: author.id,
        blocks: { create: data.map((b, position) => ({ ...b, position })) },
      },
    });
    created += 1;
  }

  console.log(`\n${apply ? "created" : "would create"}: ${apply ? created : MODELS.length - skipped} · skipped: ${skipped} · photos missing in R2: ${missingPhotos}`);
  if (!apply) console.log("Nothing written. Run again with --apply to create the drafts.");
  await prisma.$disconnect();
})().catch(async (e) => { console.error("import failed:", e.message); await prisma.$disconnect(); process.exit(1); });

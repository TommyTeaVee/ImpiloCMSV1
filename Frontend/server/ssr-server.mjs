/**
 * IMPILO page server (SSR)
 * ------------------------
 * Renders public pages (/, /articles/:slug) to full HTML on request, using
 * the bundle built by: vite build --ssr src/entry-server.jsx --outDir dist/server
 *
 * - No npm dependencies: only Node built-ins (Node 18+ for global fetch).
 * - Your Express API is untouched; this server only READS from it.
 * - Private pages (/editorial, /admin, /reader, /preview) get the plain app
 *   shell and are marked noindex.
 *
 * Place this file at:  Frontend/server/ssr-server.mjs
 * Run:                 node server/ssr-server.mjs
 *
 * Settings (environment variables, all optional):
 *   PORT          default 3001
 *   HOST          default 127.0.0.1
 *   API_URL       default https://api.impilomag.co.za/api
 *   SITE_URL      default https://impilomag.co.za  (used for canonical links + sitemap)
 *   CACHE_TTL_MS  default 60000
 */

import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const CLIENT_DIR = path.join(ROOT, "dist", "client");
const SERVER_ENTRY = path.join(ROOT, "dist", "server", "entry-server.js");

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || "127.0.0.1";
const API = (process.env.API_URL || "https://api.impilomag.co.za/api").replace(/\/$/, "");
const SITE = (process.env.SITE_URL || "https://impilomag.co.za").replace(/\/$/, "");
const CACHE_TTL_MS = Number(process.env.CACHE_TTL_MS) || 60_000;
const SITEMAP_TTL_MS = 10 * 60_000;
const MAX_CACHE_ENTRIES = 300;

const PRIVATE_PREFIXES = [
  "/editorial",
  "/admin",
  "/reader",
  "/preview",
  "/media-picker-test",
  "/cloudfront-test",
];

const MIME = {
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

/* ------------------------------------------------------------------
   Startup: load the HTML template and the server bundle once
   ------------------------------------------------------------------ */

const template = await fs.readFile(path.join(CLIENT_DIR, "index.html"), "utf-8");

if (!template.includes("<!--app-head-->") || !template.includes("<!--app-html-->")) {
  console.error(
    "dist/client/index.html is missing the <!--app-head--> or <!--app-html--> marker.\n" +
      "Check index.html in the project root, then run: npm run build"
  );
  process.exit(1);
}

const { render, GAMES = [], gameBySlug = () => null } = await import(pathToFileURL(SERVER_ENTRY).href);

/* ------------------------------------------------------------------
   Small helpers
   ------------------------------------------------------------------ */

const esc = (s = "") =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const cache = new Map();

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.expires < Date.now()) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function cacheSet(key, value, ttl = CACHE_TTL_MS) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    cache.delete(cache.keys().next().value); // drop the oldest entry
  }
  cache.set(key, { value, expires: Date.now() + ttl });
}

async function apiGet(p) {
  const res = await fetch(`${API}${p}`, {
    signal: AbortSignal.timeout(8000),
    headers: { Accept: "application/json" },
  });
  if (res.status === 404) return { status: 404, data: null };
  if (!res.ok) throw new Error(`${p} -> ${res.status}`);
  return { status: 200, data: await res.json() };
}

function safeRender(url, data) {
  const html = render(url, data);
  if (!html || html.includes("Switched to client rendering")) {
    throw new Error(`Server render failed for ${url}`);
  }
  return html;
}

/** Fill the template. `url` marks which URL the HTML was rendered for. */
function buildPage({ head, html = "", data = null, url = "" }) {
  const payload = data
    ? `<script>window.__DATA__=${JSON.stringify(data)
        .replace(/</g, "\\u003c")
        .replace(/\u2028|\u2029/g, "")}</script>`
    : "";

  let page = template;
  if (url) {
    page = page.replace('<div id="root">', () => `<div id="root" data-path="${esc(url)}">`);
  }
  return page
    .replace("<!--app-head-->", () => head)
    .replace("<!--app-html-->", () => html)
    .replace("</body>", () => `${payload}</body>`);
}

const SHELL_HEAD = `<title>Impilo Magazine</title>`;

function shellPage() {
  return buildPage({ head: SHELL_HEAD });
}

const SITE_NAME = "Impilo Magazine";
const SITE_DESC =
  "Impilo Magazine is a South African digital magazine covering fashion, lifestyle, culture and business.";
const PARENT_SITE = "https://co.impilomag.co.za"; // Impilo Digital Media Group

// Collapse whitespace, strip tags, cut at a word boundary.
function clip(text, max = 160) {
  const t = String(text || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return cut.slice(0, cut.lastIndexOf(" ") > 80 ? cut.lastIndexOf(" ") : cut.length) + "…";
}

const absoluteUrl = (u) => {
  if (!u) return "";
  if (/^https?:\/\//i.test(u)) return u;
  return u.startsWith("/") ? `${SITE}${u}` : "";
};

const sortedBlocks = (article) =>
  [...(article?.blocks || [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

// Same rules as src/lib/articleBlocks.js, so the <title>, description and image match what the
// article page and the magazine show.
const blockContent = (b) => {
  const c = b?.content;
  if (typeof c === "string") { try { return JSON.parse(c) ?? {}; } catch { return { text: c }; } }
  return c ?? {};
};
const blockText = (b) => { const c = blockContent(b); return typeof c.text === "string" ? c.text : ""; };
const blockRole = (b) => {
  const c = blockContent(b); const l = c.editorialLayout || {};
  if (b?.type === "TEXT" && (l.variant === "FOOTNOTE" || l.role === "footnote" || c.footnote === true)) return "footnote";
  return String(l.role || "").trim().toLowerCase();
};
const cleanTitle = (t = "") => String(t).replace(/^\s*#{1,6}\s+/, "").trim();

// The headline the reader sees: the title block if the article has one, else the article title.
function articleTitle(article) {
  const t = sortedBlocks(article).find((b) => blockRole(b) === "title");
  return cleanTitle(blockText(t)) || cleanTitle(article?.title);
}

// Description: CMS excerpt, else the first body paragraph (never the title, deck, eyebrow or a footnote).
function articleDescription(article) {
  const excerpt = clip(article?.excerpt);
  if (excerpt) return excerpt;
  const firstText = sortedBlocks(article).find(
    (b) => (b.type === "TEXT" || b.type === "PARAGRAPH") && blockText(b).trim() &&
      !["title", "deck", "eyebrow", "footnote"].includes(blockRole(b))
  );
  return clip(blockText(firstText)) || SITE_DESC;
}

// Social/search image: the first real image in the article (template placeholders are skipped).
function articleImage(article) {
  const img = sortedBlocks(article).find((b) => {
    const url = b.type === "IMAGE" && (b.media?.url || blockContent(b).url);
    return url && !/YOUR_[A-Z_]+_URL/.test(url);
  });
  return absoluteUrl(img?.media?.url || blockContent(img).url);
}

// JSON-LD must not be able to close the script tag.
const jsonLdTag = (obj) =>
  `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;

function headFor({
  title,
  desc,
  canonicalPath,
  type = "website",
  image = "",
  published = "",
  modified = "",
  author = "",
  jsonLd = null,
}) {
  const canonical = `${SITE}${canonicalPath === "/" ? "" : canonicalPath}`;
  const lines = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<link rel="canonical" href="${esc(canonical)}">`,
    `<meta name="robots" content="index, follow, max-image-preview:large">`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}">`,
    `<meta property="og:locale" content="en_ZA">`,
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(canonical)}">`,
    `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
  ];
  if (image) {
    lines.push(`<meta property="og:image" content="${esc(image)}">`);
    lines.push(`<meta name="twitter:image" content="${esc(image)}">`);
  }
  if (type === "article") {
    if (published) lines.push(`<meta property="article:published_time" content="${esc(published)}">`);
    if (modified) lines.push(`<meta property="article:modified_time" content="${esc(modified)}">`);
    if (author) lines.push(`<meta name="author" content="${esc(author)}">`);
  }
  if (jsonLd) lines.push(jsonLdTag(jsonLd));
  return lines.join("\n");
}

const PUBLISHER = {
  "@type": "Organization",
  name: SITE_NAME,
  url: SITE,
  parentOrganization: { "@type": "Organization", name: "Impilo Digital Media Group", url: PARENT_SITE },
};

const unwrapArticle = (j) => j?.article ?? j?.data ?? j;
const listArticles = (j) =>
  Array.isArray(j) ? j : j?.articles ?? j?.data ?? [];

/* ------------------------------------------------------------------
   Page builders. Each returns { status, body, headers }
   ------------------------------------------------------------------ */

const HTML = "text/html; charset=utf-8";
const PUBLIC_CACHE = "public, max-age=60";

async function homePage() {
  const cached = cacheGet("page:/");
  if (cached) return cached;

  const { data } = await apiGet("/articles");
  const articles = listArticles(data);
  const payload = { articles };

  const result = {
    status: 200,
    headers: { "Content-Type": HTML, "Cache-Control": PUBLIC_CACHE },
    body: buildPage({
      head: headFor({
        title: "Impilo Magazine | Fashion, Culture & Lifestyle from South Africa",
        desc: SITE_DESC,
        canonicalPath: "/",
        jsonLd: {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              name: SITE_NAME,
              url: SITE,
              inLanguage: "en-ZA",
              publisher: { "@type": "Organization", name: SITE_NAME },
            },
            {
              "@type": "Organization",
              name: SITE_NAME,
              url: SITE,
              parentOrganization: { "@type": "Organization", name: "Impilo Digital Media Group", url: PARENT_SITE },
              email: "info@impilomag.co.za",
              address: {
                "@type": "PostalAddress",
                streetAddress: "24 Landau Terrace, Richmond",
                addressLocality: "Johannesburg",
                postalCode: "2092",
                addressCountry: "ZA",
              },
              sameAs: [
                PARENT_SITE,
                "https://instagram.com/impilomag",
                "https://facebook.com/impilomag",
                "https://www.linkedin.com/company/impilomedia",
                "https://tiktok.com/@impilomag",
                "https://youtube.com/@impilomag",
              ],
            },
          ],
        },
      }),
      html: safeRender("/", payload),
      data: payload,
      url: "/",
    }),
  };

  cacheSet("page:/", result);
  return result;
}

// Fixed pages: About, Contact, Privacy (rendered on the server, listed in the sitemap).
const STATIC_PAGES = {
  "/about": {
    title: `About | ${SITE_NAME}`,
    desc: "Impilo is a Johannesburg-based digital magazine and media house for fashion, culture and entertainment, founded at the UCT GSB Solution Space in Cape Town. Our mission: to create for showbiz what Netflix created for movies.",
  },
  "/contact": {
    title: `Contact | ${SITE_NAME}`,
    desc: "Contact Impilo Magazine for editorial enquiries, story ideas, advertising, partnerships and corrections: info@impilomag.co.za.",
  },
  "/readers-digest": {
    title: `Readers' Digest | ${SITE_NAME}`,
    desc: "What Impilo Magazine readers are saying: the best reader comments on our fashion, culture and entertainment stories, picked by the editors.",
  },
  "/competition-rules": {
    title: `Airtime prize rules | ${SITE_NAME}`,
    desc: "How Impilo Magazine's free airtime competition works: top 3 players in every game and top 3 readers each issue, who can win, claiming and privacy.",
  },
  "/privacy": {
    title: `Privacy Policy | ${SITE_NAME}`,
    desc: "How Impilo Magazine collects and uses information, including cookies, analytics and Google advertising, and how to exercise your rights under POPIA.",
  },
};

// Readers' Digest: rendered with the editors' latest picks so search engines see the comments.
async function digestPage() {
  const pathname = "/readers-digest";
  const key = "page:/readers-digest";
  const cached = cacheGet(key);
  if (cached) return cached;
  let digest = null;
  try {
    const [picks, latest] = await Promise.all([
      apiGet("/comments/digest?limit=24"),
      apiGet("/comments/digest?limit=24&latest=1"),
    ]);
    digest = { picks: picks.data?.comments || [], latest: latest.data?.comments || [] };
  } catch { /* the page loads them in the browser instead */ }
  const meta = STATIC_PAGES[pathname];
  const data = digest ? { digest } : {};
  const result = {
    status: 200,
    headers: { "Content-Type": HTML, "Cache-Control": "public, max-age=120" },
    body: buildPage({
      head: headFor({ title: meta.title, desc: meta.desc, canonicalPath: pathname }),
      html: safeRender(pathname, data),
      data,
      url: pathname,
    }),
  };
  cacheSet(key, result);
  return result;
}

function staticPage(pathname) {
  const meta = STATIC_PAGES[pathname];
  if (!meta) return null;

  const key = `page:${pathname}`;
  const cached = cacheGet(key);
  if (cached) return cached;

  const result = {
    status: 200,
    headers: { "Content-Type": HTML, "Cache-Control": PUBLIC_CACHE },
    body: buildPage({
      head: headFor({ title: meta.title, desc: meta.desc, canonicalPath: pathname }),
      html: safeRender(pathname, {}),
      data: {},
      url: pathname,
    }),
  };

  cacheSet(key, result);
  return result;
}

// Impilo Models: /models (index) and /models/:slug (cover, editorial, portfolio, booking)
async function modelsIndexPage() {
  const key = "page:/models";
  const cached = cacheGet(key);
  if (cached) return cached;
  let models = null;
  try { models = (await apiGet("/models")).data?.models || null; } catch { /* loads in the browser */ }
  const data = models ? { models } : {};
  const result = {
    status: 200,
    headers: { "Content-Type": HTML, "Cache-Control": PUBLIC_CACHE },
    body: buildPage({
      head: headFor({
        title: `Impilo Models | ${SITE_NAME}`,
        desc: "Meet the faces of Impilo: South African models for runway, editorial, commercial and brand campaigns. View portfolios and book through Impilo Models, Johannesburg.",
        canonicalPath: "/models",
        image: models?.[0]?.photo || undefined,
      }),
      html: safeRender("/models", data),
      data,
      url: "/models",
    }),
  };
  cacheSet(key, result);
  return result;
}

async function modelPage(slug) {
  const key = `page:/models/${slug}`;
  const cached = cacheGet(key);
  if (cached) return cached;
  const { status, data } = await apiGet(`/models/${encodeURIComponent(slug)}`);
  if (status === 404 || !data?.model) return notFoundPage();
  const m = data.model;
  const desc = (m.subtitle || `${m.name}, Impilo model${m.profile?.location ? ` based in ${m.profile.location}` : ""}. View the portfolio and book through Impilo Models.`).slice(0, 160);
  const sameAs = Object.values(m.profile?.socials || {});
  const payload = { [`model:${slug}`]: m };
  const result = {
    status: 200,
    headers: { "Content-Type": HTML, "Cache-Control": PUBLIC_CACHE },
    body: buildPage({
      head: headFor({
        title: `${m.name}: Impilo Models | ${SITE_NAME}`,
        desc,
        canonicalPath: `/models/${slug}`,
        type: "profile",
        image: m.profile?.cover || undefined,
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          mainEntity: {
            "@type": "Person",
            name: m.name,
            jobTitle: "Model",
            description: desc,
            url: `${SITE}/models/${slug}`,
            ...(m.profile?.cover ? { image: m.profile.cover } : {}),
            ...(m.profile?.location ? { homeLocation: { "@type": "Place", name: m.profile.location } } : {}),
            ...(sameAs.length ? { sameAs } : {}),
            ...(m.profile?.representation === "inhouse" ? { affiliation: PUBLISHER } : m.profile?.agency?.name ? { affiliation: { "@type": "Organization", name: m.profile.agency.name, ...(m.profile.agency.url ? { url: m.profile.agency.url } : {}) } } : {}),
          },
        },
      }),
      html: safeRender(`/models/${slug}`, payload),
      data: payload,
      url: `/models/${slug}`,
    }),
  };
  cacheSet(key, result);
  return result;
}

async function articlePage(slug) {
  const key = `page:/articles/${slug}`;
  const cached = cacheGet(key);
  if (cached) return cached;

  const { status, data } = await apiGet(`/articles/public/${encodeURIComponent(slug)}`);
  if (status === 404) return notFoundPage();

  const article = unwrapArticle(data);
  if (!article?.title) return notFoundPage();

  const payload = { [`article:${slug}`]: article };

  const result = {
    status: 200,
    headers: { "Content-Type": HTML, "Cache-Control": PUBLIC_CACHE },
    body: buildPage({
      head: headFor({
        title: `${articleTitle(article)} | ${SITE_NAME}`,
        desc: articleDescription(article),
        canonicalPath: `/articles/${slug}`,
        type: "article",
        image: articleImage(article),
        published: article.publishedAt || "",
        modified: article.updatedAt || article.publishedAt || "",
        author: article.author?.displayName || "",
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: articleTitle(article).slice(0, 110),
          description: articleDescription(article),
          mainEntityOfPage: `${SITE}/articles/${slug}`,
          inLanguage: "en-ZA",
          ...(articleImage(article) ? { image: [articleImage(article)] } : {}),
          ...(article.publishedAt ? { datePublished: article.publishedAt } : {}),
          dateModified: article.updatedAt || article.publishedAt || undefined,
          ...(article.author?.displayName
            ? { author: { "@type": "Person", name: article.author.displayName } }
            : { author: { "@type": "Organization", name: SITE_NAME } }),
          publisher: PUBLISHER,
        },
      }),
      html: safeRender(`/articles/${slug}`, payload),
      data: payload,
      url: `/articles/${slug}`,
    }),
  };

  cacheSet(key, result);
  return result;
}

/* ------------------------------------------------------------------
   Game pages: /games and /games/<slug>. Real pages about each game (how to play, controls,
   scoring, tips, FAQ, the live leaderboard) so search engines and AdSense see content, not
   just a game frame.
   ------------------------------------------------------------------ */

// A few latest stories for the "From the magazine" links (small: slug and title only).
async function latestStories() {
  const cached = cacheGet("games:articles");
  if (cached) return cached;
  let list = [];
  try {
    const { data } = await apiGet("/articles");
    list = listArticles(data)
      .filter((a) => a?.slug && a?.title)
      .slice(0, 4)
      .map((a) => ({ slug: a.slug, title: articleTitle(a) || a.title }));
  } catch { /* the page still works without them */ }
  cacheSet("games:articles", list);
  return list;
}

const BREADCRUMB = (items) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })),
});

async function gamesHubPage() {
  const cached = cacheGet("page:/games");
  if (cached) return cached;
  const payload = { "games:articles": await latestStories() };
  const result = {
    status: 200,
    headers: { "Content-Type": HTML, "Cache-Control": PUBLIC_CACHE },
    body: buildPage({
      head: headFor({
        title: `Free Online Games | ${SITE_NAME}`,
        desc: "Play free games on Impilo Magazine: Stickman Ninja, RPG Sudoku and RPG Crossword. Daily puzzles, no download, and a readers' leaderboard.",
        canonicalPath: "/games",
        jsonLd: {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "CollectionPage",
              name: "Impilo Play: free online games",
              url: `${SITE}/games`,
              inLanguage: "en-ZA",
              isPartOf: { "@type": "WebSite", name: SITE_NAME, url: SITE },
            },
            {
              "@type": "ItemList",
              itemListElement: GAMES.map((g, i) => ({
                "@type": "ListItem", position: i + 1, url: `${SITE}/games/${g.slug}`, name: g.title,
              })),
            },
            BREADCRUMB([[SITE_NAME, SITE], ["Games", `${SITE}/games`]]),
          ],
        },
      }),
      html: safeRender("/games", payload),
      data: payload,
      url: "/games",
    }),
  };
  cacheSet("page:/games", result);
  return result;
}

async function gameGuidePage(slug) {
  const game = gameBySlug(slug);
  if (!game) return notFoundPage();
  const key = `page:/games/${game.slug}`;
  const cached = cacheGet(key);
  if (cached) return cached;

  let board = null;
  try {
    const { data } = await apiGet(`/games/${game.slug}/leaderboard?limit=10`);
    board = (data?.entries || []).map((e) => ({ username: e.username, score: e.score }));
  } catch { /* the browser loads it instead */ }

  const payload = { [`game:${game.slug}:board`]: board, "games:articles": await latestStories() };
  const url = `${SITE}/games/${game.slug}`;
  const result = {
    status: 200,
    headers: { "Content-Type": HTML, "Cache-Control": PUBLIC_CACHE },
    body: buildPage({
      head: headFor({
        title: `${game.title}: Play Free Online | ${SITE_NAME}`,
        desc: game.description,
        canonicalPath: `/games/${game.slug}`,
        jsonLd: {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "VideoGame",
              name: game.title,
              url,
              description: game.description,
              genre: game.genre,
              gamePlatform: ["Web browser", "Mobile web browser"],
              applicationCategory: "Game",
              operatingSystem: "Any",
              inLanguage: "en-ZA",
              isAccessibleForFree: true,
              offers: { "@type": "Offer", price: "0", priceCurrency: "ZAR" },
              publisher: PUBLISHER,
            },
            {
              "@type": "FAQPage",
              mainEntity: game.faq.map(([q, a]) => ({
                "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a },
              })),
            },
            BREADCRUMB([[SITE_NAME, SITE], ["Games", `${SITE}/games`], [game.title, url]]),
          ],
        },
      }),
      html: safeRender(`/games/${game.slug}`, payload),
      data: payload,
      url: `/games/${game.slug}`,
    }),
  };
  cacheSet(key, result);
  return result;
}

function notFoundPage() {
  // data-path "/__404__" never matches the address bar, so the browser
  // re-renders fresh instead of trying to hydrate.
  return {
    status: 404,
    headers: {
      "Content-Type": HTML,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
    body: buildPage({
      head: `<title>Page not found</title><meta name="robots" content="noindex">`,
      html: safeRender("/__404__", {}),
      data: {},
      url: "/__404__",
    }),
  };
}

/* Magazine issue (/read/<slug> and /read/<slug>/page/<n>) */
async function readerPage(slug) {
  const key = `page:/read/${slug}`;
  const cached = cacheGet(key);
  if (cached) return cached;

  let magazine;
  try {
    const { status, data } = await apiGet(`/magazines/public/${encodeURIComponent(slug)}/pages`);
    if (status === 404) return notFoundPage();
    magazine = data?.magazine;
  } catch (err) {
    console.error("[ssr] reader page", slug, err.message);
    return shellResponse(); // API down: plain app, still indexable
  }
  if (!magazine) return notFoundPage();

  const pages = Array.isArray(magazine.pages) ? magazine.pages : [];
  const issueLabel = [magazine.volume && `Volume ${magazine.volume}`, magazine.issueNumber && `Issue ${magazine.issueNumber}`]
    .filter(Boolean).join(" · ");
  const items = [];
  for (const p of pages) {
    const c = p.content && typeof p.content === "object" ? p.content : {};
    if (p.article?.slug) {
      items.push({
        title: p.article.title || p.title || "Story",
        text: p.article.excerpt || "",
        href: `/articles/${p.article.slug}`,
        kind: "Story",
      });
    } else if (p.type === "GAME" || c.game) {
      const g = c.game || {};
      items.push({ title: g.title || p.title || "Game", text: g.description || c.description || "", kind: "Play" });
    } else if (p.title && !["COVER", "CONTENTS", "HIGHLIGHTS"].includes(p.type)) {
      items.push({ title: p.title, text: typeof c.description === "string" ? c.description : "", kind: "" });
    }
  }
  const games = items.filter((i) => i.kind === "Play").map((i) => i.title);
  const stories = items.filter((i) => i.kind === "Story").map((i) => i.title);
  const desc = [
    `${magazine.title}${issueLabel ? ` (${issueLabel})` : ""} from Impilo Magazine.`,
    stories.length ? `Inside: ${stories.slice(0, 4).join(", ")}.` : "",
    games.length ? `Play: ${games.slice(0, 3).join(", ")}.` : "",
  ].filter(Boolean).join(" ").slice(0, 300);

  const html = `<main class="uk-container uk-container-small uk-margin-top impilo-reader-summary">
<p class="uk-text-meta">IMPILO MAGAZINE${issueLabel ? ` · ${esc(issueLabel)}` : ""}</p>
<h1>${esc(magazine.title)}</h1>
${magazine.coverUrl ? `<img src="${esc(magazine.coverUrl)}" alt="${esc(magazine.title)} cover" style="max-width:100%;height:auto" loading="eager">` : ""}
<h2>In this issue</h2>
<ol>${items.map((i) => `<li>${i.kind ? `<strong>${esc(i.kind)}:</strong> ` : ""}${i.href ? `<a href="${esc(i.href)}">${esc(i.title)}</a>` : esc(i.title)}${i.text ? `<p>${esc(i.text)}</p>` : ""}</li>`).join("")}</ol>
<p><a href="/">More from Impilo Magazine</a></p>
</main>`;

  const result = {
    status: 200,
    headers: { "Content-Type": HTML, "Cache-Control": PUBLIC_CACHE },
    body: buildPage({
      head: headFor({
        title: `${magazine.title} | ${SITE_NAME}`,
        desc,
        canonicalPath: `/read/${magazine.slug || slug}`,
        image: magazine.coverUrl || "",
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "PublicationIssue",
          name: magazine.title,
          ...(magazine.issueNumber ? { issueNumber: String(magazine.issueNumber) } : {}),
          url: `${SITE}/read/${magazine.slug || slug}`,
          ...(magazine.coverUrl ? { image: magazine.coverUrl } : {}),
          isPartOf: { "@type": "Periodical", name: SITE_NAME, publisher: PUBLISHER },
        },
      }),
      html,
    }).replace('<div id="root">', '<div id="root" data-client-only="true">'),
  };
  cacheSet(key, result);
  return result;
}

function shellResponse({ status = 200, noindex = false, robots = "" } = {}) {
  const tag = robots || (noindex ? "noindex, nofollow" : "");
  return {
    status,
    headers: {
      "Content-Type": HTML,
      "Cache-Control": "no-store",
      ...(tag ? { "X-Robots-Tag": tag } : {}),
    },
    body: tag
      ? buildPage({ head: `${SHELL_HEAD}\n<meta name="robots" content="${tag}">` })
      : shellPage(),
  };
}

async function sitemap() {
  const cached = cacheGet("sitemap");
  if (cached) return cached;

  const { data } = await apiGet("/articles");
  const articles = listArticles(data);
  let models = [];
  try { models = (await apiGet("/models")).data?.models || []; } catch { /* optional */ }
  let issues = [];
  try {
    const mags = await apiGet("/magazines");
    issues = (mags.data?.magazines || []).filter((m) => m?.slug);
  } catch { /* sitemap still works without the issues */ }

  const urls = [
    `<url><loc>${esc(SITE)}</loc></url>`,
    ...Object.keys(STATIC_PAGES).map((p) => `<url><loc>${esc(`${SITE}${p}`)}</loc></url>`),
    `<url><loc>${esc(`${SITE}/games`)}</loc></url>`,
    `<url><loc>${esc(`${SITE}/models`)}</loc></url>`,
    ...models.filter((m) => m?.slug).map((m) => `<url><loc>${esc(`${SITE}/models/${m.slug}`)}</loc></url>`),
    ...GAMES.map((g) => `<url><loc>${esc(`${SITE}/games/${g.slug}`)}</loc></url>`),
    ...articles
      .filter((a) => a?.slug)
      .map((a) => {
        const last = a.updatedAt || a.publishedAt;
        return `<url><loc>${esc(`${SITE}/articles/${a.slug}`)}</loc>${
          last ? `<lastmod>${new Date(last).toISOString()}</lastmod>` : ""
        }</url>`;
      }),
    ...issues.map((m) => `<url><loc>${esc(`${SITE}/read/${m.slug}`)}</loc>${
      m.updatedAt || m.publishedAt ? `<lastmod>${new Date(m.updatedAt || m.publishedAt).toISOString()}</lastmod>` : ""
    }</url>`),
  ];

  const result = {
    status: 200,
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=600" },
    body: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>`,
  };

  cacheSet("sitemap", result, SITEMAP_TTL_MS);
  return result;
}

// Google AdSense authorised-sellers file, served at /ads.txt
const ADSENSE_PUB_ID = process.env.ADSENSE_PUB_ID || "pub-6553808631548762";

function adsTxt() {
  return {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
    body: `google.com, ${ADSENSE_PUB_ID}, DIRECT, f08c47fec0942fa0\n`,
  };
}

function robots() {
  return {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
    body: `User-agent: *
${PRIVATE_PREFIXES.filter((p) => !p.includes("test")).map((p) => `Disallow: ${p}`).join("\n")}
Sitemap: ${SITE}/sitemap.xml
`,
  };
}

/* ------------------------------------------------------------------
   Static files (scripts, styles, images). Nginx should serve these in
   production; this also makes local testing work.
   ------------------------------------------------------------------ */

async function staticFile(pathname) {
  const filePath = path.join(CLIENT_DIR, pathname);
  if (!filePath.startsWith(CLIENT_DIR + path.sep)) return null; // path traversal guard
  if (path.basename(filePath) === "index.html") return null;

  try {
    const body = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    return {
      status: 200,
      headers: {
        "Content-Type": MIME[ext] || "application/octet-stream",
        "Cache-Control": pathname.startsWith("/assets/")
          ? "public, max-age=31536000, immutable"
          : "public, max-age=3600",
      },
      body,
    };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------
   Request routing
   ------------------------------------------------------------------ */

const isPrivate = (p) =>
  PRIVATE_PREFIXES.some((prefix) => p === prefix || p.startsWith(`${prefix}/`));

async function route(pathname) {
  if (pathname === "/robots.txt") return robots();
  if (pathname === "/sitemap.xml") return sitemap();
  if (pathname === "/ads.txt") return adsTxt();

  if (path.extname(pathname)) {
    const file = await staticFile(pathname);
    if (file) return file;
    return {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      body: "Not found",
    };
  }

  if (pathname === "/") return homePage();

  if (pathname === "/readers-digest") return digestPage();
  if (STATIC_PAGES[pathname]) return staticPage(pathname);

  const article = pathname.match(/^\/articles\/([A-Za-z0-9_-]+)$/);
  if (article) return articlePage(article[1]);

  if (pathname === "/models") return modelsIndexPage();
  const modelSlug = pathname.match(/^\/models\/([A-Za-z0-9_-]+)$/);
  if (modelSlug) return modelPage(modelSlug[1]);

  if (pathname === "/games") return gamesHubPage();
  const gameGuide = pathname.match(/^\/games\/([A-Za-z0-9_-]+)$/);
  if (gameGuide) return gameGuidePage(gameGuide[1]);

  if (isPrivate(pathname)) return shellResponse({ noindex: true });

  // Magazine reader: client-rendered (page-flip needs the browser). Search engines see an empty
  // page here, so keep these out of the index; each story is indexed at /articles/<slug> instead.
  // "follow" lets crawlers still follow links once they render the page.
  // Magazine reader: the flipbook itself is drawn in the browser, but every reader address is sent
  // with the issue's real contents (cover, stories with links, games with their descriptions) so
  // search engines and AdSense see a proper page. It used to be an empty page marked noindex, which
  // AdSense reported on every game page.
  const reader = pathname.match(/^\/read\/([A-Za-z0-9_-]+)(\/page\/\d+)?$/);
  if (reader) return readerPage(reader[1]);

  return notFoundPage();
}

function send(req, res, { status, headers, body }) {
  res.writeHead(status, {
    ...headers,
    "X-Content-Type-Options": "nosniff",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(req.method === "HEAD" ? undefined : body);
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return send(req, res, {
        status: 405,
        headers: { "Content-Type": "text/plain; charset=utf-8", Allow: "GET, HEAD" },
        body: "Method not allowed",
      });
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    } catch {
      return send(req, res, {
        status: 400,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
        body: "Bad request",
      });
    }

    if (pathname.length > 1) pathname = pathname.replace(/\/+$/, "");

    const result = await route(pathname);
    send(req, res, result);
  } catch (err) {
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.url}:`, err.message);

    // Page could not be rendered (API down or render error): serve the app
    // shell so the browser can still try, but signal the failure.
    try {
      const shell = shellResponse({ status: 503 });
      shell.headers["Retry-After"] = "30";
      send(req, res, shell);
    } catch {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Server error");
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`IMPILO page server on http://${HOST}:${PORT}`);
  console.log(`API: ${API}`);
  console.log(`Site URL: ${SITE}`);
});

process.on("unhandledRejection", (err) => console.error("Unhandled rejection:", err));
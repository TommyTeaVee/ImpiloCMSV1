// ==================================================
// ADS READINESS CHECK
// --------------------------------------------------
// A rehearsal of the Google AdSense site review. It reads the public
// magazine the way Google's crawler does (plain HTML, no JavaScript)
// and scores what AdSense reviewers look at. It only reads the site.
// The last results are kept in a small file so the CMS can show
// progress over time.
// ==================================================

const fs = require("fs");
const os = require("os");
const path = require("path");

const SITE = (process.env.PUBLIC_SITE_URL || process.env.SITE_URL || "https://impilomag.co.za").replace(/\/+$/, "");
const PUB = process.env.ADSENSE_PUB_ID || "pub-6553808631548762";
const UA =
  "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const HISTORY_FILE = process.env.ADS_CHECK_HISTORY || path.join(os.homedir(), ".impilo-ads-check.json");
const MAX_ARTICLES = 60;

const PASS = "pass";
const WARN = "warn";
const FAIL = "fail";


// ---------- reading pages ----------

const MAX_BODY = 3 * 1024 * 1024; // never read more than 3 MB of one page
const DEADLINE_MS = Number(process.env.ADS_CHECK_DEADLINE_MS) || 150 * 1000; // the whole check stops after 2.5 minutes, whatever happens
let deadline = 0;

const sameSite = (url) => {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return host === new URL(SITE).hostname.replace(/^www\./, "");
  } catch {
    return false;
  }
};

async function readCapped(res) {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BODY) {
      await reader.cancel().catch(() => {});
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString("utf8");
}

async function get(url, { timeout = 20000 } = {}) {
  const started = Date.now();
  // only ever read our own site (the sitemap could name anything)
  if (!sameSite(url)) return { status: 0, url, body: "", secs: 0, error: "not our site" };
  const left = deadline - Date.now();
  if (left <= 0) return { status: 0, url, body: "", secs: 0, skipped: true, error: "skipped: the check ran out of time" };
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "text/html,*/*" },
      redirect: "follow", // fetch gives up after 20 redirects, so a redirect loop can't hang the check
      signal: AbortSignal.timeout(Math.min(timeout, left)),
    });
    const body = await readCapped(res);
    return { status: res.status, url: res.url || url, body, secs: (Date.now() - started) / 1000 };
  } catch (e) {
    if (e.name === "TimeoutError" && Date.now() >= deadline) return { status: 0, url, body: "", secs: (Date.now() - started) / 1000, skipped: true, error: "skipped" };
    const why = e.name === "TimeoutError" ? "timed out" : /redirect/i.test(String(e.cause || e.message)) ? "too many redirects" : "couldn't connect";
    return { status: 0, url, body: "", secs: (Date.now() - started) / 1000, error: why };
  }
}

const decode = (s) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

function textOf(page) {
  return decode(
    String(page || "")
      .replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<(nav|footer|header)[^>]*>[\s\S]*?<\/\1>/gi, " ") // body text only
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

const wordCount = (page) => (textOf(page).match(/[A-Za-zÀ-ÿ']{2,}/g) || []).length;
const linksOf = (page) => new Set([...String(page || "").matchAll(/href="(\/[^"#?]*)"/g)].map((m) => m[1]));
const noindex = (page) => /<meta[^>]+name="robots"[^>]*noindex/i.test(page || "");

async function inBatches(list, size, fn) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(...(await Promise.all(list.slice(i, i + size).map(fn))));
  return out;
}

// ---------- the check ----------

async function runCheck(progress = () => {}) {
  deadline = Date.now() + DEADLINE_MS;
  const items = [];
  const add = (status, area, message, fix = "") => items.push({ status, area, message, fix });
  const details = { thin: [], authors: [], brokenLinks: [], articleCount: 0, averageWords: 0 };

  // 1. Site reachable, HTTPS, one address
  progress("Opening the home page");
  const home = await get(`${SITE}/`);
  if (home.status !== 200) {
    add(FAIL, "Site up", `The home page couldn't be opened (${home.status || home.error}). Google rejects sites it can't open.`, "Check that the magazine server (pm2 impilo-web) is running, then run the check again.");
    // nothing else can be judged fairly without the home page
    return finish(items, { thin: [], authors: [], brokenLinks: [], articleCount: 0, averageWords: 0 }, true);
  } else {
    add(
      home.secs < 2.5 ? PASS : WARN,
      "Site up",
      `Home page opened in ${home.secs.toFixed(1)} seconds.`,
      home.secs < 2.5 ? "" : "Aim for under 2.5 seconds: smaller cover images help most."
    );
  }

  const http = await get(SITE.replace(/^https:/, "http:") + "/");
  add(
    http.url.startsWith("https://") ? PASS : WARN,
    "Secure address",
    http.url.startsWith("https://") ? "http:// visitors are sent to the secure https:// address." : "http:// does not move to https://.",
    http.url.startsWith("https://") ? "" : "Add an http → https redirect in nginx."
  );

  const wwwRes = await get(SITE.replace("://", "://www.") + "/");
  const sameHost = wwwRes.status === 200 && new URL(wwwRes.url).host === new URL(SITE).host;
  add(
    sameHost ? PASS : WARN,
    "One address",
    sameHost ? "www.impilomag.co.za goes to impilomag.co.za." : "www.impilomag.co.za doesn't lead to the main address.",
    sameHost ? "" : "Point www to the same site and redirect it, so Google sees one magazine, not two."
  );

  // 2. What the crawler sees on the home page
  const homeWords = wordCount(home.body);
  add(
    homeWords >= 300 ? PASS : homeWords >= 120 ? WARN : FAIL,
    "Home page text",
    `${homeWords} words of readable text before any JavaScript runs.`,
    homeWords >= 300 ? "" : "Show more stories on the home page (headline and intro for each), aiming for 300+ words."
  );
  if (/Loading IMPILO/i.test(home.body)) add(WARN, "Home page text", 'Google sees "Loading IMPILO…" on the home page.', "The page should arrive with its content already in it.");
  if (noindex(home.body)) add(FAIL, "Indexing", "The home page tells Google not to list it (noindex).", "Remove the noindex tag from the home page.");
  add(
    home.body.includes(PUB) ? PASS : FAIL,
    "AdSense code",
    home.body.includes(PUB) ? "Your AdSense code is on the home page." : "Your AdSense code was not found on the home page.",
    home.body.includes(PUB) ? "" : "Add the AdSense script with your publisher ID to the page head."
  );

  // 3. Trust pages, linked from the page Google reads
  const homeLinks = linksOf(home.body);
  for (const [p, name, need] of [
    ["/about", "About page", 250],
    ["/contact", "Contact page", 40],
    ["/privacy", "Privacy policy", 400],
  ]) {
    const r = await get(SITE + p);
    const w = r.status === 200 ? wordCount(r.body) : 0;
    if (r.status !== 200) add(FAIL, name, `${p} answered ${r.status || r.error}.`, `Make sure ${p} opens.`);
    else if (!homeLinks.has(p)) add(FAIL, name, `${p} exists (${w} words) but the home page doesn't link to it.`, "Link it from the footer on every page.");
    else if (w < need) add(WARN, name, `${p} is linked but short (${w} words).`, `Aim for ${need}+ words.`);
    else add(PASS, name, `Linked from the home page, ${w} words.`);

    if (p === "/privacy" && r.status === 200) {
      const low = r.body.toLowerCase();
      const missing = [
        ["cookie", "cookies"],
        ["google", "Google as an ad partner"],
        ["advert", "advertising"],
      ].filter(([t]) => !low.includes(t));
      if (missing.length)
        add(WARN, name, `The privacy policy doesn't mention ${missing.map((m) => m[1]).join(", ")}.`, "AdSense requires the privacy policy to explain cookies and Google's advertising.");
    }
    if (p === "/contact" && r.status === 200 && !/@impilomag\.co\.za|<form/i.test(r.body)) {
      add(WARN, name, "No email address or form is visible on the contact page.", "Show an email address or the contact form.");
    }
  }

  // 4. ads.txt, robots.txt, sitemap
  const ads = await get(`${SITE}/ads.txt`);
  const adsOk = ads.status === 200 && new RegExp(`google\\.com\\s*,\\s*${PUB}\\s*,\\s*DIRECT\\s*,\\s*f08c47fec0942fa0`, "i").test(ads.body);
  add(adsOk ? PASS : FAIL, "ads.txt", adsOk ? "ads.txt has the right Google line." : `ads.txt is missing or wrong (answered ${ads.status}).`, adsOk ? "" : `It must contain: google.com, ${PUB}, DIRECT, f08c47fec0942fa0`);

  progress("Reading ads.txt, robots.txt and the sitemap");
  const robots = await get(`${SITE}/robots.txt`);
  if (robots.status !== 200) add(WARN, "robots.txt", `robots.txt couldn't be read (${robots.status || robots.error}).`, "It should open at /robots.txt.");
  const blocked = /^user-agent:\s*(\*|googlebot|mediapartners-google)\s*$(?:\n(?!user-agent).*)*\n\s*disallow:\s*\/\s*$/im.test(robots.body || "");
  if (robots.status === 200) add(blocked ? FAIL : PASS, "robots.txt", blocked ? "robots.txt blocks the whole site for Google." : "robots.txt lets Google in.", blocked ? "Remove 'Disallow: /' for Google." : "");

  const sitemap = await get(`${SITE}/sitemap.xml`);
  const urls = [...String(sitemap.body || "").matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => decode(m[1]));
  let articleUrls = urls.filter((u) => u.includes("/articles/") && sameSite(u));
  add(
    sitemap.status === 200 && urls.length ? PASS : FAIL,
    "Sitemap",
    `${urls.length} pages in sitemap.xml, ${articleUrls.length} of them articles.`,
    sitemap.status === 200 && urls.length ? "Submit it in Google Search Console if you haven't." : "sitemap.xml should list every public page."
  );

  // 5. Articles: how many, how long, who wrote them
  progress(`Reading ${Math.min(articleUrls.length, MAX_ARTICLES)} articles`);
  if (!articleUrls.length) articleUrls = [...homeLinks].filter((p) => p.startsWith("/articles/")).map((p) => SITE + p);
  const authors = {};
  const broken = [];
  const noidx = [];
  const counts = [];
  await inBatches(articleUrls.slice(0, MAX_ARTICLES), 6, async (u) => {
    const r = await get(u);
    if (r.skipped) return; // ran out of time: not the article's fault
    if (r.status !== 200) return broken.push({ url: u, status: r.status || r.error });
    if (noindex(r.body)) noidx.push(u);
    const w = wordCount(r.body);
    counts.push(w);
    const title = (r.body.match(/<title>([^<]+)<\/title>/i) || [])[1];
    if (w < 500) details.thin.push({ url: u, words: w, title: title ? decode(title).replace(/\s*\|.*$/, "") : u });
    const m = r.body.match(/"author"\s*:\s*\{[^}]*"name"\s*:\s*"([^"]+)"/) || textOf(r.body).match(/\bBy ((?:[A-Z][\w'.-]+ ?){1,4})/);
    const who = m ? m[1].trim() : "No author";
    authors[who] = (authors[who] || 0) + 1;
  });
  const n = counts.length;
  details.articleCount = n;
  if (articleUrls.length > MAX_ARTICLES) add(PASS, "Articles checked", `The first ${MAX_ARTICLES} of ${articleUrls.length} articles were read in detail.`);
  add(
    n >= 25 ? PASS : n >= 12 ? WARN : FAIL,
    "Number of articles",
    `${n} article${n === 1 ? "" : "s"} Google can read.`,
    n >= 25 ? "" : `Aim for 25+ original articles before applying (${Math.max(0, 25 - n)} to go). Publish 2–3 a week.`
  );
  if (n) {
    const avg = Math.round(counts.reduce((a, b) => a + b, 0) / n);
    details.averageWords = avg;
    add(
      avg >= 700 && !details.thin.length ? PASS : WARN,
      "Article length",
      `Average ${avg} words; ${details.thin.length} article${details.thin.length === 1 ? "" : "s"} under 500 words.`,
      details.thin.length ? "Expand the short ones (listed below) to 600+ words, or combine them." : ""
    );
  }
  details.thin.sort((a, b) => a.words - b.words);
  if (broken.length) add(FAIL, "Broken articles", `${broken.length} article${broken.length === 1 ? " in the sitemap doesn't" : "s in the sitemap don't"} open.`, "Unpublish them or fix their links.");
  if (noidx.length) add(FAIL, "Indexing", `${noidx.length} article${noidx.length === 1 ? "" : "s"} tell Google not to list them.`, "Remove noindex from published articles.");

  details.authors = Object.entries(authors)
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => ({ name, count, generic: /admin|administrator|^impilo$|no author|^editor$/i.test(name) }));
  const generic = details.authors.filter((a) => a.generic).reduce((s, a) => s + a.count, 0);
  if (n) {
    add(
      generic ? WARN : PASS,
      "Bylines",
      generic ? `${generic} of ${n} articles have no real person's name as author.` : "Every article has a real author name.",
      generic ? "Set the author to the real writer (with a short bio) in each user's profile." : ""
    );
  }

  // 6. Navigation: every link on the home page opens
  progress("Testing the links on the home page");
  const toTest = [...homeLinks].filter((p) => !p.startsWith("/editorial") && !p.startsWith("/admin") && !p.startsWith("/reader")).slice(0, 60);
  await inBatches(toTest, 6, async (p) => {
    const r = await get(SITE + p);
    if (r.skipped) return;
    if (r.status >= 400 || r.status === 0) details.brokenLinks.push({ path: p, status: r.status || r.error });
  });
  if (toTest.length) add(
    details.brokenLinks.length ? FAIL : PASS,
    "Broken links",
    details.brokenLinks.length ? `${details.brokenLinks.length} link${details.brokenLinks.length === 1 ? " on the home page doesn't" : "s on the home page don't"} open.` : `All ${toTest.length} links on the home page open.`,
    details.brokenLinks.length ? "Fix or remove them (listed below)." : ""
  );
  const privateLinks = [...homeLinks].filter((p) => p.startsWith("/editorial") || p.startsWith("/admin"));
  if (privateLinks.length) add(WARN, "Navigation", "The home page links to staff-only pages.", "Hide CMS links from public pages.");

  // 7. Topics Google is strict about
  const risky = [...new Set((textOf(home.body).match(/\b(lingerie|nude|nudity|sexy|bikini|casino|betting|gambl\w*|crypto|forex|weapons?)\b/gi) || []).map((w) => w.toLowerCase()))];
  if (risky.length) add(WARN, "Sensitive topics", `The home page mentions: ${risky.join(", ")}.`, "Allowed, but ads may be limited on those pages. Keep model content editorial.");

  return finish(items, details, Date.now() > deadline);
}

function finish(items, details, stoppedEarly) {
  if (stoppedEarly && items.length > 1) {
    items.push({ status: WARN, area: "Check stopped early", message: "Some pages took too long, so not everything was checked.", fix: "Run the check again in a few minutes." });
  }
  const rank = { [FAIL]: 0, [WARN]: 1, [PASS]: 2 };
  items.sort((a, b) => rank[a.status] - rank[b.status]);
  const summary = {
    fail: items.filter((i) => i.status === FAIL).length,
    warn: items.filter((i) => i.status === WARN).length,
    pass: items.filter((i) => i.status === PASS).length,
  };
  summary.score = Math.round((100 * (summary.pass + summary.warn * 0.5)) / Math.max(1, items.length));
  summary.ready = summary.fail === 0 && summary.warn <= 2 && details.articleCount >= 25;
  return { site: SITE, checkedAt: new Date().toISOString(), summary, items, details };
}

// ---------- history ----------

function readHistory() {
  try {
    return JSON.parse(fs.readFileSync(HISTORY_FILE, "utf8"));
  } catch {
    return { last: null, runs: [] };
  }
}

function saveHistory(result) {
  const h = readHistory();
  h.last = result;
  h.runs = [{ at: result.checkedAt, ...result.summary, articles: result.details.articleCount }, ...(h.runs || [])].slice(0, 30);
  try {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(h));
  } catch (e) {
    console.warn("Ads check history not saved:", e.message);
  }
  return h;
}

// ---------- routes ----------
// The check can take a minute or two, longer than a web request should wait,
// so "run" starts it in the background and the CMS asks every few seconds.

let job = null; // { startedAt, step, promise, error }

async function getLastCheck(req, res) {
  const h = readHistory();
  res.json({
    last: h.last,
    runs: h.runs || [],
    running: Boolean(job),
    step: job?.step || null,
    startedAt: job?.startedAt || null,
    error: lastError,
  });
}

let lastError = null;

function runAdsCheck(req, res) {
  if (!job) {
    lastError = null;
    job = { startedAt: new Date().toISOString(), step: "Starting" };
    job.promise = runCheck((step) => {
      if (job) job.step = step;
    })
      .then((result) => saveHistory(result))
      .catch((e) => {
        console.error("Ads check failed:", e);
        lastError = "The check couldn't finish. Please try again in a minute.";
      })
      .finally(() => {
        job = null;
      });
  }
  res.status(202).json({ running: true, startedAt: job.startedAt, step: job.step });
}

module.exports = { getLastCheck, runAdsCheck, runCheck };

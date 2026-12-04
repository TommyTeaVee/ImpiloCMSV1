// One place that decides the public address of a stored media file.
//
// History: files were first served through Amazon CloudFront (d1zrm2iszdbieq.cloudfront.net), then
// moved to Cloudflare R2 with the SAME keys (articles/..., assets/...). Some records were also saved
// as a bare path ("/articles/models/x.jpg") when MEDIA_BASE_URL was empty. Every address is turned
// into: <R2 public URL>/<key>.
//
// Settings (.env), first one set wins:
//   R2_PUBLIC_URL    e.g. https://pub-3b74daf955444cf484ba5da4777ce1ec.r2.dev  (or a custom domain like https://media.impilomag.co.za)
//   MEDIA_BASE_URL   older name, same meaning
// CLOUDFRONT_URL is no longer used to build addresses.

const DEFAULT_PUBLIC = "https://pub-3b74daf955444cf484ba5da4777ce1ec.r2.dev";

function publicBase() {
  for (const candidate of [process.env.R2_PUBLIC_URL, process.env.MEDIA_BASE_URL]) {
    const v = String(candidate || "").trim().replace(/\/+$/, "");
    // an old .env may still point MEDIA_BASE_URL at CloudFront: never build addresses from that
    if (/^https?:\/\//.test(v) && !/cloudfront\.net/i.test(v)) return v;
  }
  return DEFAULT_PUBLIC;
}

// Hosts whose files now live in R2 under the same key.
function isStorageHost(host) {
  const h = String(host || "").toLowerCase();
  if (!h) return false;
  if (h.endsWith(".cloudfront.net")) return true;
  if (h.endsWith(".r2.dev")) return true;
  if (h.endsWith(".r2.cloudflarestorage.com")) return true;
  if (h.endsWith(".amazonaws.com") && h.includes("s3")) return true;
  try {
    if (h === new URL(publicBase()).host.toLowerCase()) return true;
  } catch { /* bad setting: ignore */ }
  const extra = (process.env.LEGACY_MEDIA_HOSTS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return extra.includes(h);
}

const BUCKET_PREFIXES = () =>
  [process.env.S3_BUCKETS, process.env.R2_BUCKET, process.env.S3_BUCKET].filter(Boolean).map((b) => `${b}/`);

/** The storage key of a media address, or null when it is not one of our files (YouTube, other sites). */
function keyFromUrl(value) {
  if (!value || typeof value !== "string") return null;
  const v = value.trim();
  if (!v || /^YOUR_/i.test(v)) return null;

  // bare key or path: "articles/x.jpg" or "/articles/x.jpg"
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(v) && !v.startsWith("//")) {
    const key = v.replace(/^\/+/, "").split(/[?#]/)[0];
    return /^(articles|assets|registrations|media|uploads)\//.test(key) ? key : null;
  }

  let url;
  try { url = new URL(v.startsWith("//") ? `https:${v}` : v); } catch { return null; }
  if (!isStorageHost(url.host)) return null;
  let key = url.pathname.replace(/^\/+/, "");
  try { key = decodeURIComponent(key); } catch { /* keep as is */ }
  // path-style endpoints put the bucket name first
  if (/r2\.cloudflarestorage\.com$|amazonaws\.com$/i.test(url.host)) {
    for (const p of BUCKET_PREFIXES()) if (key.startsWith(p)) key = key.slice(p.length);
  }
  return key || null;
}

/** Public address for a storage key. Each path segment is encoded so spaces/emoji work. */
function publicUrl(key) {
  if (!key) return null;
  const path = String(key).replace(/^\/+/, "").split("/").map((s) => encodeURIComponent(s)).join("/");
  return `${publicBase()}/${path}`;
}

/** Any stored address -> today's public address. Addresses that are not ours come back unchanged. */
function normalizeMediaUrl(value) {
  const key = keyFromUrl(value);
  return key ? publicUrl(key) : value;
}

/** Old provider names -> current ones. */
function normalizeProvider(provider, url) {
  const p = String(provider || "").toUpperCase();
  if (p === "YOUTUBE") return "YOUTUBE";
  if (p === "CLOUDFRONT" || p === "S3" || p === "R2" || keyFromUrl(url)) return "R2";
  return p || "R2";
}

/**
 * Rewrites every media address found anywhere inside a JSON value (block content, page content).
 * Returns { value, changed }.
 */
function normalizeJsonUrls(input) {
  let changed = false;
  const walk = (node) => {
    if (typeof node === "string") {
      if (!/cloudfront\.net|r2\.dev|amazonaws\.com|r2\.cloudflarestorage\.com|^\/?(articles|assets)\//i.test(node)) return node;
      // only rewrite strings that are entirely an address, never text that merely mentions one
      if (/\s/.test(node.trim())) return node;
      const next = normalizeMediaUrl(node);
      if (next !== node) changed = true;
      return next;
    }
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === "object") {
      const out = {};
      for (const [k, v] of Object.entries(node)) out[k] = walk(v);
      return out;
    }
    return node;
  };
  const value = walk(input);
  return { value, changed };
}

/** A MediaAsset as sent to the browser: always the current address and provider name. */
function presentMedia(media) {
  if (!media || typeof media !== "object") return media;
  return { ...media, url: normalizeMediaUrl(media.url), provider: normalizeProvider(media.provider, media.url) };
}

module.exports = { publicBase, keyFromUrl, publicUrl, normalizeMediaUrl, normalizeProvider, normalizeJsonUrls, presentMedia, isStorageHost };

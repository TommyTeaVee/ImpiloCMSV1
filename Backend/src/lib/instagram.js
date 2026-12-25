// Instagram for model pages, through Meta's Business Discovery API: Impilo's own Instagram professional
// account (@impilomag) looks up another Business or Creator account by its username. The model doesn't
// need to log in or connect anything.
//
// .env
//   IG_ACCESS_TOKEN   a long-lived Facebook User token with instagram_basic, instagram_manage_insights,
//                     pages_read_engagement (and pages_show_list) for the Page linked to @impilomag
//   IG_BUSINESS_ID    the Instagram professional account ID of @impilomag (17841…)
//   IG_GRAPH_VERSION  optional, default v23.0
//
// Instagram's image links expire after a while, so photos are copied into R2 (media/instagram/<handle>/…).
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");
const { publicUrl } = require("./mediaUrl");

const VERSION = process.env.IG_GRAPH_VERSION || "v23.0";
const MEDIA_LIMIT = 24;

let s3 = null;
const r2 = () => (s3 ||= new S3Client({
  region: process.env.R2_REGION || "auto",
  endpoint: process.env.R2_ENDPOINT,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
}));

function configured() {
  return Boolean(process.env.IG_ACCESS_TOKEN && process.env.IG_BUSINESS_ID);
}

// "@name", "name" or "https://instagram.com/name/" → "name"
function handleOf(value) {
  const v = String(value || "").trim();
  const m = v.match(/instagram\.com\/([A-Za-z0-9._]+)/i) || v.match(/^@?([A-Za-z0-9._]{1,30})$/);
  const h = m ? m[1] : "";
  return ["p", "reel", "reels", "tv", "stories", "explore"].includes(h.toLowerCase()) ? "" : h;
}

class InstagramError extends Error {
  constructor(message, status = 502) { super(message); this.status = status; }
}

async function discover(handle) {
  if (!configured()) throw new InstagramError("Instagram isn't connected yet: add IG_ACCESS_TOKEN and IG_BUSINESS_ID to the backend's .env.", 503);
  const fields = `business_discovery.username(${handle}){username,name,biography,website,profile_picture_url,followers_count,follows_count,media_count,`
    + `media.limit(${MEDIA_LIMIT}){id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count,children{media_type,media_url,thumbnail_url}}}`;
  const url = `https://graph.facebook.com/${VERSION}/${process.env.IG_BUSINESS_ID}?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(process.env.IG_ACCESS_TOKEN)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    const e = body.error || {};
    if (e.code === 190) throw new InstagramError("The Instagram token has expired or is invalid: make a new one (see the deploy notes).", 503);
    if (e.code === 110 || /Cannot find User|not.*business/i.test(e.message || "")) {
      throw new InstagramError(`@${handle} wasn't found, or isn't a Business or Creator account. Ask the model to switch to a professional account (free, in Instagram settings).`, 404);
    }
    if (e.code === 4 || e.code === 17 || e.code === 32 || e.code === 613) throw new InstagramError("Instagram's hourly limit was reached: try again in an hour.", 429);
    throw new InstagramError(`Instagram said: ${e.message || `HTTP ${res.status}`}`);
  }
  if (!body.business_discovery) throw new InstagramError(`@${handle} wasn't found.`, 404);
  return body.business_discovery;
}

async function copyToR2(src, key) {
  const res = await fetch(src, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) return null;
  const type = res.headers.get("content-type") || "image/jpeg";
  if (!/^image\//.test(type)) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 15 * 1024 * 1024) return null;
  await r2().send(new PutObjectCommand({
    Bucket: process.env.S3_BUCKETS || process.env.R2_BUCKET,
    Key: key, Body: buf, ContentType: type, CacheControl: "public, max-age=31536000, immutable",
  }));
  return publicUrl(key);
}

// Looks the account up and copies its photos into R2. `previous` is the last snapshot, so photos
// already copied aren't fetched again.
async function snapshot(handle, previous) {
  const d = await discover(handle);
  const known = new Map((previous?.media || []).map((m) => [m.id, m]));
  const media = [];
  for (const m of d.media?.data || []) {
    const first = m.media_type === "CAROUSEL_ALBUM" ? (m.children?.data || [])[0] : null;
    const imageSrc = m.media_type === "VIDEO" ? m.thumbnail_url : (first ? (first.media_type === "VIDEO" ? first.thumbnail_url : first.media_url) : m.media_url);
    let image = known.get(m.id)?.image || null;
    if (!image && imageSrc) {
      try { image = await copyToR2(imageSrc, `media/instagram/${d.username}/${m.id}.jpg`); } catch { image = null; }
    }
    media.push({
      id: m.id,
      type: m.media_type === "VIDEO" ? (/\/reel\//.test(m.permalink || "") ? "reel" : "video") : m.media_type === "CAROUSEL_ALBUM" ? "album" : "photo",
      image,
      permalink: m.permalink,
      caption: String(m.caption || "").slice(0, 600),
      timestamp: m.timestamp,
      likes: Number.isFinite(m.like_count) ? m.like_count : null,
      comments: Number.isFinite(m.comments_count) ? m.comments_count : null,
    });
  }
  let avatar = previous?.avatar || null;
  if (d.profile_picture_url) {
    try { avatar = (await copyToR2(d.profile_picture_url, `media/instagram/${d.username}/profile.jpg`)) || avatar; } catch { /* keep the old one */ }
  }
  const withLikes = media.filter((m) => m.likes !== null).slice(0, 12);
  const avgLikes = withLikes.length ? Math.round(withLikes.reduce((n, m) => n + m.likes, 0) / withLikes.length) : null;
  const avgComments = withLikes.length ? Math.round(withLikes.reduce((n, m) => n + (m.comments || 0), 0) / withLikes.length) : null;
  const engagement = d.followers_count && avgLikes !== null ? Math.round(((avgLikes + (avgComments || 0)) / d.followers_count) * 1000) / 10 : null;
  return {
    username: d.username, name: d.name || "", bio: d.biography || "", website: d.website || "", avatar,
    followers: d.followers_count ?? null, following: d.follows_count ?? null, posts: d.media_count ?? null,
    avgLikes, avgComments, engagement, media, syncedAt: new Date().toISOString(),
  };
}

// A model can have two accounts (e.g. modelling + styling/makeup). socials.instagram is the main one,
// socials.instagram2 the second, socials.instagram2Label what the second is for.
// The saved snapshot is the main account's, with the second under `second`.
async function syncProfile(profile, override = {}) {
  const socials = profile?.socials || {};
  const mainHandle = handleOf(override.handle || socials.instagram);
  const altHandle = handleOf(override.handle2 ?? socials.instagram2);
  if (!mainHandle && !altHandle) throw new InstagramError("Add the model's Instagram (in Social links) first.", 400);
  const prev = profile?.instagramData || null;
  const main = mainHandle ? await snapshot(mainHandle, prev) : null;
  let second = null;
  if (altHandle && altHandle.toLowerCase() !== (mainHandle || "").toLowerCase()) {
    try {
      second = { ...(await snapshot(altHandle, prev?.second)), label: String(override.label2 ?? socials.instagram2Label ?? "").slice(0, 40) };
    } catch (e) {
      if (!main) throw e;
      second = prev?.second ? { ...prev.second, error: e.message } : { username: altHandle, error: e.message, media: [] };
    }
  }
  const base = main || { ...second, label: undefined };
  return { ...base, label: String(override.label ?? socials.instagramLabel ?? "").slice(0, 40), second: main ? second : null };
}

module.exports = { configured, handleOf, snapshot, syncProfile, InstagramError };

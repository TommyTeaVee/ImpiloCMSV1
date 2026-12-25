// Model showcase items: photos, videos and audio (voice-overs, music, interviews), from an upload or a link.
// Item: { kind: "image"|"video"|"audio", url, poster, title, caption, category, credit, date, embed }
//   embed is worked out from the link: { provider, src } for YouTube, Vimeo, TikTok, Instagram, SoundCloud, Spotify.
const { normalizeMediaUrl } = require("./mediaUrl");

const ITEM_CATEGORIES = ["showreel", "runway", "bts", "studio", "editorial", "campaign", "event", "pageant", "interview", "voice-over", "music", "other"];
const KINDS = ["image", "video", "audio", "social"];
// Posts from these show as the real post (react-social-media-embed on the page)
const SOCIAL_PROVIDERS = ["instagram", "tiktok", "facebook", "x", "linkedin", "pinterest"];

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function embedOf(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  const host = u.hostname.replace(/^(www\.|m\.)/, "");
  const path = u.pathname;
  let m;
  if (host === "youtu.be" && (m = path.match(/^\/([\w-]{6,})/))) return { provider: "youtube", id: m[1], src: `https://www.youtube.com/embed/${m[1]}` };
  if (host.endsWith("youtube.com")) {
    const id = u.searchParams.get("v") || (path.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/) || [])[1];
    if (id) return { provider: "youtube", id, src: `https://www.youtube.com/embed/${id}` };
  }
  if (host.endsWith("vimeo.com") && (m = path.match(/(\d{5,})/))) return { provider: "vimeo", id: m[1], src: `https://player.vimeo.com/video/${m[1]}` };
  if (host.endsWith("tiktok.com") && (m = path.match(/\/video\/(\d+)/))) return { provider: "tiktok", id: m[1], src: `https://www.tiktok.com/embed/v2/${m[1]}`, tall: true };
  if (host.endsWith("instagram.com") && (m = path.match(/^\/(p|reel|tv)\/([\w-]+)/))) return { provider: "instagram", id: m[2], src: `https://www.instagram.com/${m[1]}/${m[2]}/embed`, tall: true };
  if ((host === "facebook.com" || host === "fb.watch") && path.length > 1) return { provider: "facebook", src: `https://www.facebook.com/plugins/${/\/(videos|reel|watch)/.test(path) || host === "fb.watch" ? "video" : "post"}.php?href=${encodeURIComponent(raw)}&show_text=true`, tall: true };
  if ((host === "x.com" || host === "twitter.com") && (m = path.match(/\/status\/(\d+)/))) return { provider: "x", id: m[1], src: `https://platform.twitter.com/embed/Tweet.html?id=${m[1]}&theme=dark`, tall: true };
  if (host.endsWith("linkedin.com") && (m = raw.match(/urn:li:(share|ugcPost|activity):(\d+)/) || path.match(/-(activity|share|ugcPost)-(\d+)/))) return { provider: "linkedin", src: `https://www.linkedin.com/embed/feed/update/urn:li:${m[1]}:${m[2]}`, tall: true };
  if (host.endsWith("pinterest.com") && (m = path.match(/\/pin\/(\d+)/))) return { provider: "pinterest", id: m[1], src: `https://assets.pinterest.com/ext/embed.html?id=${m[1]}`, tall: true };
  if (host.endsWith("soundcloud.com") && path.length > 1) return { provider: "soundcloud", src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(`https://soundcloud.com${path}`)}&color=%23d4af37&visual=false` };
  if (host === "open.spotify.com" && (m = path.match(/^\/(track|episode|show|album|playlist)\/(\w+)/))) return { provider: "spotify", src: `https://open.spotify.com/embed/${m[1]}/${m[2]}` };
  return null;
}

const guessKind = (url, embed) => {
  if (embed && SOCIAL_PROVIDERS.includes(embed.provider)) return "social";
  if (embed) return ["soundcloud", "spotify"].includes(embed.provider) ? "audio" : "video";
  if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(url)) return "video";
  if (/\.(mp3|m4a|wav|ogg|aac|flac)(\?|$)/i.test(url)) return "audio";
  return "image";
};

const posterFor = (embed) => (embed?.provider === "youtube" ? `https://img.youtube.com/vi/${embed.id}/hqdefault.jpg` : "");

// Cleans an item from the CMS. Returns null if it has no usable link.
function cleanItem(x) {
  let url = str(x?.url, 800).replace(/^http:\/\//i, "https://");
  if (!/^https:\/\//i.test(url)) return null;
  try { new URL(url); } catch { return null; }
  const embed = embedOf(url);
  const kind = KINDS.includes(x?.kind) ? x.kind : guessKind(url, embed);
  const poster = str(x?.poster, 800);
  return {
    kind,
    url,
    poster: /^https:\/\//.test(poster) ? poster : "",
    title: str(x?.title, 120),
    caption: str(x?.caption, 600),
    category: ITEM_CATEGORIES.includes(x?.category) ? x.category : "",
    credit: str(x?.credit, 120),
    date: str(x?.date, 30),
  };
}

// As the public page / CMS sees it (adds the embed player and a poster where one can be worked out)
function presentItem(x) {
  const url = x.kind === "image" || !embedOf(x.url) ? normalizeMediaUrl(x.url) : x.url;
  const embed = embedOf(x.url);
  return { ...x, url, embed, poster: x.poster ? normalizeMediaUrl(x.poster) : posterFor(embed) };
}

// A story block (IMAGE / VIDEO / AUDIO) as a showcase item
function itemFromBlock(b) {
  const type = String(b.type || "").toUpperCase();
  const media = b.media || {};
  const kind = type === "VIDEO" ? "video" : type === "AUDIO" ? "audio" : type === "IMAGE" ? "image" : null;
  if (!kind) return null;
  let url = media.url || b.content?.url || "";
  if (String(media.provider || "").toUpperCase() === "YOUTUBE" && (media.externalId || media.providerId)) {
    url = `https://www.youtube.com/watch?v=${media.externalId || media.providerId}`;
  }
  if (!url) return null;
  return presentItem({ kind, url, poster: "", title: "", caption: media.caption || b.content?.caption || "", category: "", credit: media.credit || "", date: "" });
}

module.exports = { ITEM_CATEGORIES, SOCIAL_PROVIDERS, embedOf, cleanItem, presentItem, itemFromBlock };

// Impilo Models (Backend: src/routes/modelRoutes.js)
import api from "./api";

export const getModels = () => api.get("/models").then((r) => r.data.models || []);
export const getModel = (slug) => api.get(`/models/${encodeURIComponent(slug)}`).then((r) => r.data.model);

export const firstName = (name) => String(name || "").replace(/^dr\.?\s+/i, "").split(/\s+/)[0] || name;

export function bookingLinks(model) {
  const b = model?.profile?.booking || {}; // null for featured models (represented by their own agency)
  const page = typeof window !== "undefined" ? window.location.href.split("#")[0] : `https://impilomag.co.za/models/${model.slug}`;
  const subject = `Booking enquiry: ${model.name}`;
  const body = `Hi Impilo,\n\nI'd like to book ${model.name}.\n\nDate(s):\nLocation:\nType of job:\nBudget:\n\n${page}`;
  return {
    email: b.email ? `mailto:${b.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` : null,
    whatsapp: b.whatsapp ? `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(`Hi Impilo, I'd like to book ${model.name}. ${page}`)}` : null,
    form: `/contact?topic=TALENT&about=${encodeURIComponent(model.name)}`,
    emailAddress: b.email,
  };
}

export const SOCIAL_LABELS = {
  instagram: "Instagram", tiktok: "TikTok", x: "X", facebook: "Facebook", youtube: "YouTube", linkedin: "LinkedIn", website: "Website",
};
// UIkit icon names (uikit-icons): the website uses the globe icon
export const SOCIAL_ICONS = { instagram: "instagram", tiktok: "tiktok", x: "x", facebook: "facebook", youtube: "youtube", linkedin: "linkedin", website: "world" };
// Portfolio colour themes (CMS → Models → Edit model → Cover)
export const THEME_LABELS = {
  royal: "Royal burgundy", noir: "Noir & gold", amethyst: "Amethyst purple", sapphire: "Sapphire blue", rose: "Red rose",
  blush: "Blush pink", sunshine: "Sunshine yellow", pearl: "Pearl & silver", graphite: "Graphite & silver",
  emerald: "Emerald & gold", teal: "Ocean teal", midnight: "Midnight & silver", mocha: "Mocha & gold", scarlet: "Scarlet & black",
  rosegold: "Rose gold noir", copper: "Copper sunset", champagne: "Champagne & rose gold", ivory: "Ivory & gold",
  lavender: "Lavender & silver", mint: "Mint & silver", coral: "Coral & gold",
  artdeco: "Art deco", marble: "White marble", ndebele: "Ndebele", shweshwe: "Shweshwe indigo",
};
export const THEME_SWATCH = {
  royal: ["#6d1022", "#d4af37"], noir: ["#0c0c0c", "#d4af37"], amethyst: ["#5a189a", "#d4af37"], sapphire: ["#174ea6", "#d4af37"],
  rose: ["#b0153d", "#d4af37"], blush: ["#f7c6d6", "#d4af37"], sunshine: ["#ffe27a", "#111111"], pearl: ["#f2f2f0", "#a3a6ab"], graphite: ["#2b2c2f", "#c9ccd2"],
  emerald: ["#0b6b4a", "#d4af37"], teal: ["#0c7480", "#d4af37"], midnight: ["#18234a", "#c9cfe6"], mocha: ["#5c3a24", "#d4af37"],
  scarlet: ["#b0101e", "#111111"], rosegold: ["#120d10", "#e8b4a0"], copper: ["#4a220c", "#e8a46e"], champagne: ["#f3e2d2", "#c98a78"],
  ivory: ["#f8f1de", "#d4af37"], lavender: ["#dccdf0", "#a3a6ab"], mint: ["#c7ecdd", "#a3a6ab"], coral: ["#ffb093", "#d4af37"],
  artdeco: ["repeating-radial-gradient(circle at 50% 100%, #0b0b0b 0 4px, #d4af37 4px 5px)", "#d4af37"],
  marble: ["linear-gradient(115deg, #f4f3ef 45%, #b9b4a8 47%, #f4f3ef 49%)", "#d4af37"],
  ndebele: ["linear-gradient(90deg, #c8102e 0 25%, #e8b417 25% 50%, #1d4fa0 50% 75%, #0f8a5f 75%)", "#111111"],
  shweshwe: ["radial-gradient(circle, #fff 1.2px, #1c2c70 1.8px) 0 0 / 8px 8px", "#e8ebf6"],
};

export const CATEGORY_LABELS = {
  runway: "Runway", editorial: "Editorial", commercial: "Commercial", fitness: "Fitness", pageant: "Pageant", beauty: "Beauty", "plus-size": "Plus-size", creative: "Creative",
};

// Showcase items (photos, videos, audio): what each one is
export const ITEM_LABELS = {
  showreel: "Showreel", runway: "Runway", bts: "Behind the scenes", studio: "Studio", editorial: "Editorial", campaign: "Campaign",
  event: "Event", pageant: "Pageant", interview: "Interview", "voice-over": "Voice-over", music: "Music", other: "Other",
};
export const KIND_LABELS = { image: "Photo", video: "Video", audio: "Audio", social: "Social post" };
export const SOCIAL_PROVIDERS = ["instagram", "tiktok", "facebook", "x", "linkedin", "pinterest"];
export const PROVIDER_LABELS = { instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", x: "X", linkedin: "LinkedIn", pinterest: "Pinterest", youtube: "YouTube", vimeo: "Vimeo", soundcloud: "SoundCloud", spotify: "Spotify" };

// ---- CMS preview: shows unsaved changes from CMS → Models → Edit model (same rules as the backend) ----

export function embedOf(raw) {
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

const SOCIAL_BASE = { instagram: "https://instagram.com/", tiktok: "https://www.tiktok.com/@", x: "https://x.com/", facebook: "https://facebook.com/", youtube: "https://youtube.com/@", linkedin: "https://linkedin.com/in/" };
function socialLink(key, value) {
  const v = String(value || "").trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v.replace(/^http:/i, "https:");
  return SOCIAL_BASE[key] ? SOCIAL_BASE[key] + v.replace(/^@/, "") : `https://${v}`;
}

// draft = the editor's state + { defaults: { email, whatsapp } }
export function applyDraft(model, draft) {
  if (!draft) return model;
  const socials = {};
  Object.entries(draft.socials || {}).forEach(([k, v]) => { const l = socialLink(k, v); if (l) socials[k] = l; });
  const phone = String(draft.bookingPhone || "").replace(/[^\d]/g, "").replace(/^0/, "27");
  const items = (draft.portfolio || []).filter((x) => x?.url).map((x) => {
    const embed = embedOf(x.url);
    return { ...x, embed, poster: x.poster || (embed?.provider === "youtube" ? `https://img.youtube.com/vi/${embed.id}/hqdefault.jpg` : ""), alt: x.title || model.name };
  });
  return {
    ...model,
    profile: {
      cover: draft.coverUrl || model.defaultCover || null,
      coverLines: (draft.coverLines || []).filter((l) => String(l).trim()),
      location: draft.location || "",
      categories: draft.categories || [],
      stats: (draft.stats || []).filter((r) => r?.[0] && r?.[1]),
      socials,
      representation: draft.representation === "inhouse" ? "inhouse" : "featured",
      booking: draft.representation === "inhouse" ? { email: draft.bookingEmail || draft.defaults?.email, whatsapp: phone || draft.defaults?.whatsapp } : null,
      agency: draft.representation === "inhouse" ? null : {
        name: draft.agencyName || "",
        url: draft.agencyUrl ? (/^https?:\/\//i.test(draft.agencyUrl) ? draft.agencyUrl : `https://${draft.agencyUrl}`) : "",
        email: draft.agencyEmail || "",
      },
      theme: draft.theme || "royal",
      featured: Boolean(draft.featured),
    },
    photos: items.length ? items : model.storyPhotos || model.photos,
  };
}

// Impilo Models (Backend: src/routes/modelRoutes.js)
import api from "./api";

export const getModels = () => api.get("/models").then((r) => r.data.models || []);
export const getModel = (slug) => api.get(`/models/${encodeURIComponent(slug)}`).then((r) => r.data.model);

export const firstName = (name) => String(name || "").replace(/^dr\.?\s+/i, "").split(/\s+/)[0] || name;

export function bookingLinks(model) {
  const b = model?.profile?.booking || {};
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
export const CATEGORY_LABELS = {
  runway: "Runway", editorial: "Editorial", commercial: "Commercial", fitness: "Fitness", pageant: "Pageant", beauty: "Beauty", "plus-size": "Plus-size", creative: "Creative",
};

// Showcase items (photos, videos, audio): what each one is
export const ITEM_LABELS = {
  showreel: "Showreel", runway: "Runway", bts: "Behind the scenes", studio: "Studio", editorial: "Editorial", campaign: "Campaign",
  event: "Event", pageant: "Pageant", interview: "Interview", "voice-over": "Voice-over", music: "Music", other: "Other",
};
export const KIND_LABELS = { image: "Photo", video: "Video", audio: "Audio" };

// Airtime prizes (Backend: src/routes/prizeRoutes.js)
import api from "./api";

const hasToken = () => {
  try {
    return ["adminToken", "editorialToken", "token", "readerToken"].some((k) => localStorage.getItem(k));
  } catch {
    return false;
  }
};

export const getCurrentPrizes = () => api.get("/prizes/current").then((r) => r.data);
export const getMyPrizes = () => (hasToken() ? api.get("/prizes/me").then((r) => r.data) : Promise.resolve({ wins: [], readingSeconds: null }));
export const claimPrize = (id, body) => api.post(`/prizes/claim/${id}`, body).then((r) => r.data);
export const readingBeat = (issueId, turned) => (hasToken() ? api.post("/prizes/reading/beat", { issueId, turned }) : Promise.resolve());

export const rands = (n) => `R${Number(n).toLocaleString("en-ZA")}`;
export const minutes = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.round(s / 60)} min`);

export function timeLeft(endsAt) {
  const ms = new Date(endsAt) - Date.now();
  if (ms <= 0) return "closed";
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  if (d >= 1) return `${d} day${d > 1 ? "s" : ""}${h ? ` ${h} h` : ""} left`;
  const m = Math.floor((ms % 3600000) / 60000);
  return h ? `${h} h ${m} min left` : `${m} min left`;
}

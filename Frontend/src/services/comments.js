// Readers' comments API (Backend: src/routes/commentRoutes.js).
import api from "./api";
import { ensureReader } from "./readerIdentity";

const hasToken = () => {
  try {
    return ["adminToken", "editorialToken", "token", "readerToken"].some((k) => localStorage.getItem(k));
  } catch {
    return false;
  }
};

// Every visitor gets an anonymous reader profile (with a tag). Make sure we have one before acting.
async function signedIn() {
  if (!hasToken()) await ensureReader();
  return hasToken();
}

export async function getCommenter() {
  if (!(await signedIn())) return null;
  try {
    const { data } = await api.get("/comments/me");
    return data.user;
  } catch {
    return null;
  }
}

export const getArticleComments = (articleId) => api.get(`/comments/article/${articleId}`).then((r) => r.data);

export async function postComment(articleId, content, parentId = null) {
  if (!(await signedIn())) throw new Error("We couldn't set up your reader profile. Refresh the page and try again.");
  return api.post(`/comments/article/${articleId}`, { content, parentId }).then((r) => r.data);
}

export async function likeComment(id) {
  await signedIn();
  return api.post(`/comments/${id}/like`).then((r) => r.data);
}

export async function reportComment(id, reason) {
  await signedIn();
  return api.post(`/comments/${id}/report`, { reason }).then((r) => r.data);
}

export const getCommentCounts = (ids) =>
  ids.length ? api.get("/comments/counts", { params: { ids: ids.join(",") } }).then((r) => r.data.counts || {}) : Promise.resolve({});

export const getDigest = (params = {}) => api.get("/comments/digest", { params }).then((r) => r.data.comments || []);

export const errorText = (err, fallback) => err?.response?.data?.message || err?.message || fallback;

export function timeAgo(value) {
  const s = Math.max(1, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} day${d > 1 ? "s" : ""} ago`;
  return new Date(value).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
}

import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../services/api";

// The CMS article list: search, filter by status, and every action on an article
// (edit, view on the site, submit / approve / publish, unpublish, duplicate, delete).
// Search and filter live in the address (?q=…&status=…), so refresh and Back keep them.

const STATUSES = [
  ["ALL", "All"],
  ["DRAFT", "Drafts"],
  ["IN_REVIEW", "In review"],
  ["APPROVED", "Approved"],
  ["PUBLISHED", "Published"],
];

const STATUS_CLASS = { PUBLISHED: "published", APPROVED: "approved", IN_REVIEW: "review", DRAFT: "draft" };

function statusOf(article) {
  return String(article?.status || "DRAFT").toUpperCase();
}

function formatDate(value) {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
}

export default function EditorialCMS({ onOpenInReview }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const query = params.get("q") || "";
  const statusFilter = STATUSES.some(([id]) => id === params.get("status")) ? params.get("status") : "ALL";

  const [articles, setArticles] = useState([]);
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(null); // "<articleId>-<action>"
  const [confirmDelete, setConfirmDelete] = useState(null); // article waiting for "Yes, delete"

  const isStaff = me && (me.role === "ADMIN" || me.role === "EDITOR");

  async function loadArticles() {
    try {
      setLoading(true);
      setError("");
      const { data } = await api.get("/articles/manage");
      setArticles(Array.isArray(data) ? data : Array.isArray(data?.articles) ? data.articles : []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load articles.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadArticles();
    api.get("/auth/me").then(({ data }) => setMe(data?.user || null)).catch(() => setMe(null));
  }, []);

  function setFilter(next) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (!v || v === "ALL") p.delete(k);
      else p.set(k, v);
    }
    setParams(p, { replace: true });
  }

  const counts = useMemo(() => {
    const c = { ALL: articles.length };
    for (const a of articles) c[statusOf(a)] = (c[statusOf(a)] || 0) + 1;
    return c;
  }, [articles]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      if (statusFilter !== "ALL" && statusOf(a) !== statusFilter) return false;
      if (!q) return true;
      const author = a.author?.displayName || a.author?.username || "";
      return [a.title, a.slug, a.excerpt, author].some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [articles, query, statusFilter]);

  async function run(article, action) {
    const key = `${article.id}-${action}`;
    const calls = {
      submit: () => api.post(`/articles/${article.id}/submit`),
      approve: () => api.post(`/articles/${article.id}/approve`),
      publish: () => api.post(`/articles/${article.id}/publish`),
      unpublish: () => api.post(`/articles/${article.id}/unpublish`),
      duplicate: () => api.post(`/articles/${article.id}/duplicate`),
      delete: () => api.delete(`/articles/manage/${article.id}`),
    };
    if (!calls[action]) return;
    try {
      setBusy(key);
      setError("");
      setMessage("");
      const { data } = await calls[action]();
      setMessage(data?.message || "Done.");
      setConfirmDelete(null);
      await loadArticles();
    } catch (err) {
      setError(err.response?.data?.message || `Unable to ${action} the article.`);
    } finally {
      setBusy(null);
    }
  }

  function workflowButton(article) {
    const status = statusOf(article);
    const step =
      status === "DRAFT" ? ["submit", "Submit for review"]
        : status === "IN_REVIEW" && isStaff ? ["approve", "Approve"]
          : status === "APPROVED" && isStaff ? ["publish", "Publish"]
            : null;
    if (!step) return null;
    const [action, label] = step;
    return (
      <button type="button" className="impilo-glass-btn is-primary" disabled={busy !== null} onClick={() => run(article, action)}>
        {busy === `${article.id}-${action}` ? "Working…" : label}
      </button>
    );
  }

  return (
    <main className="impilo-editorial-cms">
      <header className="impilo-editorial-cms-header">
        <div>
          <span>IMPILO EDITORIAL CMS</span>
          <h1>Articles</h1>
          <p>Create, edit and manage editorial content.</p>
        </div>
        <div className="impilo-editorial-cms-actions">
          <button type="button" className="impilo-editorial-back-button" onClick={() => navigate("/admin")}>
            ← Back
          </button>
          {onOpenInReview && (
            <button type="button" className="impilo-glass-btn" onClick={onOpenInReview}>
              In Review
            </button>
          )}
          <button type="button" className="impilo-glass-btn" onClick={() => navigate("/editorial/new")}>
            + New Article
          </button>
        </div>
      </header>

      {/* search + status filter */}
      <div className="impilo-cms-toolbar">
        <label className="impilo-cms-search">
          <span className="impilo-visually-hidden">Search articles</span>
          <input
            type="search"
            placeholder="Search title, slug or author…"
            value={query}
            onChange={(e) => setFilter({ q: e.target.value })}
          />
        </label>
        <div className="impilo-cms-filters" role="tablist" aria-label="Filter by status">
          {STATUSES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={statusFilter === id}
              className={statusFilter === id ? "is-active" : ""}
              onClick={() => setFilter({ status: id })}
            >
              {label} <small>{counts[id] || 0}</small>
            </button>
          ))}
        </div>
      </div>

      {message && <div className="impilo-editorial-message" role="status">✓ {message}</div>}
      {error && <div className="impilo-editorial-error" role="alert">{error}</div>}
      {loading && <div className="impilo-editorial-loading">Loading articles...</div>}

      {!loading && !error && articles.length === 0 && (
        <section className="impilo-editorial-empty">
          <div>✦</div>
          <h2>No articles yet</h2>
          <p>Start your first IMPILO editorial story.</p>
          <button type="button" className="impilo-glass-btn" onClick={() => navigate("/editorial/new")}>
            Create First Article
          </button>
        </section>
      )}

      {!loading && articles.length > 0 && visible.length === 0 && (
        <p className="impilo-cms-nothing">
          No articles match. <button type="button" onClick={() => setFilter({ q: "", status: "ALL" })}>Clear search and filter</button>
        </p>
      )}

      {!loading && visible.length > 0 && (
        <section className="impilo-article-list impilo-cms-list">
          <div className="impilo-article-list-header">
            <span>Article</span>
            <span>Status</span>
            <span>Words</span>
            <span>Actions</span>
          </div>

          {visible.map((article) => {
            const status = statusOf(article);
            const mine = me && article.authorId === me.id;
            const canDelete = isStaff || (mine && status === "DRAFT");
            const confirming = confirmDelete === article.id;
            return (
              <article key={article.id} className="impilo-article-row">
                <div className="impilo-article-info">
                  <h2>
                    <a
                      href={`/editorial/new?articleId=${article.id}`}
                      onClick={(e) => { e.preventDefault(); navigate(`/editorial/new?articleId=${article.id}`); }}
                    >
                      {article.title || "Untitled Article"}
                    </a>
                  </h2>
                  {article.slug && <p>/{article.slug}</p>}
                  <small>
                    {article.author && <>By {article.author.displayName || article.author.username} · </>}
                    Updated {formatDate(article.updatedAt || article.createdAt)}
                    {status === "PUBLISHED" && article.publishedAt && <> · Published {formatDate(article.publishedAt)}</>}
                  </small>
                </div>

                <div>
                  <span className={`impilo-article-status ${STATUS_CLASS[status] || "draft"}`}>
                    {status.replace(/_/g, " ")}
                  </span>
                </div>

                <div>
                  <strong>{article.wordCount ?? 0}</strong>
                  <span> words</span>
                </div>

                <div className="impilo-article-actions impilo-cms-actions">
                  {confirming ? (
                    <div className="impilo-cms-confirm" role="alert">
                      <span>Delete "{article.title || "this article"}" for good?</span>
                      <button type="button" className="impilo-glass-btn is-danger" disabled={busy !== null} onClick={() => run(article, "delete")}>
                        {busy === `${article.id}-delete` ? "Deleting…" : "Yes, delete"}
                      </button>
                      <button type="button" className="impilo-glass-btn" onClick={() => setConfirmDelete(null)}>Cancel</button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="impilo-glass-btn"
                        disabled={busy !== null}
                        onClick={() => navigate(`/editorial/new?articleId=${article.id}`)}
                      >
                        Edit
                      </button>
                      {workflowButton(article)}
                      {status === "PUBLISHED" && article.slug && (
                        <a className="impilo-glass-btn" href={`/articles/${article.slug}`} target="_blank" rel="noopener noreferrer">
                          View ↗
                        </a>
                      )}
                      {isStaff && (status === "PUBLISHED" || status === "APPROVED") && (
                        <button type="button" className="impilo-glass-btn" disabled={busy !== null} onClick={() => run(article, "unpublish")}>
                          {busy === `${article.id}-unpublish` ? "Working…" : "Unpublish"}
                        </button>
                      )}
                      {(isStaff || mine) && (
                        <button type="button" className="impilo-glass-btn" disabled={busy !== null} onClick={() => run(article, "duplicate")}>
                          {busy === `${article.id}-duplicate` ? "Copying…" : "Duplicate"}
                        </button>
                      )}
                      {canDelete && (
                        <button type="button" className="impilo-glass-btn is-danger" disabled={busy !== null} onClick={() => setConfirmDelete(article.id)}>
                          Delete
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}

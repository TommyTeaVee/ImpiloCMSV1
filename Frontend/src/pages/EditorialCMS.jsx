import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../services/api";

// The CMS article list: search, filter by status and category, sort, and every action on an article
// (edit, view on the site, submit / approve / publish, unpublish, duplicate, delete, restore).
// Delete moves an article to the Trash; deleting it from the Trash removes it for good.
// Search, filters and sort live in the address (?q=…&status=…&cat=…&sort=…), so refresh and Back keep them.

const STATUSES = [
  ["ALL", "All"],
  ["DRAFT", "Drafts"],
  ["IN_REVIEW", "In review"],
  ["APPROVED", "Approved"],
  ["PUBLISHED", "Published"],
  ["ARCHIVED", "Trash"],
];

const SORTS = [
  ["updated", "Last edited"],
  ["newest", "Newest first"],
  ["oldest", "Oldest first"],
  ["published", "Publish date"],
  ["title", "Title A–Z"],
  ["category", "Category"],
  ["status", "Status"],
  ["words", "Most words"],
];

const STATUS_ORDER = { DRAFT: 0, IN_REVIEW: 1, APPROVED: 2, PUBLISHED: 3, ARCHIVED: 4 };

function time(value) {
  const n = value ? new Date(value).getTime() : NaN;
  return Number.isNaN(n) ? 0 : n;
}

function categoriesOf(article) {
  return (article?.categories || []).map((c) => c.category || c).filter((c) => c && c.name);
}

function firstCategory(article) {
  return categoriesOf(article)[0]?.name || "";
}

const SORTERS = {
  updated: (a, b) => time(b.updatedAt || b.createdAt) - time(a.updatedAt || a.createdAt),
  newest: (a, b) => time(b.createdAt) - time(a.createdAt),
  oldest: (a, b) => time(a.createdAt) - time(b.createdAt),
  // published first (latest on top), then everything never published by last edit
  published: (a, b) => (time(b.publishedAt) - time(a.publishedAt)) || SORTERS.updated(a, b),
  title: (a, b) => String(a.title || "").localeCompare(String(b.title || ""), "en", { sensitivity: "base" }),
  // articles without a category go last
  category: (a, b) => {
    const x = firstCategory(a), y = firstCategory(b);
    if (!x !== !y) return x ? -1 : 1;
    return x.localeCompare(y, "en", { sensitivity: "base" }) || SORTERS.updated(a, b);
  },
  status: (a, b) => (STATUS_ORDER[statusOf(a)] ?? 9) - (STATUS_ORDER[statusOf(b)] ?? 9) || SORTERS.updated(a, b),
  words: (a, b) => (b.wordCount || 0) - (a.wordCount || 0),
};

const STATUS_CLASS = { PUBLISHED: "published", APPROVED: "approved", IN_REVIEW: "review", DRAFT: "draft", ARCHIVED: "draft" };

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
  const sortBy = SORTS.some(([id]) => id === params.get("sort")) ? params.get("sort") : "updated";
  const categoryFilter = params.get("cat") || "ALL";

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
      if (!v || v === "ALL" || (k === "sort" && v === "updated")) p.delete(k);
      else p.set(k, v);
    }
    setParams(p, { replace: true });
  }

  // "All" means everything that is not in the Trash
  const counts = useMemo(() => {
    const c = { ALL: 0 };
    for (const a of articles) {
      const s = statusOf(a);
      c[s] = (c[s] || 0) + 1;
      if (s !== "ARCHIVED") c.ALL += 1;
    }
    return c;
  }, [articles]);

  const categories = useMemo(() => {
    const seen = new Map();
    for (const a of articles) for (const c of categoriesOf(a)) seen.set(c.slug || c.name, c.name);
    return [...seen.entries()].sort((x, y) => x[1].localeCompare(y[1]));
  }, [articles]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = articles.filter((a) => {
      const s = statusOf(a);
      if (statusFilter === "ALL" ? s === "ARCHIVED" : s !== statusFilter) return false;
      if (categoryFilter === "NONE" && categoriesOf(a).length) return false;
      if (categoryFilter !== "ALL" && categoryFilter !== "NONE" && !categoriesOf(a).some((c) => (c.slug || c.name) === categoryFilter)) return false;
      if (!q) return true;
      const author = a.author?.displayName || a.author?.username || "";
      const cats = categoriesOf(a).map((c) => c.name).join(" ");
      return [a.title, a.slug, a.excerpt, author, cats].some((v) => String(v || "").toLowerCase().includes(q));
    });
    return list.sort(SORTERS[sortBy] || SORTERS.updated);
  }, [articles, query, statusFilter, categoryFilter, sortBy]);

  const inTrash = statusFilter === "ARCHIVED";

  async function run(article, action) {
    const key = `${article.id}-${action}`;
    const calls = {
      submit: () => api.post(`/articles/${article.id}/submit`),
      approve: () => api.post(`/articles/${article.id}/approve`),
      publish: () => api.post(`/articles/${article.id}/publish`),
      unpublish: () => api.post(`/articles/${article.id}/unpublish`),
      duplicate: () => api.post(`/articles/${article.id}/duplicate`),
      delete: () => api.delete(`/articles/manage/${article.id}`),
      restore: () => api.post(`/articles/${article.id}/restore`),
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
            placeholder="Search title, slug, author or category…"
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
        <div className="impilo-cms-sorting">
          <label>
            <span>Category</span>
            <select value={categoryFilter} onChange={(e) => setFilter({ cat: e.target.value })}>
              <option value="ALL">All categories</option>
              {categories.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              <option value="NONE">No category</option>
            </select>
          </label>
          <label>
            <span>Sort by</span>
            <select value={sortBy} onChange={(e) => setFilter({ sort: e.target.value })}>
              {SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </div>
      </div>

      {inTrash && (
        <p className="impilo-cms-trash-note">
          Articles in the Trash are off the site. Restore one to send it back to Drafts, or delete it for good.
        </p>
      )}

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
        inTrash && !query && categoryFilter === "ALL" ? (
          <p className="impilo-cms-nothing">The Trash is empty.</p>
        ) : (
          <p className="impilo-cms-nothing">
            No articles match. <button type="button" onClick={() => setFilter({ q: "", status: "ALL", cat: "ALL" })}>Clear search and filters</button>
          </p>
        )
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
            const trashed = status === "ARCHIVED";
            const canDelete = isStaff || (mine && (status === "DRAFT" || trashed));
            const cats = categoriesOf(article);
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
                    {" · "}Created {formatDate(article.createdAt)}
                  </small>
                  {cats.length > 0 && (
                    <div className="impilo-cms-cats">
                      {cats.map((c) => (
                        <button key={c.slug || c.name} type="button" onClick={() => setFilter({ cat: c.slug || c.name })} title={`Show only ${c.name}`}>
                          {c.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <span className={`impilo-article-status ${STATUS_CLASS[status] || "draft"}`}>
                    {trashed ? "IN TRASH" : status.replace(/_/g, " ")}
                  </span>
                </div>

                <div>
                  <strong>{article.wordCount ?? 0}</strong>
                  <span> words</span>
                </div>

                <div className="impilo-article-actions impilo-cms-actions">
                  {confirming ? (
                    <div className="impilo-cms-confirm" role="alert">
                      <span>{trashed ? <>Delete "{article.title || "this article"}" for good? This can't be undone.</> : <>Move "{article.title || "this article"}" to the Trash?</>}</span>
                      <button type="button" className="impilo-glass-btn is-danger" disabled={busy !== null} onClick={() => run(article, "delete")}>
                        {busy === `${article.id}-delete` ? "Working…" : trashed ? "Yes, delete for good" : "Move to Trash"}
                      </button>
                      <button type="button" className="impilo-glass-btn" onClick={() => setConfirmDelete(null)}>Cancel</button>
                    </div>
                  ) : trashed ? (
                    <>
                      {(isStaff || mine) && (
                        <button type="button" className="impilo-glass-btn is-primary" disabled={busy !== null} onClick={() => run(article, "restore")}>
                          {busy === `${article.id}-restore` ? "Restoring…" : "Restore"}
                        </button>
                      )}
                      {canDelete && (
                        <button type="button" className="impilo-glass-btn is-danger" disabled={busy !== null} onClick={() => setConfirmDelete(article.id)}>
                          Delete for good
                        </button>
                      )}
                    </>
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

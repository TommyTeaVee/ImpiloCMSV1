import React, { useEffect, useState } from "react";
import api from "../../services/api";

// CMS → Comments. Every reader comment waits here (Waiting) until an editor approves it.
// ★ Feature puts an approved comment on the Readers' Digest page (and approves it if needed).

const VIEWS = [
  ["PENDING", "Waiting"],
  ["REPORTED", "Reported"],
  ["VISIBLE", "Live"],
  ["FEATURED", "★ Digest"],
  ["HIDDEN", "Hidden"],
  ["REMOVED", "Removed"],
];
const when = (v) => new Date(v).toLocaleString("en-ZA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function CommentsAdmin() {
  const [view, setView] = useState("PENDING");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => { setSearch(query.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let alive = true;
    setError("");
    api
      .get("/comments/admin", { params: { view, q: search || undefined, page } })
      .then((r) => alive && setData(r.data))
      .catch((err) =>
        alive &&
        setError(
          err.response?.status === 404
            ? "Comments aren't on the server yet: deploy the backend (git pull, prisma migrate deploy, pm2 restart)."
            : err.response?.data?.message || "Unable to load comments."
        )
      );
    return () => { alive = false; };
  }, [view, search, page, reload]);

  async function act(c, body, label) {
    setBusy(`${c.id}-${label}`);
    try {
      await api.patch(`/comments/admin/${c.id}`, body);
      setReload((n) => n + 1);
    } catch (err) {
      setError(err.response?.data?.message || "That didn't work. Try again.");
    } finally {
      setBusy(null);
    }
  }
  async function dismiss(c) {
    setBusy(`${c.id}-dismiss`);
    try { await api.post(`/comments/admin/${c.id}/dismiss-reports`); setReload((n) => n + 1); }
    finally { setBusy(null); }
  }
  async function destroy(c) {
    if (!window.confirm("Delete this comment for good? Its replies are deleted too.")) return;
    setBusy(`${c.id}-delete`);
    try { await api.delete(`/comments/admin/${c.id}`); setReload((n) => n + 1); }
    finally { setBusy(null); }
  }

  const summary = data?.summary || {};
  const list = data?.comments || [];
  const isBusy = (c, label) => busy === `${c.id}-${label}`;

  return (
    <div className="ica">
      <div className="ica-bar">
        <div className="ica-tabs" role="tablist">
          {VIEWS.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={view === id} className={view === id ? "is-on" : ""}
              onClick={() => { setView(id); setPage(1); }}>
              {label}
              {id === "PENDING" && summary.pending > 0 && <em>{summary.pending}</em>}
              {id === "REPORTED" && summary.reported > 0 && <em className="is-red">{summary.reported}</em>}
            </button>
          ))}
        </div>
        <input type="search" placeholder="Search words or @tag" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {view === "PENDING" && (
        <p className="ica-help">
          Readers can't see these yet. <strong>Approve</strong> to publish, <strong>★ Feature</strong> to publish and put it
          in the Readers' Digest, or <strong>Hide</strong> to keep it off the site.
        </p>
      )}
      {error && <p className="ica-error">{error}</p>}
      {!data && !error && <p className="ica-empty">Loading…</p>}
      {data && list.length === 0 && <p className="ica-empty">Nothing here. {view === "PENDING" ? "All caught up." : ""}</p>}

      <ul className="ica-list">
        {list.map((c) => (
          <li key={c.id} className={`ica-item is-${c.status.toLowerCase()}`}>
            <div className="ica-meta">
              <strong>@{c.user?.tag}</strong>
              {c.user?.staff && <span className="ica-chip">staff</span>}
              <span>on <a href={`/articles/${c.article?.slug}`} target="_blank" rel="noreferrer">{c.article?.title}</a></span>
              <time>{when(c.createdAt)}</time>
              {c.featured && <span className="ica-chip is-gold">★ Digest</span>}
              {c.status !== "PENDING" && <span className="ica-chip">{c.status.toLowerCase()}</span>}
              {c.likesCount > 0 && <span>♥ {c.likesCount}</span>}
            </div>
            {c.replyTo && <p className="ica-replyto">Reply to @{c.replyTo.tag}: “{c.replyTo.content}”</p>}
            <p className="ica-text">{c.content}</p>
            {c.reports?.length > 0 && (
              <p className="ica-reports">
                ⚑ Reported {c.reports.length}×{c.reports.filter((r) => r.reason).map((r, i) => <span key={i}> · “{r.reason}”</span>)}
              </p>
            )}
            <div className="ica-actions">
              {c.status !== "VISIBLE" && (
                <button type="button" className="is-go" disabled={!!busy} onClick={() => act(c, { status: "VISIBLE" }, "approve")}>
                  {isBusy(c, "approve") ? "…" : "Approve"}
                </button>
              )}
              <button type="button" className="is-gold" disabled={!!busy} onClick={() => act(c, { featured: !c.featured }, "feature")}>
                {isBusy(c, "feature") ? "…" : c.featured ? "Remove from Digest" : "★ Feature"}
              </button>
              {c.status !== "HIDDEN" && (
                <button type="button" disabled={!!busy} onClick={() => act(c, { status: "HIDDEN" }, "hide")}>
                  {isBusy(c, "hide") ? "…" : "Hide"}
                </button>
              )}
              {c.reports?.length > 0 && c.status === "VISIBLE" && (
                <button type="button" disabled={!!busy} onClick={() => dismiss(c)}>Keep (dismiss reports)</button>
              )}
              <button type="button" className="is-danger" disabled={!!busy} onClick={() => destroy(c)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>

      {data?.pages > 1 && (
        <div className="ica-pager">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Newer</button>
          <span>Page {page} of {data.pages}</span>
          <button type="button" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>Older →</button>
        </div>
      )}
    </div>
  );
}

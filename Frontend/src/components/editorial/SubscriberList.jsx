import React, { useEffect, useState } from "react";
import api from "../../services/api";

// CMS → Users → Subscribers: newsletter sign-ups from the magazine and company sites.
// Export gives a CSV of everyone still subscribed, for a newsletter tool.

const SOURCE_LABELS = {
  magazine: "Magazine",
  "company-site": "Company site",
  games: "Game page",
  article: "Article",
  import: "Moved from registrations",
  other: "Other",
};
const day = (v) => (v ? new Date(v).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" }) : "—");
const num = (n) => (typeof n === "number" ? n.toLocaleString("en-ZA") : "—");

export default function SubscriberList() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("SUBSCRIBED");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmId, setConfirmId] = useState(null);
  const [reload, setReload] = useState(0);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    api
      .get("/subscribers", { params: { q: search || undefined, status: status || undefined, page, limit: 50 } })
      .then((r) => alive && setData(r.data))
      .catch((err) =>
        alive &&
        setError(
          err.response?.status === 404
            ? "Subscribers aren't on the server yet: deploy the backend (git pull, prisma migrate deploy, pm2 restart)."
            : err.response?.data?.message || "Unable to load subscribers."
        )
      )
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [search, status, page, reload]);

  async function exportCsv() {
    setExporting(true);
    try {
      const res = await api.get("/subscribers/export", { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `impilo-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setNotice("Unable to export. Try again.");
    } finally {
      setExporting(false);
    }
  }

  async function remove(id) {
    try {
      await api.delete(`/subscribers/${id}`);
      setNotice("Subscriber removed.");
      setConfirmId(null);
      setReload((n) => n + 1);
    } catch (err) {
      setNotice(err.response?.data?.message || "Unable to remove.");
    }
  }

  const rows = data?.subscribers || [];

  return (
    <div className="impilo-readers">
      <div className="impilo-readers-stats">
        <div>
          <strong>{num(data?.active)}</strong>
          <span>subscribed</span>
        </div>
        <div>
          <strong>{num(data?.newThisMonth)}</strong>
          <span>new in the last 30 days</span>
        </div>
      </div>

      <p className="impilo-readers-note">
        People who signed up for the newsletter on the magazine or company site. Every email we send them must include
        the unsubscribe link (the welcome email does). <strong>Remove</strong> deletes a person completely, for example
        when they ask under POPIA.
      </p>

      <div className="impilo-cms-toolbar">
        <label className="impilo-cms-search">
          <span className="impilo-visually-hidden">Search subscribers</span>
          <input type="search" placeholder="Search by email or name…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="impilo-cms-filters" aria-label="Show">
          {[
            ["SUBSCRIBED", "Subscribed"],
            ["UNSUBSCRIBED", "Unsubscribed"],
            ["", "All"],
          ].map(([id, label]) => (
            <button key={label} type="button" className={status === id ? "is-active" : ""} onClick={() => { setStatus(id); setPage(1); }}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="impilo-lb-refresh" onClick={exportCsv} disabled={exporting}>
          {exporting ? "Preparing…" : "⬇ Export CSV"}
        </button>
      </div>

      {error && <p className="impilo-lb-error">{error}</p>}
      {notice && (
        <p className="impilo-lb-notice">
          {notice} <button type="button" onClick={() => setNotice("")}>Dismiss</button>
        </p>
      )}

      {loading && !data ? (
        <p className="impilo-lb-empty">Loading subscribers…</p>
      ) : rows.length === 0 ? (
        <p className="impilo-lb-empty">{search ? `No subscriber matches "${search}".` : "No subscribers here yet."}</p>
      ) : (
        <div className="impilo-lb-table-wrap">
          <table className={`impilo-lb-table impilo-readers-table ${loading ? "is-loading" : ""}`}>
            <thead>
              <tr>
                <th>Email</th>
                <th>Name</th>
                <th>Signed up on</th>
                <th>Date</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.email}</strong></td>
                  <td>{s.fullName || "—"}</td>
                  <td>{SOURCE_LABELS[s.source] || s.source || "—"}</td>
                  <td>{day(s.createdAt)}</td>
                  <td>{s.status === "SUBSCRIBED" ? "Subscribed" : `Unsubscribed ${day(s.unsubscribedAt)}`}</td>
                  <td className="actions">
                    {confirmId === s.id ? (
                      <>
                        <button type="button" onClick={() => remove(s.id)}>Yes, remove</button>{" "}
                        <button type="button" className="impilo-subs-cancel" onClick={() => setConfirmId(null)}>Cancel</button>
                      </>
                    ) : (
                      <button type="button" onClick={() => setConfirmId(s.id)}>Remove</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.pages > 1 && (
        <nav className="impilo-readers-pages" aria-label="Pages">
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>← Previous</button>
          <span>Page {data.page} of {data.pages}</span>
          <button type="button" disabled={page >= data.pages || loading} onClick={() => setPage((p) => p + 1)}>Next →</button>
        </nav>
      )}
    </div>
  );
}

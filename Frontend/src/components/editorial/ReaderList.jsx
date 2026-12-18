import React, { useEffect, useState } from "react";
import api from "../../services/api";

// CMS → Users → Readers: the anonymous reader profiles the magazine creates for visitors
// (no email or password), a page at a time, with what each has done on the site.

const when = (v) => {
  if (!v) return "—";
  const d = new Date(v);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
};
const num = (n) => (typeof n === "number" ? n.toLocaleString("en-ZA") : "—");

export default function ReaderList() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // search after typing stops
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
      .get("/users", { params: { type: "readers", q: search || undefined, sort, page, limit: 50 } })
      .then((r) => alive && setData(r.data))
      .catch((err) => alive && setError(err.response?.data?.message || "Unable to load readers."))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [search, sort, page]);

  const readers = data?.readers || [];

  return (
    <div className="impilo-readers">
      <div className="impilo-readers-stats">
        <div>
          <strong>{num(data?.total)}</strong>
          <span>{search ? "matching readers" : "reader profiles"}</span>
        </div>
        <div>
          <strong>{num(data?.newThisWeek)}</strong>
          <span>new in the last 7 days</span>
        </div>
      </div>

      <p className="impilo-readers-note">
        Readers get a profile automatically the first time they visit, with a name like{" "}
        <em>avidreader123456</em> that they can change once a day. There is no email or password, so readers cannot
        sign in to the CMS. Search engines and test visits create profiles too.
      </p>

      <div className="impilo-cms-toolbar">
        <label className="impilo-cms-search">
          <span className="impilo-visually-hidden">Search readers</span>
          <input type="search" placeholder="Search by reader name…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="impilo-cms-filters" aria-label="Sort">
          <button type="button" className={sort === "newest" ? "is-active" : ""} onClick={() => { setSort("newest"); setPage(1); }}>
            Newest first
          </button>
          <button type="button" className={sort === "oldest" ? "is-active" : ""} onClick={() => { setSort("oldest"); setPage(1); }}>
            Oldest first
          </button>
        </div>
      </div>

      {error && <p className="impilo-lb-error">{error}</p>}

      {loading && !data ? (
        <p className="impilo-lb-empty">Loading readers…</p>
      ) : readers.length === 0 ? (
        <p className="impilo-lb-empty">{search ? `No reader called "${search}".` : "No reader profiles yet."}</p>
      ) : (
        <div className="impilo-lb-table-wrap">
          <table className={`impilo-lb-table impilo-readers-table ${loading ? "is-loading" : ""}`}>
            <thead>
              <tr>
                <th>Reader</th>
                <th>Joined</th>
                <th>Last active</th>
                <th className="num">Games</th>
                <th className="num">Best score</th>
                <th className="num">Quizzes</th>
                <th className="num">Points</th>
              </tr>
            </thead>
            <tbody>
              {readers.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.username}</strong>
                    <small>
                      {r.id.slice(0, 8)}
                      {r.renamed ? " · chose own name" : ""}
                    </small>
                  </td>
                  <td>{when(r.joined)}</td>
                  <td>{when(r.lastActive)}</td>
                  <td className="num">{num(r.gamesPlayed)}</td>
                  <td className="num">{r.bestScore === null ? "—" : num(r.bestScore)}</td>
                  <td className="num">{num(r.quizzes)}</td>
                  <td className="num">{num(r.points)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.pages > 1 && (
        <nav className="impilo-readers-pages" aria-label="Pages">
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
            ← Previous
          </button>
          <span>
            Page {data.page} of {data.pages}
          </span>
          <button type="button" disabled={page >= data.pages || loading} onClick={() => setPage((p) => p + 1)}>
            Next →
          </button>
        </nav>
      )}
    </div>
  );
}

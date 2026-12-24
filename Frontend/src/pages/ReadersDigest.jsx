import React, { useEffect, useState } from "react";
import DigestQuotes from "../components/comments/DigestQuotes.jsx";
import { getDigest, errorText } from "../services/comments";
import { useInitialData } from "../initialData";

// /readers-digest
//   1. Editors' picks: comments starred in CMS → Comments (★ Feature)
//   2. Latest from readers: the newest approved comments (every comment is approved by an editor first)
const PAGE = 24;

function useList(params, initial) {
  const [items, setItems] = useState(initial || null);
  const [more, setMore] = useState(initial ? initial.length === PAGE : false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // always check for fresh comments in the browser (the server copy can be a minute old)
    getDigest({ limit: PAGE, ...params })
      .then((list) => { setItems(list); setMore(list.length === PAGE); })
      .catch((err) => { if (!initial) setError(errorText(err, "Comments couldn't load.")); setItems((x) => x || []); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadMore(cursorField) {
    const last = items?.[items.length - 1];
    if (!last?.[cursorField]) return setMore(false);
    setBusy(true);
    try {
      const list = await getDigest({ limit: PAGE, before: last[cursorField], ...params });
      setItems((c) => [...c, ...list]);
      setMore(list.length === PAGE);
    } catch {
      setMore(false);
    } finally {
      setBusy(false);
    }
  }
  return { items, more, busy, error, loadMore };
}

export default function ReadersDigest() {
  const initial = useInitialData("digest"); // { picks, latest } from the server render
  const picks = useList({}, initial?.picks);
  const latest = useList({ latest: "1" }, initial?.latest);

  useEffect(() => {
    if (typeof document !== "undefined") document.title = "Readers' Digest | IMPILO Magazine";
  }, []);

  const loading = picks.items === null && latest.items === null;
  const empty = !loading && !picks.items?.length && !latest.items?.length;

  return (
    <main className="ic-digest-page">
      <header className="ic-digest-hero">
        <span className="ic-kicker">IMPILO MAGAZINE</span>
        <h1>Readers' Digest</h1>
        <p>Your voices on our stories. Every comment here was approved by our editors.</p>
      </header>

      {(picks.error || latest.error) && empty && <p className="ic-error">{picks.error || latest.error}</p>}
      {loading && <p className="ic-empty">Loading…</p>}
      {empty && !picks.error && (
        <p className="ic-empty">No comments yet. Read a story and leave a comment: approved comments appear here.</p>
      )}

      {picks.items?.length > 0 && (
        <section className="ic-digest-section">
          <h2 className="ic-digest-section-title">Editors' picks</h2>
          <DigestQuotes comments={picks.items} />
          {picks.more && (
            <div className="ic-digest-more">
              <button type="button" className="ic-btn" onClick={() => picks.loadMore("featuredAt")} disabled={picks.busy}>
                {picks.busy ? "Loading…" : "More picks"}
              </button>
            </div>
          )}
        </section>
      )}

      {latest.items?.length > 0 && (
        <section className="ic-digest-section">
          <h2 className="ic-digest-section-title">Latest from readers</h2>
          <DigestQuotes comments={latest.items} compact />
          {latest.more && (
            <div className="ic-digest-more">
              <button type="button" className="ic-btn" onClick={() => latest.loadMore("createdAt")} disabled={latest.busy}>
                {latest.busy ? "Loading…" : "More comments"}
              </button>
            </div>
          )}
        </section>
      )}

      <section className="ic-digest-cta">
        <h2>Want your words in the Digest?</h2>
        <p>Read any story and join the conversation at the end. Our editors pick the best comments for this page and for the next issue of the magazine.</p>
        <a className="ic-btn" href="/">Read the latest stories</a>
      </section>
    </main>
  );
}

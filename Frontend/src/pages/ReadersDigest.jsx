import React, { useEffect, useState } from "react";
import DigestQuotes from "../components/comments/DigestQuotes.jsx";
import { getDigest, errorText } from "../services/comments";
import { useInitialData } from "../initialData";

// /readers-digest — the best of what readers said, picked by the editors (CMS → Comments → ★).
export default function ReadersDigest() {
  const initial = useInitialData("digest"); // filled by the server render
  const [comments, setComments] = useState(initial || null);
  const [error, setError] = useState("");
  const [more, setMore] = useState(initial ? initial.length === 24 : true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof document !== "undefined") document.title = "Readers' Digest | IMPILO Magazine";
    if (initial) return;
    getDigest({ limit: 24 })
      .then((list) => { setComments(list); setMore(list.length === 24); })
      .catch((err) => setError(errorText(err, "The Readers' Digest couldn't load.")));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadMore() {
    const last = comments[comments.length - 1];
    if (!last?.featuredAt) return setMore(false);
    setBusy(true);
    try {
      const list = await getDigest({ limit: 24, before: last.featuredAt });
      setComments((c) => [...c, ...list]);
      setMore(list.length === 24);
    } catch {
      setMore(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="ic-digest-page">
      <header className="ic-digest-hero">
        <span className="ic-kicker">IMPILO MAGAZINE</span>
        <h1>Readers' Digest</h1>
        <p>Your voices on our stories. Every comment here was written by an Impilo reader and picked by our editors.</p>
      </header>

      {error && <p className="ic-error">{error}</p>}
      {!comments && !error && <p className="ic-empty">Loading…</p>}
      {comments && comments.length === 0 && (
        <p className="ic-empty">
          The first picks are on their way. Read a story and leave a comment: the best ones end up here.
        </p>
      )}
      <DigestQuotes comments={comments} />
      {comments?.length > 0 && more && (
        <div className="ic-digest-more">
          <button type="button" className="ic-btn" onClick={loadMore} disabled={busy}>{busy ? "Loading…" : "More from readers"}</button>
        </div>
      )}

      <section className="ic-digest-cta">
        <h2>Want your words in the Digest?</h2>
        <p>Read any story and join the conversation at the end. Our editors pick the best comments for this page and for the next issue of the magazine.</p>
        <a className="ic-btn" href="/">Read the latest stories</a>
      </section>
    </main>
  );
}

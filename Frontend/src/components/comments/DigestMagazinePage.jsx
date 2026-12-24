import React, { useEffect, useState } from "react";
import DigestQuotes from "./DigestQuotes.jsx";
import { getDigest } from "../../services/comments";

// A "Readers' Digest" page inside an issue (magazine page type READERS_DIGEST).
// Shows the editors' latest picks, or exactly the comments listed in the page content:
//   { "limit": 4 }                      newest 4 featured comments (default 4)
//   { "commentIds": ["…", "…"] }        these comments, in this order
export default function DigestMagazinePage({ page }) {
  const content = page?.content && typeof page.content === "object" ? page.content : {};
  const ids = Array.isArray(content.commentIds) ? content.commentIds.filter(Boolean) : [];
  const limit = Math.min(Math.max(Number(content.limit) || 4, 1), 8);
  const [comments, setComments] = useState(null);

  useEffect(() => {
    let alive = true;
    getDigest(ids.length ? { ids: ids.join(",") } : { limit })
      .then((list) => {
        if (!alive) return;
        const order = ids.length ? ids.map((id) => list.find((c) => c.id === id)).filter(Boolean) : list;
        setComments(order);
      })
      .catch(() => alive && setComments([]));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page?.id]);

  return (
    <section className="impilo-page ic-digest-magpage">
      <header>
        <span className="ic-kicker">YOUR VOICES</span>
        <h2>{page?.title || "Readers' Digest"}</h2>
        <p>What you said about our stories, picked by the editors.</p>
      </header>
      {comments === null && <p className="ic-empty">Loading…</p>}
      {comments?.length === 0 && (
        <p className="ic-empty">Read any story online and leave a comment: the best ones appear on this page.</p>
      )}
      <DigestQuotes comments={comments} compact lead linkArticles={false} />
      <footer>Join the conversation at impilomag.co.za/readers-digest</footer>
    </section>
  );
}

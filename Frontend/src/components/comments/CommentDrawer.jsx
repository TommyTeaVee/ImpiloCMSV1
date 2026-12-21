import React, { useEffect } from "react";
import CommentThread from "./CommentThread.jsx";

// Flipbook: the article's conversation in a panel that slides in from the side,
// so comments never sit on the magazine pages themselves.
export default function CommentDrawer({ open, article, onClose, onCount }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <div className={`ic-drawer-wrap${open ? " is-open" : ""}`} aria-hidden={!open}>
      <button type="button" className="ic-drawer-scrim" onClick={onClose} aria-label="Close comments" tabIndex={open ? 0 : -1} />
      <aside className="ic-drawer" role="dialog" aria-modal="true" aria-label="Comments">
        <header className="ic-drawer-head">
          <div>
            <span className="ic-kicker">READERS' DIGEST</span>
            <h2>{article?.title || "Comments"}</h2>
          </div>
          <button type="button" className="ic-drawer-close" onClick={onClose} aria-label="Close comments">×</button>
        </header>
        <div className="ic-drawer-body">
          {open && article?.id && <CommentThread articleId={article.id} compact onCount={onCount} />}
          <p className="ic-drawer-note">
            Comments are read by an editor before they appear. See the best ones in the{" "}
            <a href="/readers-digest" target="_blank" rel="noreferrer">Readers' Digest</a>.
          </p>
        </div>
      </aside>
    </div>
  );
}

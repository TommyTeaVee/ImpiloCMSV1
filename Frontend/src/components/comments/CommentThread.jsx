import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  getArticleComments, getCommenter, postComment, likeComment, reportComment, errorText, timeAgo,
} from "../../services/comments";

// The conversation under an article (web) and in the flipbook's comments panel.
// Readers comment with their tag; every comment waits for an editor before others see it.

const MAX = 1500;

function Avatar({ user }) {
  const letter = (user?.tag || "?").replace(/^@/, "").slice(0, 1).toUpperCase();
  return user?.avatarUrl
    ? <img className="ic-avatar" src={user.avatarUrl} alt="" />
    : <span className="ic-avatar" aria-hidden="true">{letter}</span>;
}

function Composer({ me, placeholder, onSubmit, onCancel, autoFocus = false, compact = false }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const left = MAX - text.length;

  async function submit(e) {
    e.preventDefault();
    if (text.trim().length < 2 || busy) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit(text.trim());
      setText("");
    } catch (err) {
      setError(errorText(err, "Couldn't post your comment. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={`ic-composer${compact ? " is-compact" : ""}`} onSubmit={submit}>
      <div className="ic-composer-row">
        <Avatar user={me} />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, MAX))}
          placeholder={placeholder}
          rows={compact ? 2 : 3}
          autoFocus={autoFocus}
          aria-label={placeholder}
        />
      </div>
      <div className="ic-composer-foot">
        <span className="ic-as">
          {me ? <>Commenting as <strong>@{me.tag}</strong>{!me.staff && <> · <a href="/reader">change</a></>}</> : "Setting up your reader tag…"}
        </span>
        <span className={`ic-left${left < 100 ? " is-low" : ""}`}>{left < 300 ? left : ""}</span>
        {onCancel && <button type="button" className="ic-btn-text" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="ic-btn" disabled={busy || text.trim().length < 2 || !me}>
          {busy ? "Posting…" : "Post"}
        </button>
      </div>
      {error && <p className="ic-error" role="alert">{error}</p>}
    </form>
  );
}

function Comment({ comment, me, onLike, onReply, onReport, isReply = false }) {
  const [menu, setMenu] = useState(false);
  const pending = comment.status === "PENDING";
  return (
    <article className={`ic-comment${pending ? " is-pending" : ""}${isReply ? " is-reply" : ""}`}>
      <Avatar user={comment.user} />
      <div className="ic-comment-main">
        <header>
          <strong>@{comment.user?.tag}</strong>
          {comment.user?.staff && <span className="ic-badge">IMPILO</span>}
          {comment.featured && <span className="ic-badge is-gold" title="Featured in Readers' Digest">★ Digest</span>}
          <time dateTime={comment.createdAt}>{timeAgo(comment.createdAt)}</time>
        </header>
        <p className="ic-text">{comment.content}</p>
        {pending ? (
          <p className="ic-pending">Waiting for an editor to approve it. Only you can see it for now.</p>
        ) : (
          <footer>
            <button type="button" className={`ic-like${comment.liked ? " is-on" : ""}`} onClick={() => onLike(comment)} aria-pressed={comment.liked}>
              <span aria-hidden="true">{comment.liked ? "♥" : "♡"}</span> {comment.likesCount > 0 ? comment.likesCount : "Like"}
            </button>
            {!isReply && <button type="button" className="ic-btn-text" onClick={() => onReply(comment)}>Reply</button>}
            {me && comment.user?.id !== me.id && (
              <span className="ic-more">
                <button type="button" className="ic-btn-text" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>···</button>
                {menu && (
                  <button type="button" className="ic-report" onClick={() => { setMenu(false); onReport(comment); }}>
                    Report this comment
                  </button>
                )}
              </span>
            )}
          </footer>
        )}
      </div>
    </article>
  );
}

export default function CommentThread({ articleId, compact = false, onCount }) {
  const [me, setMe] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const countRef = useRef(onCount);
  countRef.current = onCount;

  const load = useCallback(() => {
    if (!articleId) return;
    getArticleComments(articleId)
      .then((d) => { setData(d); countRef.current?.(d.count); })
      .catch((err) => setError(errorText(err, "Comments couldn't load.")));
  }, [articleId]);

  useEffect(() => {
    let alive = true;
    getCommenter().then((u) => alive && setMe(u));
    return () => { alive = false; };
  }, []);
  useEffect(() => { setData(null); setError(""); setNotice(""); setReplyTo(null); load(); }, [load]);

  async function add(text, parentId = null) {
    const res = await postComment(articleId, text, parentId);
    setNotice(res.message || "Thanks! An editor will review your comment shortly.");
    setReplyTo(null);
    load();
  }

  async function like(c) {
    // update straight away, then settle with the server's number
    const flip = (list) => list.map((x) => (x.id === c.id
      ? { ...x, liked: !x.liked, likesCount: x.likesCount + (x.liked ? -1 : 1) }
      : { ...x, replies: x.replies ? flip(x.replies) : x.replies }));
    setData((d) => ({ ...d, comments: flip(d.comments) }));
    try {
      const r = await likeComment(c.id);
      const settle = (list) => list.map((x) => (x.id === c.id ? { ...x, liked: r.liked, likesCount: r.likesCount ?? x.likesCount } : { ...x, replies: x.replies ? settle(x.replies) : x.replies }));
      setData((d) => ({ ...d, comments: settle(d.comments) }));
    } catch {
      load();
    }
  }

  async function report(c) {
    const reason = window.prompt("What's wrong with this comment? (optional)") ;
    if (reason === null) return;
    try {
      const r = await reportComment(c.id, reason);
      setNotice(r.message || "Thanks. An editor will look at it.");
    } catch (err) {
      setNotice(errorText(err, "Couldn't send the report."));
    }
  }

  const comments = data?.comments || [];
  return (
    <section className={`ic-thread${compact ? " is-compact" : ""}`} aria-label="Comments">
      {!compact && (
        <header className="ic-thread-head">
          <span className="ic-kicker">READERS' DIGEST</span>
          <h2>Join the conversation {data?.count > 0 && <em>{data.count}</em>}</h2>
          <p>Comments are read by an editor before they appear. The best ones make it into the <a href="/readers-digest">Readers' Digest</a>.</p>
        </header>
      )}

      <Composer me={me} placeholder="What did you think of this story?" onSubmit={(t) => add(t)} compact={compact} />
      {notice && <p className="ic-notice" role="status">{notice}</p>}
      {error && <p className="ic-error">{error}</p>}
      {!data && !error && <p className="ic-empty">Loading comments…</p>}
      {data && comments.length === 0 && <p className="ic-empty">No comments yet. Be the first to share your thoughts.</p>}

      <div className="ic-list">
        {comments.map((c) => (
          <div key={c.id} className="ic-item">
            <Comment comment={c} me={me} onLike={like} onReply={setReplyTo} onReport={report} />
            {(c.replies?.length > 0 || replyTo?.id === c.id) && (
              <div className="ic-replies">
                {c.replies.map((r) => (
                  <Comment key={r.id} comment={r} me={me} onLike={like} onReply={() => {}} onReport={report} isReply />
                ))}
                {replyTo?.id === c.id && (
                  <Composer
                    me={me}
                    compact
                    autoFocus
                    placeholder={`Reply to @${c.user?.tag}`}
                    onSubmit={(t) => add(t, c.id)}
                    onCancel={() => setReplyTo(null)}
                  />
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

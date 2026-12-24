import React from "react";
import { timeAgo } from "../../services/comments";

// Featured reader comments laid out like a magazine letters page.
// Used by the Readers' Digest page and by Readers' Digest pages inside an issue.
export default function DigestQuotes({ comments, compact = false, linkArticles = true, lead = !compact }) {
  if (!comments?.length) return null;
  return (
    <div className={`ic-digest-grid${compact ? " is-compact" : ""}`}>
      {comments.map((c, i) => (
        <figure key={c.id} className={`ic-letter${i === 0 && lead ? " is-lead" : ""}`}>
          <span className="ic-letter-mark" aria-hidden="true">“</span>
          <blockquote>{c.content}</blockquote>
          <figcaption>
            <strong>@{c.user?.tag}{c.user?.staff && <span className="ic-letter-staff"> · IMPILO</span>}</strong>
            {c.article && (
              <span>
                on{" "}
                {linkArticles && c.article.slug
                  ? <a href={`/articles/${c.article.slug}`}>{c.article.title}</a>
                  : <em>{c.article.title}</em>}
              </span>
            )}
            {!compact && c.featuredAt && <time dateTime={c.featuredAt}>{timeAgo(c.featuredAt)}</time>}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

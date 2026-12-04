import React from "react";
import { useParams } from "react-router-dom";

export default function ContentsPageRenderer({ page, issuePages = [], onJumpToPage }) {
  const params = useParams();
  // The issue being read: from the address (/read/<slug>/...), or the issue on the home page.
  const issueSlug = params.slug || "impilo-101";

  const customContent = page?.content || {};
  const heading = customContent.heading || "Table of Contents";
  const intro = customContent.intro || "Inside this issue...";

  // One line per story. Long articles are split into several book pages (articlePart 1, 2, 3 ...);
  // only the first part is listed, otherwise a 5-part article appeared 5 times.
  const indexablePages = issuePages.filter(
    (p) =>
      p.type !== "COVER" &&
      p.type !== "CONTENTS" &&
      !(Number(p.articlePart) > 1) &&
      (p.title || p.article?.title)
  );

  const clean = (t = "") => String(t).replace(/^\s*#{1,6}\s+/, "").trim();

  return (
    <div className="impilo-contents-page">
      <header className="impilo-contents-header">
        <h2>{heading}</h2>
        {intro && <p className="impilo-contents-intro">{intro}</p>}
      </header>

      <ul className="impilo-contents-list">
        {indexablePages.map((item) => {
          const title = clean(item.article?.title || item.title) || "Untitled Page";
          const subtitle = item.article?.subtitle || "";
          const pageNumber = item.position; // 1-indexed

          return (
            <li key={item.id} className="impilo-contents-item">
              {/* A real link (each story has an address: open in new tab, share, crawl),
                  but a normal click just flips the book, as before. */}
              <a
                href={`/read/${issueSlug}/page/${pageNumber}`}
                className="impilo-contents-link"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // new tab / window
                  e.preventDefault();
                  if (onJumpToPage && typeof pageNumber === "number") {
                    onJumpToPage(pageNumber - 1);
                  }
                }}
              >
                <span className="impilo-contents-item-title">{title}</span>
                <span className="impilo-contents-dots" />
                <span className="impilo-contents-page-num">{pageNumber}</span>
              </a>
              {subtitle && <small className="impilo-contents-subtitle">{subtitle}</small>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

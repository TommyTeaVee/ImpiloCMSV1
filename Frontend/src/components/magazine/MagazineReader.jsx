import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import MagazineBook from "./MagazineBook";
import paginateArticle from "./paginateArticle";
import api from "../../services/api";
import { isImageLedTemplate } from "../../lib/editorialDesign";
import CommentDrawer from "../comments/CommentDrawer.jsx";
import { getCommentCounts } from "../../services/comments";
import { readingBeat } from "../../services/prizes";
import WinNotice from "../prizes/WinNotice.jsx";

export default function MagazineReader({ slug = "impilo-101" }) {
  const params = useParams();
  const navigate = useNavigate();
  const location = useLocation();
const isPreview = location.pathname.startsWith("/preview/");
  const activeSlug = params.slug || slug;
  const urlPageNumber = params.pageNumber
    ? parseInt(params.pageNumber, 10)
    : null;

  const bookRef = useRef(null);
  const initTimerRef = useRef(null);

  const [magazine, setMagazine] = useState(null);
  const [loadedSlug, setLoadedSlug] = useState(null);
  const [currentPage, setCurrentPage] = useState(0);
  // "landscape" when the book shows two pages side by side (desktop), "portrait" for one page
  const [bookMode, setBookMode] = useState("portrait");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isInitialized, setIsInitialized] = useState(false);

  // ==================================================
  // LOAD MAGAZINE
  // Reset reader state whenever the requested slug changes.
  // ==================================================
  useEffect(() => {
    let mounted = true;

    // Clear the previous issue immediately so it cannot be rendered
    // or initialized while the next issue is being requested.
    setLoading(true);
    setError(null);
    setMagazine(null);
    setLoadedSlug(null);
    setCurrentPage(0);
    setIsInitialized(false);

    if (initTimerRef.current) {
      clearTimeout(initTimerRef.current);
      initTimerRef.current = null;
    }

    async function loadMagazine() {
      try {
        const response = await api.get(
  isPreview
    ? `/magazine-admin/issues/${activeSlug}/preview`
    : `/magazines/public/${activeSlug}`
);
        if (!mounted) return;

        setMagazine(response.data.magazine || null);
        setLoadedSlug(activeSlug);
      } catch (err) {
        console.error("Failed to load magazine:", err);
        if (!mounted) return;

        setError(
          err.response?.data?.message || "Unable to load magazine"
        );
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadMagazine();

    return () => {
      mounted = false;
      if (initTimerRef.current) {
        clearTimeout(initTimerRef.current);
        initTimerRef.current = null;
      }
    };
  }, [activeSlug]);

  // ==================================================
  // DATABASE PAGES
  // Keep the page collection stable for the current issue.
  // ==================================================
  const databasePages = useMemo(() => {
    // Do not allow pages from the previously loaded slug to leak into
    // the next issue while its request is in progress.
    if (
      !magazine ||
      loadedSlug !== activeSlug ||
      !Array.isArray(magazine.pages)
    ) {
      return [];
    }

    return [...magazine.pages].sort(
      (a, b) => (a.position ?? 0) - (b.position ?? 0)
    );
  }, [magazine, loadedSlug, activeSlug]);

  // ==================================================
  // BUILD DISPLAY PAGES
  // Articles are intentionally split into shorter reading sections.
  // This is memoized so changing currentPage does NOT rebuild PageFlip.
  // ==================================================
  const displayPages = useMemo(() => {
    const result = [];

    databasePages.forEach((page) => {
      // ==========================================
      // ARTICLE
      // ==========================================
      if (
        page.type === "ARTICLE" &&
        page.article &&
        Array.isArray(page.article.blocks)
      ) {
        // Preserve each block's editorialLayout metadata. Use slightly fuller
        // reading sections to avoid creating short pages with large blank areas.
        const templateId = page.article.blocks.find(
          (block) => block?.content?.editorialLayout?.template
        )?.content?.editorialLayout?.template;
        const isImageLed = isImageLedTemplate(templateId);
        const parts = paginateArticle(page.article.blocks, {
          targetWords: isImageLed ? 240 : 430,
          maxWords: isImageLed ? 360 : 600,
        });

        let headingsBefore = 0;
        parts.forEach((blocks, index) => {
          const articleHeadingOffset = headingsBefore;
          headingsBefore += blocks.filter((b) => ["HEADING", "SUBHEADING"].includes(String(b?.type || "").toUpperCase())
            && !["title", "deck", "eyebrow"].includes(b?.content?.editorialLayout?.role)).length;
          result.push({
            ...page,
            // Each article part gets its own stable PageFlip ID.
            id: `${page.id}-part-${index + 1}`,
            article: {
              ...page.article,
              blocks,
            },
            articlePart: index + 1,
            articleHeadingOffset,
            articlePartsTotal: parts.length,
            position: result.length + 1,
          });
        });
      } else {
        // ========================================
        // NORMAL PAGE
        // ========================================
        result.push({
          ...page,
          position: result.length + 1,
        });
      }
    });

    return result;
  }, [databasePages]);

  const totalPages = displayPages.length;
  // In a two-page spread the book reports the left page; the right one is on screen too.
  const lastVisiblePage =
    bookMode === "landscape" && currentPage > 0
      ? Math.min(currentPage + 1, Math.max(totalPages - 1, 0))
      : currentPage;
  const atEnd = lastVisiblePage >= totalPages - 1;

  // ---------------- reading time (airtime prizes: top readers)
  // Every 30 s, counts only if the tab is visible and the reader did something (turned a page,
  // scrolled, tapped, pressed a key) in the last 90 s. The server adds at most 30 s per beat.
  const lastActiveRef = useRef(Date.now());
  const turnedRef = useRef(false);
  useEffect(() => { lastActiveRef.current = Date.now(); turnedRef.current = true; }, [currentPage]);
  useEffect(() => {
    if (isPreview || !magazine?.id) return undefined;
    const mark = () => { lastActiveRef.current = Date.now(); };
    const events = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"];
    events.forEach((e) => window.addEventListener(e, mark, { passive: true, capture: true }));
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastActiveRef.current > 90_000) return;
      const turned = turnedRef.current;
      turnedRef.current = false;
      readingBeat(magazine.id, turned).catch(() => {});
    }, 30_000);
    return () => {
      clearInterval(timer);
      events.forEach((e) => window.removeEventListener(e, mark, { capture: true }));
    };
  }, [isPreview, magazine?.id]);

  // ---------------- comments: the article on screen, and how many approved comments it has
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentCounts, setCommentCounts] = useState({});
  const articleIds = useMemo(
    () => [...new Set(displayPages.map((p) => p.type === "ARTICLE" && p.article?.id).filter(Boolean))],
    [displayPages]
  );
  useEffect(() => {
    if (isPreview || articleIds.length === 0) return;
    let alive = true;
    getCommentCounts(articleIds).then((c) => alive && setCommentCounts(c)).catch(() => {});
    return () => { alive = false; };
  }, [articleIds, isPreview]);
  const articleOnScreen = useMemo(() => {
    for (let i = lastVisiblePage; i >= currentPage; i--) {
      const p = displayPages[i];
      if (p?.type === "ARTICLE" && p.article?.id) return { id: p.article.id, title: p.article.title };
    }
    return null;
  }, [displayPages, currentPage, lastVisiblePage]);
  useEffect(() => { if (!articleOnScreen) setCommentsOpen(false); }, [articleOnScreen]);

  // ==================================================
  // INITIALIZE PAGE FROM URL UPON LOAD / ISSUE CHANGE
  // ==================================================
  useEffect(() => {
    if (
      loading ||
      loadedSlug !== activeSlug ||
      displayPages.length === 0 ||
      isInitialized
    ) {
      return undefined;
    }

    let targetIndex = 0;
    if (Number.isInteger(urlPageNumber) && urlPageNumber > 0) {
      targetIndex = Math.max(
        0,
        Math.min(urlPageNumber - 1, totalPages - 1)
      );
    }

    setCurrentPage(targetIndex);
    setIsInitialized(true);

    // Wait for MagazineBook/PageFlip to mount with the new issue's pages.
    initTimerRef.current = setTimeout(() => {
      if (bookRef.current && targetIndex >= 0 && targetIndex < totalPages) {
        bookRef.current.flipTo(targetIndex);
      }
      initTimerRef.current = null;
    }, 150);

    return () => {
      if (initTimerRef.current) {
        clearTimeout(initTimerRef.current);
        initTimerRef.current = null;
      }
    };
  }, [
    activeSlug,
    displayPages.length,
    isInitialized,
    loadedSlug,
    loading,
    totalPages,
    urlPageNumber,
  ]);

  // ==================================================
  // PAGE CHANGE
  // ==================================================
  const handlePageChange = (page) => {
    setCurrentPage(page);

    if (isInitialized && totalPages > 0) {
      navigate(`/read/${activeSlug}/page/${page + 1}`, {
        replace: true,
      });
    }
  };

  // ==================================================
  // NAVIGATION
  // ==================================================
  const previousPage = () => {
    console.log("READER: PREVIOUS PAGE");
    bookRef.current?.prev();
  };

  const nextPage = () => {
    if (atEnd) return; // the keyboard and swipe paths use this too
    bookRef.current?.next();
  };

  // ==================================================
  // LOADING
  // ==================================================
  if (loading || loadedSlug !== activeSlug) {
    return (
      <div className="impilo-reader-loading">
        <p>Loading IMPILO...</p>
      </div>
    );
  }

  // ==================================================
  // ERROR
  // ==================================================
  if (error) {
    return (
      <div className="impilo-reader-error">
        <h2>Unable to load magazine</h2>
        <p>{error}</p>
      </div>
    );
  }

  // ==================================================
  // MAGAZINE NOT FOUND
  // ==================================================
  if (!magazine) {
    return (
      <div className="impilo-reader-error">
        <p>Magazine not found.</p>
      </div>
    );
  }

  // ==================================================
  // MAGAZINE PAGES NOT FOUND
  // ==================================================
  if (!displayPages.length) {
    return (
      <div className="impilo-reader-error">
        <p>This magazine does not have any pages yet.</p>
      </div>
    );
  }

  // ==================================================
  // PROGRESS
  // ==================================================
  const progress =
    totalPages > 0 ? ((lastVisiblePage + 1) / totalPages) * 100 : 0;

  // ==================================================
  // RENDER
  // ==================================================
  return (
    <main className="impilo-reader">
      {/* ==========================================
          READER CHROME
      ========================================== */}
      <div className="impilo-reader-progress">
        <div
          className="impilo-reader-progress-fill"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="impilo-reader-counter">
        📖 {lastVisiblePage > currentPage
          ? `Pages ${currentPage + 1}–${lastVisiblePage + 1}`
          : `Page ${currentPage + 1}`} of {totalPages}
      </div>

      {/* ==========================================
          MAGAZINE
      ========================================== */}
      <div className="impilo-reader-book">
        <MagazineBook
          key={activeSlug}
          ref={bookRef}
          pages={displayPages}
          allPages={displayPages}
          initialPage={currentPage}
          onPageChange={handlePageChange}
          onOrientationChange={setBookMode}
          onJumpToPage={(targetIndex) => {
            bookRef.current?.flipTo(targetIndex);
          }}
        />
      </div>

      {/* ==========================================
          COMMENTS (opens a side panel; never on the pages)
      ========================================== */}
      {!isPreview && articleOnScreen && (
        <button
          type="button"
          className="ic-fab"
          onClick={() => setCommentsOpen(true)}
          aria-label={`Comments on ${articleOnScreen.title}`}
        >
          <span aria-hidden="true">💬</span>
          <strong>{commentCounts[articleOnScreen.id] > 0 ? commentCounts[articleOnScreen.id] : "Comment"}</strong>
        </button>
      )}
      {!isPreview && <WinNotice />}
      {!isPreview && (
        <CommentDrawer
          open={commentsOpen}
          article={articleOnScreen}
          onClose={() => setCommentsOpen(false)}
          onCount={(n) => articleOnScreen && setCommentCounts((c) => ({ ...c, [articleOnScreen.id]: n }))}
        />
      )}

      {/* ==========================================
          NAVIGATION
      ========================================== */}
      <div className="impilo-reader-controls">
        <button
          type="button"
          className="impilo-glass-btn"
          onClick={previousPage}
          disabled={currentPage === 0}
        >
          ← Prev
        </button>

        <button
          type="button"
          className="impilo-glass-btn"
          onClick={nextPage}
          disabled={atEnd}
          aria-label={atEnd ? "Last page" : "Next page"}
        >
          Next →
        </button>
      </div>
    </main>
  );
}

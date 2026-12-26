import React, { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";

import {
  DEFAULT_EDITORIAL_THEME,
  EDITORIAL_THEMES,
  makeThemeStyle,
} from "./editorialThemeConfig";


import { trackGameEvent } from "../../services/Matomo";
import { startGameHost } from "../../services/gameHost";
import GameLoadGuard, { useGameLoad } from "../games/GameLoadGuard";
import { gameSlugFromUrl } from "../../lib/gamesCatalog";

function safeGameUrl(value) {
  if (!value || typeof value !== "string") return "";

  try {
    const url = new URL(value);

    const isHttps = url.protocol === "https:";

    const isLocalhost =
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname);

    return (isHttps || isLocalhost) ? url.href : "";
  } catch {
    return "";
  }
}

const playerButtonStyle = {
  padding: "8px 14px", minHeight: 40, borderRadius: 999, border: "1px solid rgba(255,255,255,.35)",
  background: "rgba(0,0,0,.6)", color: "#fff", font: "600 14px/1 system-ui, sans-serif", cursor: "pointer",
};

export default function GamePageRenderer({ page }) {
  const frameRef = useRef(null);
  const pageRef = useRef(null);

  const [loadError, setLoadError] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [onScreen, setOnScreen] = useState(false); // the game's page has been opened in the book

  const game = page?.game || page?.content?.game || {};

  const gameUrl = safeGameUrl(game.url || game.embedUrl);

  const title = game.title || page?.title || "IMPILO PLAY";

  const description =
    game.description ||
    page?.description ||
    "Enter the experience and play.";

  const requestedTheme = String(
    game.theme || DEFAULT_EDITORIAL_THEME
  ).toUpperCase();

  const themeId = EDITORIAL_THEMES[requestedTheme]
    ? requestedTheme
    : DEFAULT_EDITORIAL_THEME;

  const theme = EDITORIAL_THEMES[themeId];

  useEffect(() => {
    setLoadError(false);
  }, [game.gameId, title]);

  // Count the game as opened only when its page is actually on screen. The magazine builds every
  // page at once, so counting on load reported all the games as opened on every visit.
  useEffect(() => {
    const node = pageRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return undefined;
    let sent = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (sent || !entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5)) return;
        sent = true;
        setOnScreen(true);
        trackGameEvent("Game Opened", title);
        observer.disconnect();
      },
      { threshold: [0.5] }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [game.gameId, title]);

  // ==================================================
  // FULLSCREEN
  // The game is NOT made fullscreen inside the magazine page: the page lives inside the
  // flipbook, and going fullscreen there made the book re-lay itself out, which threw the
  // reader out of fullscreen, turned the page and left Prev / Next stuck.
  // Instead a separate player opens over the whole site (outside the book) and that player
  // goes fullscreen. The book underneath is never touched.
  // On iPhones, where web pages cannot go truly fullscreen, the player still fills the screen.
  // ==================================================
  const [playerOpen, setPlayerOpen] = useState(false);
  // "large": a big window over the whole site (desktop), no browser fullscreen needed.
  // "fullscreen": the same player, put into the browser's fullscreen.
  const [playerMode, setPlayerMode] = useState("fullscreen");
  const playerRef = useRef(null);
  const playerFrameRef = useRef(null);

  // Cover each frame until its game has really started (slow connections: components/games/GameLoadGuard.jsx).
  // The inline frame loads lazily, so its clock starts when the page is opened in the book.
  const inlineLoad = useGameLoad({ title, active: Boolean(gameUrl) && onScreen });
  const playerLoad = useGameLoad({ title, active: playerOpen });
  const loadersRef = useRef({});
  loadersRef.current = { inline: inlineLoad.markAlive, player: playerLoad.markAlive };

  // Answer the game: reader identity, the Impilo leaderboard, saving scores (services/gameHost.js).
  useEffect(() => {
    if (!gameUrl) return undefined;
    return startGameHost({
      gameUrl,
      getFrames: () => [frameRef.current, playerFrameRef.current],
      onAlive: (frame) => {
        if (frame === playerFrameRef.current) loadersRef.current.player();
        else loadersRef.current.inline();
      },
      onTrack: (event, payload) => {
        if (event === "Score") {
          trackGameEvent(payload?.completed ? "Game Finished" : "Game Over", title, Number.isFinite(payload?.score) ? payload.score : undefined);
        } else if (event === "win" || event === "lose" || event === "start") {
          trackGameEvent(`Game ${event}`, title, Number.isFinite(payload?.score) ? payload.score : undefined);
        }
      },
    });
  }, [gameUrl, title]);

  function openPlayer(mode = "fullscreen") {
    // flushSync renders the player straight away, so requestFullscreen still runs inside the
    // tap / click (browsers only allow fullscreen as a direct response to the reader's action).
    flushSync(() => { setPlayerMode(mode); setPlayerOpen(true); });
    setIsFullscreen(true);
    trackGameEvent(mode === "large" ? "Large Player Opened" : "Fullscreen Entered", title);
    if (mode === "large") return;

    const el = playerRef.current;
    const request = el?.requestFullscreen || el?.webkitRequestFullscreen;
    if (request) {
      Promise.resolve(request.call(el))
        .then(() => window.screen?.orientation?.lock?.("landscape"))
        .catch(() => { /* not allowed or not supported: the player still fills the window */ });
    }
  }

  function closePlayer() {
    try { window.screen?.orientation?.unlock?.(); } catch { /* ignore */ }
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl) {
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
    }
    setPlayerOpen(false);
    setIsFullscreen(false);
    trackGameEvent("Fullscreen Exited", title);
  }

  // Leaving fullscreen with Esc or the system back gesture also closes the player.
  useEffect(() => {
    if (!playerOpen) return undefined;
    let wasFull = false;
    const onChange = () => {
      const full = !!(document.fullscreenElement || document.webkitFullscreenElement);
      if (wasFull && !full) closePlayer();
      wasFull = full;
    };
    const onKey = (e) => { if (e.key === "Escape") closePlayer(); };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";     // the site behind does not scroll
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [playerOpen]);

  function toggleFullscreen() {
    if (playerOpen) closePlayer();
    else openPlayer("fullscreen");
  }

  // from the large window: switch the same player into browser fullscreen (the game keeps running)
  function largeToFullscreen() {
    flushSync(() => setPlayerMode("fullscreen"));
    const el = playerRef.current;
    const request = el?.requestFullscreen || el?.webkitRequestFullscreen;
    if (request) Promise.resolve(request.call(el)).catch(() => {});
  }

  const frameProps = {
    title,
    src: gameUrl,
    allow: "fullscreen; autoplay; gamepad; accelerometer; gyroscope; clipboard-read; clipboard-write",
    allowFullScreen: true,
    referrerPolicy: "strict-origin-when-cross-origin",
    sandbox: "allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-orientation-lock allow-popups allow-popups-to-escape-sandbox allow-downloads",
  };

  const player =
    playerOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={playerRef}
            role="dialog"
            aria-modal="true"
            aria-label={playerMode === "large" ? title : `${title}, fullscreen`}
            onClick={playerMode === "large" ? (e) => { if (e.target === e.currentTarget) closePlayer(); } : undefined}
            style={{
              position: "fixed", inset: 0, zIndex: 2147483000,
              background: playerMode === "large" ? "rgba(0,0,0,.86)" : "#000",
              display: "flex", flexDirection: "column", width: "100vw", height: "100dvh", boxSizing: "border-box",
              padding: playerMode === "large" ? "min(2.5dvh, 24px) min(2vw, 28px)" : 0,
            }}
          >
            <iframe
              key={`player-${playerLoad.attempt}`}
              ref={playerFrameRef}
              {...frameProps}
              onLoad={playerLoad.onFrameLoad}
              style={{
                flex: "1 1 auto", width: "100%", height: "100%", border: 0, display: "block", background: "#050505",
                ...(playerMode === "large"
                  ? { maxWidth: 1600, margin: "0 auto", borderRadius: 12, boxShadow: "0 30px 90px rgba(0,0,0,.6)" }
                  : {}),
              }}
            />
            <GameLoadGuard status={playerLoad.status} title={title} onRetry={playerLoad.retry} />
            <div
              style={{
                position: "absolute", top: "max(10px, env(safe-area-inset-top))", right: "max(10px, env(safe-area-inset-right))",
                zIndex: 1, display: "flex", gap: 8,
              }}
            >
              {playerMode === "large" && (
                <button type="button" onClick={largeToFullscreen} style={playerButtonStyle}>⛶ Fullscreen</button>
              )}
              <button type="button" onClick={closePlayer} style={playerButtonStyle}>✕ Exit</button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <section
      ref={pageRef}
      className={`impilo-page impilo-game-page impilo-theme-${themeId
        .toLowerCase()
        .replace(/_/g, "-")}`}
      aria-label={`Game: ${title}`}
      data-editorial-theme={themeId}
      style={makeThemeStyle(theme)}
    >
      <div
        className="impilo-game-page-inner"
        onPointerDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
      >
        <header className="impilo-game-header">
          <div className="impilo-game-brandline">
            <span>IMPILO PLAY</span>
            <span className="impilo-game-live-mark">
              INTERACTIVE
            </span>
          </div>

          <p className="impilo-game-eyebrow">
            PLAY · COMPETE · DISCOVER
          </p>

          <h1>{title}</h1>

          {description && (
            <p className="impilo-game-description">
              {description}
            </p>
          )}
        </header>

        {game.coverImage && (
          <div className="impilo-game-cover">
            <img
              src={game.coverImage}
              alt=""
              loading="lazy"
            />
          </div>
        )}

        <div
          className="impilo-game-stage"
          onPointerDown={(event) => event.stopPropagation()}
          onTouchStart={(event) => event.stopPropagation()}
        >
          {gameUrl ? (
            playerOpen ? (
              <div className="impilo-game-unavailable">
                <strong>{playerMode === "large" ? "Playing in the large window" : "Playing fullscreen"}</strong>
              </div>
            ) : (
              <>
                <iframe
                  key={`inline-${inlineLoad.attempt}`}
                  ref={frameRef}
                  {...frameProps}
                  className="impilo-game-frame"
                  loading="lazy"
                  onLoad={() => { setLoadError(false); inlineLoad.onFrameLoad(); }}
                  onError={() => setLoadError(true)}
                />
                {onScreen && <GameLoadGuard status={inlineLoad.status} title={title} onRetry={inlineLoad.retry} />}
              </>
            )
          ) : (
            <div className="impilo-game-unavailable">
              <span className="impilo-game-unavailable-icon">
                ✦
              </span>

              <strong>Game experience coming soon</strong>

              <p>
                Add a valid HTTPS game URL, or use localhost
                during development, to activate this experience.
              </p>
            </div>
          )}

          {loadError && (
            <p className="impilo-game-error">
              The game couldn't load. Check your connection and
              try again.
            </p>
          )}
        </div>

        <footer className="impilo-game-footer">
          {gameSlugFromUrl(gameUrl) ? (
            // a plain link: the reader leaves the flipbook for the game's own page
            <a className="impilo-game-guide-link" href={`/games/${gameSlugFromUrl(gameUrl)}`}>
              How to play &amp; leaderboard →
            </a>
          ) : (
            <span>AN IMPILO INTERACTIVE EXPERIENCE</span>
          )}

          {gameUrl && !playerOpen && (
            <button
              type="button"
              className="impilo-game-fullscreen impilo-game-play-large"
              onClick={() => openPlayer("large")}
            >
              ▶ Play large
            </button>
          )}

          {gameUrl && (
            <button
              type="button"
              className="impilo-game-fullscreen"
              onClick={toggleFullscreen}
            >
              {isFullscreen
                ? "✕ Exit fullscreen"
                : "⛶ Fullscreen"}
            </button>
          )}
        </footer>
      </div>
      {player}
    </section>
  );
}
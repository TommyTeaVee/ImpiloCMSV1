import { useCallback, useEffect, useRef, useState } from "react";
import { trackGameEvent } from "../../services/Matomo";

/*
 * Covers a game's iframe until the game has really started, so a slow connection never shows the
 * browser's grey "games.impilomag.co.za took too long to respond" page, which readers read as Impilo
 * being broken.
 *
 *   loading  -> "Loading <game>…"
 *   slow     -> after 8 s: still loading, it's the connection, hang on (+ Try again)
 *   failed   -> the frame gave up (or never answered): check your connection (+ Try again)
 *   offline  -> the device has no connection; loads again by itself when it's back
 *   ready    -> the game said hello through the bridge (services/gameHost.js), cover fades away
 *
 * A game that loads but never talks to the bridge is shown anyway after a short wait, unless the
 * load came so late that it is almost certainly the browser's own error page.
 */

const SLOW_AFTER = 8000;        // show "still loading"
const GIVE_UP_AFTER = 45000;    // nothing at all by now: treat as failed
const QUIET_GRACE = 5000;       // loaded but silent: wait this long for the game to speak
const LATE_LOAD = 20000;        // a "load" this late with no word from the game is the browser's error page

export function useGameLoad({ title, active = true }) {
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const startedAt = useRef(0);
  const timers = useRef([]);
  const alive = useRef(false);
  const statusRef = useRef("loading");

  const set = useCallback((s) => {
    statusRef.current = s;
    setStatus(s);
  }, []);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  useEffect(() => {
    if (!active) return undefined;
    alive.current = false;
    startedAt.current = Date.now();
    clear();
    if (typeof navigator !== "undefined" && navigator.onLine === false) set("offline");
    else set("loading");
    timers.current.push(setTimeout(() => {
      if (statusRef.current === "loading") {
        set("slow");
        trackGameEvent("Game Load Slow", title);
      }
    }, SLOW_AFTER));
    timers.current.push(setTimeout(() => {
      if (!alive.current && (statusRef.current === "loading" || statusRef.current === "slow")) {
        set("failed");
        trackGameEvent("Game Load Failed", title);
      }
    }, GIVE_UP_AFTER));
    return clear;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, active]);

  useEffect(() => {
    const offline = () => set("offline");
    const online = () => { if (statusRef.current !== "ready") setAttempt((n) => n + 1); };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => { window.removeEventListener("offline", offline); window.removeEventListener("online", online); };
  }, [set]);

  const markAlive = useCallback(() => {
    if (alive.current) return;
    alive.current = true;
    clear();
    set("ready");
  }, [set]);

  const onFrameLoad = useCallback(() => {
    if (alive.current) return;
    const took = Date.now() - startedAt.current;
    timers.current.push(setTimeout(() => {
      if (alive.current) return;
      if (took > LATE_LOAD) {
        set("failed");
        trackGameEvent("Game Load Failed", title);
      } else {
        set("ready"); // loaded in good time; a game without the bridge just stays quiet
      }
    }, QUIET_GRACE));
  }, [set, title]);

  const retry = useCallback(() => {
    trackGameEvent("Game Load Retry", title);
    setAttempt((n) => n + 1);
  }, [title]);

  return { status, attempt, markAlive, onFrameLoad, retry };
}

const COPY = {
  loading: { title: (t) => `Loading ${t}…`, text: "" },
  slow: {
    title: () => "Still loading…",
    text: "Games take a little longer on slower Wi-Fi or mobile data. Hang tight, it's on its way.",
  },
  failed: {
    title: () => "We couldn't reach the game",
    text: "This usually means the connection is slow or dropped for a moment. Check your Wi-Fi or mobile data, then try again.",
  },
  offline: {
    title: () => "You're offline",
    text: "The game will load by itself as soon as you're connected again.",
  },
};

export default function GameLoadGuard({ status, title = "the game", onRetry }) {
  if (status === "ready") return null;
  const copy = COPY[status] || COPY.loading;
  const busy = status === "loading" || status === "slow";
  return (
    <div className={`impilo-gload is-${status}`} role="status" aria-live="polite">
      <div className="impilo-gload-card">
        {busy ? <span className="impilo-gload-spinner" aria-hidden="true" /> : <span className="impilo-gload-icon" aria-hidden="true">{status === "offline" ? "⌁" : "↻"}</span>}
        <strong>{copy.title(title)}</strong>
        {copy.text && <p>{copy.text}</p>}
        {(status === "slow" || status === "failed") && (
          <button type="button" onClick={onRetry}>Try again</button>
        )}
        <small>IMPILO PLAY</small>
      </div>
    </div>
  );
}

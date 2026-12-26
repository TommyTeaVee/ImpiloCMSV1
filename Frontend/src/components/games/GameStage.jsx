import { useEffect, useRef, useState } from "react";
import { startGameHost } from "../../services/gameHost";
import { trackGameEvent } from "../../services/Matomo";
import GameLoadGuard, { useGameLoad } from "./GameLoadGuard";

// The playable game on a public game page. Same connection as inside the magazine: the reader's
// name goes into the game and finished runs are saved to the Impilo leaderboard.
export default function GameStage({ game, onScore }) {
  const frameRef = useRef(null);
  const boxRef = useRef(null);
  const [full, setFull] = useState(false);
  const load = useGameLoad({ title: game.title });
  const markAliveRef = useRef(load.markAlive);
  markAliveRef.current = load.markAlive;

  useEffect(() => {
    trackGameEvent("Game Opened", game.title);
    return startGameHost({
      gameUrl: game.url,
      getFrames: () => [frameRef.current],
      onAlive: () => markAliveRef.current(),
      onTrack: (event, payload) => {
        if (event === "Score") {
          trackGameEvent(payload?.completed ? "Game Finished" : "Game Over", game.title,
            Number.isFinite(payload?.score) ? payload.score : undefined);
          onScore?.();
        } else if (event === "start") {
          trackGameEvent("Game start", game.title);
        }
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.url, game.title]);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === boxRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await boxRef.current?.requestFullscreen?.();
        await screen.orientation?.lock?.("landscape").catch(() => {});
        trackGameEvent("Fullscreen Entered", game.title);
      }
    } catch {
      /* not allowed (iPhone Safari): the game still works in the page */
    }
  }

  return (
    <div className={`impilo-gstage impilo-gstage-${game.slug}`} ref={boxRef}>
      <iframe
        key={load.attempt}
        ref={frameRef}
        onLoad={load.onFrameLoad}
        src={game.url}
        title={`${game.title}: play`}
        allow="fullscreen; autoplay; gamepad; accelerometer; gyroscope"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox="allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-orientation-lock"
      />
      <GameLoadGuard status={load.status} title={game.title} onRetry={load.retry} />
      <button type="button" className="impilo-gstage-full" onClick={toggleFullscreen}>
        {full ? "Exit fullscreen" : "⛶ Fullscreen"}
      </button>
    </div>
  );
}

// The magazine side of the game bridge (the games' side is src/game/bridge.js in each game).
//
// A game page embeds a game in an iframe. The game cannot see the reader's login, so it asks the
// page, and the page answers with the reader's own credentials:
//   game -> page   ready                  page replies with `identity` {userId, username}
//   game -> page   leaderboard-request    page fetches /games/<game>/leaderboard, replies {entries}
//   game -> page   score                  page posts it to /games/<game>/scores for this reader
//   game -> page   track                  page sends it to Matomo
// Every message is checked: it must come from the game's own origin and from our own iframe,
// and replies go to that exact origin, never "*".

import api from "./api";
import { ensureReader } from "./readerIdentity";

const VERSION = 1;
const GAME_SLUG = /^[a-z0-9-]{2,32}$/;

function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/** The game's slug: from the message, else the first folder of its URL (games.impilomag.co.za/<slug>/). */
function slugOf(message, gameUrl) {
  const fromMsg = typeof message.game === "string" ? message.game.toLowerCase() : "";
  if (GAME_SLUG.test(fromMsg)) return fromMsg;
  try {
    const first = new URL(gameUrl).pathname.split("/").filter(Boolean)[0] || "";
    return GAME_SLUG.test(first) ? first : null;
  } catch {
    return null;
  }
}

/**
 * Start answering the games in this page's iframes.
 * @param gameUrl     the game's address (decides the only origin we talk to)
 * @param getFrames   () => the iframe elements that may run it (inline + fullscreen player)
 * @param onTrack     optional (event, payload) => void, for analytics
 * @returns stop()
 */
export function startGameHost({ gameUrl, getFrames, onTrack }) {
  const gameOrigin = originOf(gameUrl);
  if (!gameOrigin || typeof window === "undefined") return () => {};

  const sentScores = new Set(); // a run is submitted once even if two frames report it

  const reply = (target, type, payload, replyTo) => {
    try {
      target.postMessage({ source: "impilo-host", v: VERSION, type, payload, replyTo }, gameOrigin);
    } catch { /* frame gone */ }
  };

  async function sendIdentity(target) {
    const reader = await ensureReader(); // null for staff or when the profile could not be created
    if (reader?.id && reader?.username) {
      reply(target, "identity", { userId: String(reader.id), username: String(reader.username) });
    }
  }

  async function leaderboard(target, game, msg) {
    const limit = Math.min(Math.max(Number(msg.payload?.limit) || 20, 1), 50);
    let payload = null;
    try {
      await ensureReader(); // so our own row can be marked
      const { data } = await api.get(`/games/${game}/leaderboard`, { params: { limit } });
      const reader = await ensureReader();
      payload = {
        entries: (data.entries || []).map((e) => ({
          // the games highlight the row whose userId is theirs; other readers' ids are never sent
          userId: e.isMe && reader?.id ? String(reader.id) : undefined,
          username: e.username,
          score: e.score,
          mode: e.mode,
          date: e.date,
        })),
        me: data.me || null,
      };
    } catch (err) {
      console.warn("[games] leaderboard failed", err?.response?.status || err?.message);
    }
    reply(target, "leaderboard", payload, msg.id);
  }

  async function score(game, msg) {
    const p = msg.payload || {};
    const key = `${game}:${p.runId}`;
    if (!p.runId || sentScores.has(key)) return;
    sentScores.add(key);
    const reader = await ensureReader();
    if (!reader) return; // staff and visitors without a profile: the score stays on the device
    try {
      await api.post(`/games/${game}/scores`, p);
    } catch (err) {
      sentScores.delete(key);
      console.warn("[games] score not saved", err?.response?.status, err?.response?.data?.message);
    }
  }

  function onMessage(ev) {
    if (ev.origin !== gameOrigin) return;
    const frames = (getFrames() || []).filter(Boolean);
    const frame = frames.find((f) => f.contentWindow === ev.source);
    if (!frame) return;
    const msg = ev.data;
    if (!msg || typeof msg !== "object" || msg.source !== "impilo-game" || msg.v !== VERSION) return;
    const game = slugOf(msg, gameUrl);
    if (!game) return;
    const target = ev.source;

    switch (msg.type) {
      case "ready":
        sendIdentity(target);
        break;
      case "leaderboard-request":
        leaderboard(target, game, msg);
        break;
      case "score":
        score(game, msg);
        onTrack?.("Score", { game, ...(msg.payload || {}) });
        break;
      case "track":
        onTrack?.(String(msg.payload?.event || "event"), { game, ...(msg.payload || {}) });
        break;
      default:
        break;
    }
  }

  window.addEventListener("message", onMessage);
  return () => window.removeEventListener("message", onMessage);
}

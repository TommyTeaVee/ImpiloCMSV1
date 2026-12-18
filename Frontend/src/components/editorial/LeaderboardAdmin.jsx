import React, { useCallback, useEffect, useState } from "react";
import api from "../../services/api";

// CMS → Leaderboard: the readers' game scores and quiz points, with tools to remove bad scores.
// Readers are anonymous accounts, so they are shown by username and a short id.

const GAME_NAMES = { stickman: "Stickman", sudoku: "Sudoku", crossword: "Crossword" };
const PERIODS = [
  ["all", "All time"],
  ["month", "30 days"],
  ["week", "7 days"],
];

const dateTime = (value) =>
  value ? new Date(value).toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short" }) : "—";
const duration = (ms) => {
  if (ms === null || ms === undefined) return "—";
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
};
const number = (n) => (typeof n === "number" ? n.toLocaleString("en-ZA") : "—");

export default function LeaderboardAdmin({ role }) {
  const canRemove = role === "ADMIN" || role === "EDITOR";
  const [view, setView] = useState("games");
  const [game, setGame] = useState("sudoku");
  const [period, setPeriod] = useState("all");
  const [data, setData] = useState(null);
  const [quiz, setQuiz] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState(null); // { kind: "score"|"player", id, label }
  const [busy, setBusy] = useState(false);

  const loadGames = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/games/admin/overview", { params: { game, period, limit: 50 } });
      setData(response.data);
    } catch (err) {
      setError(
        err.response?.status === 404
          ? "The leaderboard isn't on the server yet: deploy the backend (git pull, prisma migrate deploy, pm2 restart)."
          : err.response?.data?.message || "Unable to load the game leaderboards."
      );
    } finally {
      setLoading(false);
    }
  }, [game, period]);

  const loadQuiz = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/gamification/leaderboard", { params: { limit: 100 } });
      setQuiz(response.data);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load the quiz points leaderboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (view === "games") loadGames();
    else loadQuiz();
  }, [view, loadGames, loadQuiz]);

  async function remove() {
    if (!confirm) return;
    setBusy(true);
    try {
      const response =
        confirm.kind === "score"
          ? await api.delete(`/games/admin/scores/${confirm.id}`)
          : await api.delete(`/games/admin/players/${confirm.id}`, { params: { game } });
      setNotice(response.data?.message || "Removed.");
      setConfirm(null);
      await loadGames();
    } catch (err) {
      setNotice(err.response?.data?.message || "Unable to remove.");
    } finally {
      setBusy(false);
    }
  }

  const games = data?.games || [];
  const players = data?.players || [];
  const recent = data?.recent || [];
  const flagged = recent.filter((r) => r.suspicious).length;

  return (
    <div className="impilo-lb">
      <div className="impilo-lb-toolbar">
        <div className="impilo-cms-filters" role="tablist" aria-label="Leaderboard">
          <button type="button" role="tab" aria-selected={view === "games"} className={view === "games" ? "is-active" : ""} onClick={() => setView("games")}>
            Games
          </button>
          <button type="button" role="tab" aria-selected={view === "quiz"} className={view === "quiz" ? "is-active" : ""} onClick={() => setView("quiz")}>
            Quiz points
          </button>
        </div>

        {view === "games" && (
          <div className="impilo-cms-filters" aria-label="Period">
            {PERIODS.map(([id, label]) => (
              <button key={id} type="button" className={period === id ? "is-active" : ""} onClick={() => setPeriod(id)}>
                {label}
              </button>
            ))}
          </div>
        )}

        <button type="button" className="impilo-lb-refresh" onClick={() => (view === "games" ? loadGames() : loadQuiz())} disabled={loading}>
          {loading ? "Loading…" : "↻ Refresh"}
        </button>
      </div>

      {error && <p className="impilo-lb-error">{error}</p>}
      {notice && (
        <p className="impilo-lb-notice">
          {notice} <button type="button" onClick={() => setNotice("")}>Dismiss</button>
        </p>
      )}

      {view === "games" && (
        <>
          <div className="impilo-lb-games">
            {(games.length ? games : Object.keys(GAME_NAMES).map((id) => ({ id }))).map((g) => (
              <button
                key={g.id}
                type="button"
                className={`impilo-lb-game ${game === g.id ? "is-selected" : ""}`}
                onClick={() => setGame(g.id)}
              >
                <span>{GAME_NAMES[g.id] || g.id}</span>
                <strong>{number(g.players)}</strong>
                <small>players</small>
                <em>
                  {number(g.runs)} runs{g.completedOnly ? ` · ${number(g.completed)} solved` : ""}
                </em>
                <em>Last played: {g.lastPlayed ? dateTime(g.lastPlayed) : "never"}</em>
              </button>
            ))}
          </div>

          <section className="impilo-lb-panel">
            <header>
              <h3>{GAME_NAMES[game]} leaderboard</h3>
              <p>
                Each reader's best score{data?.rules?.completedOnly ? " from solved puzzles" : ""}. This is what readers see
                in the magazine.
              </p>
            </header>
            {players.length === 0 ? (
              <p className="impilo-lb-empty">{loading ? "Loading…" : "No scores yet for this period."}</p>
            ) : (
              <div className="impilo-lb-table-wrap">
                <table className="impilo-lb-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Reader</th>
                      <th className="num">Best</th>
                      <th className="num">Runs</th>
                      <th>Last best</th>
                      {canRemove && <th aria-label="Actions" />}
                    </tr>
                  </thead>
                  <tbody>
                    {players.map((p) => (
                      <tr key={p.userId}>
                        <td className={`rank rank-${p.rank}`}>{p.rank}</td>
                        <td>
                          <strong>{p.name}</strong>
                          <small>
                            {p.shortId}
                            {p.role && p.role !== "READER" ? ` · ${p.role.toLowerCase()}` : ""}
                          </small>
                        </td>
                        <td className="num">{number(p.best)}</td>
                        <td className="num">{number(p.runs)}</td>
                        <td>{dateTime(p.lastPlayed)}</td>
                        {canRemove && (
                          <td className="actions">
                            <button type="button" onClick={() => setConfirm({ kind: "player", id: p.userId, label: `all of ${p.name}'s ${GAME_NAMES[game]} scores` })}>
                              Remove all
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="impilo-lb-panel">
            <header>
              <h3>Latest runs</h3>
              <p>
                The 100 most recent games played.{" "}
                {flagged > 0 && (
                  <span className="impilo-lb-flag-count">
                    {flagged} flagged as worth a look (very high score, or solved very fast).
                  </span>
                )}
              </p>
            </header>
            {recent.length === 0 ? (
              <p className="impilo-lb-empty">{loading ? "Loading…" : "Nothing played in this period."}</p>
            ) : (
              <div className="impilo-lb-table-wrap">
                <table className="impilo-lb-table">
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Reader</th>
                      <th className="num">Score</th>
                      <th>Result</th>
                      <th className="num">Time</th>
                      <th className="num">Mistakes</th>
                      {canRemove && <th aria-label="Actions" />}
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((r) => (
                      <tr key={r.id} className={r.suspicious ? "is-flagged" : ""}>
                        <td>{dateTime(r.createdAt)}</td>
                        <td>
                          <strong>{r.name}</strong>
                          <small>{r.shortId}</small>
                        </td>
                        <td className="num">
                          {number(r.score)}
                          {r.suspicious && <span className="impilo-lb-flag" title="Very high score, or solved very fast">⚑</span>}
                        </td>
                        <td>
                          {r.completed ? "Solved" : "Not finished"}
                          {r.mode ? <small>{r.mode}</small> : null}
                        </td>
                        <td className="num">{duration(r.durationMs)}</td>
                        <td className="num">{r.mistakes ?? "—"}</td>
                        {canRemove && (
                          <td className="actions">
                            <button type="button" onClick={() => setConfirm({ kind: "score", id: r.id, label: `${r.name}'s score of ${number(r.score)}` })}>
                              Remove
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {view === "quiz" && (
        <section className="impilo-lb-panel">
          <header>
            <h3>Quiz points</h3>
            <p>
              Points readers earn from article quizzes.{" "}
              {typeof quiz?.totalPlayers === "number" ? `${number(quiz.totalPlayers)} readers have points.` : ""}
            </p>
          </header>
          {!quiz?.leaderboard?.length ? (
            <p className="impilo-lb-empty">{loading ? "Loading…" : "No quiz points yet."}</p>
          ) : (
            <div className="impilo-lb-table-wrap">
              <table className="impilo-lb-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Reader</th>
                    <th className="num">Points</th>
                    <th className="num">Achievements</th>
                  </tr>
                </thead>
                <tbody>
                  {quiz.leaderboard.map((p) => (
                    <tr key={p.userId || p.rank}>
                      <td className={`rank rank-${p.rank}`}>{p.rank}</td>
                      <td>
                        <strong>{p.displayName || p.username || "reader"}</strong>
                        {p.userId && <small>{String(p.userId).slice(0, 8)}</small>}
                      </td>
                      <td className="num">{number(p.points)}</td>
                      <td className="num">{number(p.achievements)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {confirm && (
        <div className="impilo-lb-confirm" role="alertdialog" aria-modal="true" aria-label="Confirm removal">
          <div>
            <p>
              Remove {confirm.label}? Readers will no longer see {confirm.kind === "score" ? "it" : "them"} on the leaderboard. This can't be
              undone.
            </p>
            <div>
              <button type="button" onClick={() => setConfirm(null)} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="danger" onClick={remove} disabled={busy}>
                {busy ? "Removing…" : "Remove"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

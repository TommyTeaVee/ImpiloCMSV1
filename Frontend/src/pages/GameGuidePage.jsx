import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api";
import { GAMES, gameBySlug } from "../lib/gamesCatalog";
import { useInitialData } from "../initialData";
import GameStage from "../components/games/GameStage";
import AdSlot from "../components/games/AdSlot";
import NotFound from "./NotFound";
import PrizeBanner from "../components/prizes/PrizeBanner.jsx";

// /games/<slug>: the game, then a real page about it (how to play, controls, scoring, tips, FAQ,
// the live leaderboard, more games and stories). The text is what search engines and AdSense read;
// ads only go below the game area, never beside it.

function Leaderboard({ slug, initial }) {
  const [rows, setRows] = useState(initial || null);

  const load = useCallback(() => {
    api
      .get(`/games/${slug}/leaderboard`, { params: { limit: 10 } })
      .then((r) => setRows(r.data?.entries || []))
      .catch(() => setRows((prev) => prev || []));
  }, [slug]);

  useEffect(() => {
    if (!initial) load();
  }, [load, initial]);

  useEffect(() => {
    // refreshed by the page after a finished run
    const onScore = () => setTimeout(load, 1500);
    window.addEventListener("impilo:game-score", onScore);
    return () => window.removeEventListener("impilo:game-score", onScore);
  }, [load]);

  return (
    <section className="impilo-gguide-board" aria-labelledby="board-title">
      <h2 id="board-title">Top Impilo readers</h2>
      {!rows ? (
        <p className="impilo-gguide-muted">Loading the leaderboard…</p>
      ) : rows.length === 0 ? (
        <p className="impilo-gguide-muted">No scores yet. Finish a game above to be the first on the board.</p>
      ) : (
        <ol>
          {rows.map((r, i) => (
            <li key={`${r.username}-${i}`} className={r.isMe ? "is-me" : ""}>
              <span className="rank">{i + 1}</span>
              <span className="name">{r.username}{r.isMe ? " (you)" : ""}</span>
              <span className="score">{Number(r.score).toLocaleString("en-ZA")}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export default function GameGuidePage() {
  const { slug } = useParams();
  const game = gameBySlug(slug);
  const initialBoard = useInitialData(`game:${slug}:board`);
  const latest = useInitialData("games:articles") || [];

  useEffect(() => {
    if (game) document.title = `${game.title}: Play Free Online | Impilo Magazine`;
  }, [game]);

  if (!game) return <NotFound />;
  const others = GAMES.filter((g) => g.slug !== game.slug);

  return (
    <main className={`impilo-gguide impilo-gguide-${game.slug}`}>
      <header className="impilo-gguide-head">
        <p className="impilo-games-crumbs">
          <Link to="/">Impilo Magazine</Link> <span aria-hidden="true">/</span> <Link to="/games">Games</Link>{" "}
          <span aria-hidden="true">/</span> {game.title}
        </p>
        <h1>{game.title}</h1>
        <p className="impilo-games-lead">{game.tagline} Free to play in your browser.</p>
      </header>

      <PrizeBanner />

      <GameStage game={game} onScore={() => window.dispatchEvent(new Event("impilo:game-score"))} />
      <p className="impilo-gguide-note">
        Your best score is saved to the Impilo readers&apos; leaderboard under your reader name.
      </p>

      <div className="impilo-gguide-columns">
        <article className="impilo-gguide-main">
          <section>
            <h2>About {game.title}</h2>
            {game.intro.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </section>

          {game.stages && (
            <section>
              <h2>The five stages</h2>
              <ol className="impilo-gguide-stages">
                {game.stages.map(([stage, boss]) => (
                  <li key={stage}>
                    <strong>{stage}</strong> <span>Boss: {boss}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section>
            <h2>How to play</h2>
            <ol>
              {game.howTo.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </section>

          <section>
            <h2>Controls</h2>
            <div className="impilo-gguide-table">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Action</th>
                    <th scope="col">Keyboard</th>
                    <th scope="col">Touch</th>
                  </tr>
                </thead>
                <tbody>
                  {game.controls.map(([action, key, touch]) => (
                    <tr key={action}>
                      <th scope="row">{action}</th>
                      <td>{key}</td>
                      <td>{touch}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <AdSlot name="games" className="impilo-gguide-ad" />

          <section>
            <h2>Scoring</h2>
            <ul>
              {game.scoring.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </section>

          <section>
            <h2>Tips to score higher</h2>
            <ul>
              {game.tips.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          </section>

          <section className="impilo-gguide-faq">
            <h2>Questions</h2>
            {game.faq.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </section>
        </article>

        <aside className="impilo-gguide-side">
          <Leaderboard slug={game.slug} initial={initialBoard} />

          <section className="impilo-gguide-more">
            <h2>More games</h2>
            <ul>
              {others.map((g) => (
                <li key={g.slug}>
                  <Link to={`/games/${g.slug}`}>
                    <strong>{g.title}</strong>
                    <span>{g.tagline}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {latest.length > 0 && (
            <section className="impilo-gguide-more">
              <h2>From the magazine</h2>
              <ul>
                {latest.slice(0, 4).map((a) => (
                  <li key={a.slug}>
                    <Link to={`/articles/${a.slug}`}>
                      <strong>{a.title}</strong>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}

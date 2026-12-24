import { useEffect } from "react";
import { Link } from "react-router-dom";
import { GAMES } from "../lib/gamesCatalog";
import { useInitialData } from "../initialData";
import PrizeBanner from "../components/prizes/PrizeBanner.jsx";
import WinNotice from "../components/prizes/WinNotice.jsx";

// /games: every Impilo game, with a short description and a link to its page.
export default function GamesHub() {
  const latest = useInitialData("games:articles") || [];

  useEffect(() => {
    document.title = "Free Online Games | Impilo Magazine";
  }, []);

  return (
    <main className="impilo-games">
      <header className="impilo-games-hero">
        <p className="impilo-games-crumbs">
          <Link to="/">Impilo Magazine</Link> <span aria-hidden="true">/</span> Games
        </p>
        <h1>Impilo Play</h1>
        <p className="impilo-games-lead">
          Free games made for Impilo readers: a ninja fighter, a sudoku that levels you up, and a crossword full of
          fashion, tech and Mzansi clues. Play in your browser on any phone or computer, climb the readers&apos;
          leaderboard, and come back for a new daily puzzle every day.
        </p>
      </header>

      <PrizeBanner />
      <WinNotice />

      <ul className="impilo-games-grid">
        {GAMES.map((g) => (
          <li key={g.slug}>
            <Link to={`/games/${g.slug}`} className="impilo-games-card">
              <span className="impilo-games-genre">{g.genre}</span>
              <strong>{g.title}</strong>
              <span className="impilo-games-tagline">{g.tagline}</span>
              <span className="impilo-games-text">{g.intro[0]}</span>
              <span className="impilo-games-cta">Play {g.title} →</span>
            </Link>
          </li>
        ))}
      </ul>

      <section className="impilo-games-prose">
        <h2>How the leaderboard works</h2>
        <p>
          Every game keeps your scores on your device, and when you play on Impilo Magazine your best scores also go
          to the readers&apos; leaderboard under your Impilo reader name. Sudoku and the crossword count solved
          puzzles; Stickman Ninja counts your best run. Daily puzzles are the same for everyone, so they are the
          fairest way to compare with friends.
        </p>
        <h2>Play inside the magazine</h2>
        <p>
          The games also live inside each issue of Impilo Magazine, between the stories. Open the{" "}
          <Link to="/">latest issue</Link> and turn the pages to find them.
        </p>
      </section>

      {latest.length > 0 && (
        <section className="impilo-games-related">
          <h2>From the magazine</h2>
          <ul>
            {latest.slice(0, 4).map((a) => (
              <li key={a.slug}>
                <Link to={`/articles/${a.slug}`}>{a.title}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

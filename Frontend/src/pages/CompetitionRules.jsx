import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getCurrentPrizes, rands } from "../services/prizes";
import { useInitialData } from "../initialData";

// /competition-rules — the rules of the airtime prize competition (Consumer Protection Act s36).
const day = (v) => new Date(v).toLocaleString("en-ZA", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Johannesburg" });

export default function CompetitionRules() {
  const initial = useInitialData("prizes:current");
  const [data, setData] = useState(initial || null);
  useEffect(() => {
    if (typeof document !== "undefined") document.title = "Airtime prize rules | IMPILO Magazine";
    getCurrentPrizes().then(setData).catch(() => {});
  }, []);
  const c = data?.current;
  const prizes = c?.prizes || [{ rank: 1, amount: 50 }, { rank: 2, amount: 30 }, { rank: 3, amount: 20 }];

  return (
    <main className="ipz-rules">
      <span className="ipz-kicker">IMPILO PLAY</span>
      <h1>Airtime prizes: the rules</h1>
      <p className="ipz-lead">
        Every issue of Impilo Magazine, the best players and the most dedicated readers win airtime. It's free to take part.
      </p>

      {c ? (
        <div className="ipz-rules-current">
          <strong>Now running: {c.title}</strong>
          <span>{day(c.startsAt)} to {day(c.endsAt)} (South African time)</span>
          <span>Prizes in every category: {prizes.map((p) => `${p.rank === 1 ? "1st" : p.rank === 2 ? "2nd" : p.rank === 3 ? "3rd" : `${p.rank}th`} ${rands(p.amount)}`).join(", ")} airtime</span>
        </div>
      ) : (
        <div className="ipz-rules-current"><strong>No competition is running right now.</strong><span>The next one starts with the next issue.</span></div>
      )}

      <h2>1. Who runs it</h2>
      <p>Impilo Magazine (Impilo Digital Media), 24 Landau Terrace, Richmond, Johannesburg, 2092. Contact: <a href="mailto:info@impilomag.co.za">info@impilomag.co.za</a>.</p>

      <h2>2. How to take part</h2>
      <p>
        Play <Link to="/games">Impilo games</Link> on impilomag.co.za or inside the magazine, or read the current issue in the
        magazine reader. Your Impilo reader profile (your @tag) records your scores and reading time. There's no entry fee and
        nothing to buy; only your normal data costs apply.
      </p>

      <h2>3. How winners are decided</h2>
      <ul>
        <li><strong>Each game</strong> (Stickman Ninja, Sudoku, Crossword): the highest single score during the competition. Sudoku and the crossword count solved puzzles only.</li>
        <li><strong>Top readers</strong>: the most active reading time in the current issue during the competition. Time only counts while you're actually reading and turning pages, up to 3 hours a day.</li>
        <li>The top {prizes.length} in each category win. If scores are tied, the one reached first wins.</li>
        <li>Results are decided by the scores and reading time recorded, then checked by our editors before winners are confirmed.</li>
      </ul>

      <h2>4. Fair play</h2>
      <p>
        We check top scores and reading time. We may disqualify entries that use cheats, scripts, automated reading or more than
        one profile per person. One prize per person per category in each competition.
      </p>

      <h2>5. Who can win</h2>
      <ul>
        <li>You need a South African cellphone number to receive airtime.</li>
        <li>You must be 18 or older, or have a parent or guardian's permission to claim.</li>
        <li>Directors, employees, agents and suppliers of Impilo connected to the competition, and their immediate families, can't win.</li>
      </ul>

      <h2>6. Announcing and claiming</h2>
      <ul>
        <li>Winners are confirmed within 7 days after the competition closes. Winners see their prize on their <Link to="/reader">reader dashboard</Link>.</li>
        <li>Claim within 30 days by entering your cellphone number and network. Unclaimed prizes are forfeited.</li>
        <li>We send the airtime within 14 days of your claim. Prizes can't be exchanged for cash.</li>
        <li>You don't have to appear in any publicity. Your @tag appears in the public winners list only if you choose that when claiming.</li>
      </ul>

      <h2>7. Your information</h2>
      <p>
        Your number is used only to send your airtime and is deleted once it's sent. See our <Link to="/privacy">privacy policy</Link>.
      </p>

      <h2>8. Records</h2>
      <p>
        We keep a record of each competition (rules, prizes, winners and how they were chosen) for at least three years, as the
        Consumer Protection Act requires. You can ask for these rules free of charge at any time.
      </p>
    </main>
  );
}

import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getCurrentPrizes, rands, timeLeft } from "../../services/prizes";

// "Win airtime this issue" strip for the games pages and the reader dashboard.
// Shows nothing when there is no open competition.
export default function PrizeBanner({ compact = false }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true;
    getCurrentPrizes().then((d) => alive && setData(d)).catch(() => {});
    return () => { alive = false; };
  }, []);
  const c = data?.current;
  if (!c) return null;
  const amounts = c.prizes.map((p) => rands(p.amount)).join(" · ");
  return (
    <aside className={`ipz-banner${compact ? " is-compact" : ""}`} aria-label="Airtime prizes">
      <span className="ipz-banner-icon" aria-hidden="true">🎁</span>
      <div className="ipz-banner-text">
        <strong>Win airtime{c.issue ? ` with ${c.issue.title}` : " this issue"}</strong>
        <span>
          {amounts} for the top {c.prizes.length} in every game, and for the top {c.prizes.length} readers.
          <em> {timeLeft(c.endsAt)}.</em>
        </span>
      </div>
      <Link to="/competition-rules" className="ipz-banner-link">How it works</Link>
    </aside>
  );
}

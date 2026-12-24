import React, { useEffect, useState } from "react";
import { getMyPrizes, rands } from "../../services/prizes";

// A small "You won!" pill when the reader has a prize waiting to be claimed.
export default function WinNotice() {
  const [win, setWin] = useState(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let alive = true;
    getMyPrizes()
      .then((d) => alive && setWin((d.wins || []).find((w) => w.status === "AWAITING_CLAIM") || null))
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!win || hidden) return null;
  return (
    <div className="ipz-win-notice" role="status">
      <span aria-hidden="true">🎉</span>
      <a href="/reader#prizes">You won {rands(win.amount)} airtime! <strong>Claim it</strong></a>
      <button type="button" onClick={() => setHidden(true)} aria-label="Hide">×</button>
    </div>
  );
}

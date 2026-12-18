import { useEffect, useRef } from "react";

// One display ad unit, with its space reserved so the page does not jump when the ad loads.
// It only appears once an ad unit id is configured (VITE_ADSENSE_SLOT_<NAME> in Frontend/.env);
// until then Auto ads (index.html) place ads on their own and this renders nothing.
// Never put one of these next to a game: AdSense forbids ads where game taps can hit them.

const CLIENT = "ca-pub-6553808631548762";
const SLOTS = {
  games: import.meta.env.VITE_ADSENSE_SLOT_GAMES,
};

export default function AdSlot({ name = "games", className = "" }) {
  const slot = SLOTS[name];
  const ref = useRef(null);

  useEffect(() => {
    if (!slot || !ref.current || ref.current.dataset.adsbygoogleStatus) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      /* blocked by an ad blocker: fine */
    }
  }, [slot]);

  if (!slot) return null;
  return (
    <aside className={`impilo-ad ${className}`} aria-label="Advertisement">
      <span className="impilo-ad-label">Advertisement</span>
      <ins
        ref={ref}
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={CLIENT}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}

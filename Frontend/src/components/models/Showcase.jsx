import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ITEM_LABELS, KIND_LABELS } from "../../services/models";

// The model's showcase: showreel, photos, videos (uploads or YouTube / Vimeo / TikTok / Instagram links) and
// audio (voice-overs, music, interviews: uploads or SoundCloud / Spotify links). Filter by type or by what it is
// (Runway, BTS, Studio…). Photos and videos open full screen.

const tagOf = (it) => [ITEM_LABELS[it.category], it.date].filter(Boolean).join(" · ");

function Player({ item, autoPlay = false }) {
  if (item.embed) {
    const src = item.embed.src + (autoPlay && item.embed.provider === "youtube" ? "?autoplay=1&rel=0" : item.embed.provider === "youtube" ? "?rel=0" : "");
    return (
      <div className={`imd-embed is-${item.kind} is-${item.embed.provider}${item.embed.tall ? " is-tall" : ""}`}>
        <iframe src={src} title={item.title || "IMPILO media"} loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; clipboard-write" allowFullScreen />
      </div>
    );
  }
  if (item.kind === "video") return <video className="imd-video" src={item.url} poster={item.poster || undefined} controls playsInline autoPlay={autoPlay} preload="metadata" />;
  if (item.kind === "audio") return <audio className="imd-audio-el" src={item.url} controls preload="metadata" />;
  return <img src={item.url} alt={item.alt || item.title || ""} />;
}

function Thumb({ item }) {
  if (item.kind === "image") return <img src={item.url} alt={item.alt || item.title || ""} loading="lazy" />;
  if (item.poster) return <img src={item.poster} alt={item.title || ""} loading="lazy" />;
  if (!item.embed) return <video src={`${item.url}#t=0.5`} muted playsInline preload="metadata" />;
  return <span className={`imd-thumb-blank is-${item.embed.provider}`}>{item.embed.provider}</span>;
}

function Lightbox({ items, index, onClose, onMove }) {
  useEffect(() => {
    if (index === null) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onMove(1);
      if (e.key === "ArrowLeft") onMove(-1);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [index, onClose, onMove]);
  if (index === null || !items[index]) return null;
  const it = items[index];
  return (
    <div className="imd-lightbox" role="dialog" aria-modal="true" aria-label={KIND_LABELS[it.kind]}>
      <button type="button" className="imd-lb-close" onClick={onClose} aria-label="Close">×</button>
      <button type="button" className="imd-lb-nav is-prev" onClick={() => onMove(-1)} aria-label="Previous">‹</button>
      <figure className={`is-${it.kind}`}>
        <div className="imd-lb-media"><Player key={it.url} item={it} autoPlay /></div>
        <figcaption>
          <div>
            {tagOf(it) && <small>{tagOf(it)}</small>}
            {it.title && <strong>{it.title}</strong>}
            {it.caption && <p>{it.caption}</p>}
            {it.credit && <em>© {it.credit}</em>}
          </div>
          <span>{index + 1} / {items.length}</span>
        </figcaption>
      </figure>
      <button type="button" className="imd-lb-nav is-next" onClick={() => onMove(1)} aria-label="Next">›</button>
    </div>
  );
}

export default function Showcase({ items, name }) {
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(null);

  const reel = useMemo(() => items.find((x) => x.kind === "video" && x.category === "showreel"), [items]);
  const rest = useMemo(() => items.filter((x) => x !== reel), [items, reel]);
  const counts = useMemo(() => {
    const c = { image: 0, video: 0, audio: 0 };
    rest.forEach((x) => { c[x.kind] += 1; });
    return c;
  }, [rest]);
  const cats = useMemo(() => [...new Set(rest.map((x) => x.category).filter(Boolean))], [rest]);
  const shown = rest.filter((x) => filter === "all" || x.kind === filter || x.category === filter);
  const visual = shown.filter((x) => x.kind !== "audio");
  const audio = shown.filter((x) => x.kind === "audio");

  const move = useCallback((d) => setOpen((i) => (i === null ? i : (i + d + visual.length) % visual.length)), [visual.length]);
  const close = useCallback(() => setOpen(null), []);

  const summary = [
    counts.image && `${counts.image} photo${counts.image > 1 ? "s" : ""}`,
    (counts.video + (reel ? 1 : 0)) && `${counts.video + (reel ? 1 : 0)} video${counts.video + (reel ? 1 : 0) > 1 ? "s" : ""}`,
    counts.audio && `${counts.audio} audio`,
  ].filter(Boolean).join(" · ");

  const kinds = ["image", "video", "audio"].filter((k) => counts[k]);
  const showFilters = kinds.length > 1 || cats.length > 1;

  return (
    <section id="portfolio" className="imd-section imd-portfolio">
      <header className="imd-head">
        <span className="imd-kicker">THE SHOWCASE</span>
        <h2>Portfolio</h2>
        <p>{summary}</p>
      </header>

      {reel && (
        <div className="imd-reel">
          <Player item={reel} />
          <div className="imd-reel-cap">
            <small>SHOWREEL</small>
            <strong>{reel.title || `${name}: showreel`}</strong>
            {reel.caption && <p>{reel.caption}</p>}
          </div>
        </div>
      )}

      {showFilters && (
        <div className="imd-filter is-portfolio" role="group" aria-label="Filter the portfolio">
          <button type="button" className={filter === "all" ? "is-on" : ""} onClick={() => setFilter("all")}>All</button>
          {kinds.length > 1 && kinds.map((k) => (
            <button key={k} type="button" className={filter === k ? "is-on" : ""} onClick={() => setFilter(k)}>{k === "audio" ? "Audio" : `${KIND_LABELS[k]}s`}</button>
          ))}
          {cats.map((c) => (
            <button key={c} type="button" className={filter === c ? "is-on" : ""} onClick={() => setFilter(c)}>{ITEM_LABELS[c]}</button>
          ))}
        </div>
      )}

      {visual.length > 0 && (
        <div className="imd-grid">
          {visual.map((it, i) => (
            <button key={it.url + i} type="button" className={`imd-tile is-${it.kind}`} onClick={() => setOpen(i)}
              aria-label={`${KIND_LABELS[it.kind]}${it.title ? `: ${it.title}` : ""}`}>
              <Thumb item={it} />
              {it.kind === "video" && <span className="imd-play" aria-hidden="true">▶</span>}
              {(it.title || it.category) && (
                <span className="imd-tile-cap">
                  {it.category && <small>{ITEM_LABELS[it.category]}</small>}
                  {it.title && <strong>{it.title}</strong>}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {audio.length > 0 && (
        <div className="imd-listen">
          <h3><span className="imd-kicker">LISTEN</span></h3>
          {audio.map((it, i) => (
            <article key={it.url + i} className="imd-audio">
              <div className="imd-audio-head">
                <span className="imd-audio-icon" aria-hidden="true">♪</span>
                <div>
                  {tagOf(it) && <small>{tagOf(it)}</small>}
                  <strong>{it.title || `${name}: ${ITEM_LABELS[it.category] || "audio"}`}</strong>
                  {it.caption && <p>{it.caption}</p>}
                  {it.credit && <em>© {it.credit}</em>}
                </div>
              </div>
              <Player item={it} />
            </article>
          ))}
        </div>
      )}

      <Lightbox items={visual} index={open} onClose={close} onMove={move} />
    </section>
  );
}

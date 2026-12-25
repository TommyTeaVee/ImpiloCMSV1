import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ITEM_LABELS, KIND_LABELS, PROVIDER_LABELS, SOCIAL_PROVIDERS } from "../../services/models";
import SocialEmbed from "./SocialEmbed.jsx";

// The model's showcase, styled as a private gallery: gilded frames on black velvet, gold-foil titles,
// ribbons and brass plaques. Sections: Showreel · The Gallery (photos + videos) · On Social · Listen.

const tagOf = (it) => [ITEM_LABELS[it.category], it.date].filter(Boolean).join(" · ");
const isSocial = (it) => it.kind === "social" || SOCIAL_PROVIDERS.includes(it.embed?.provider);

function Ornament() {
  return (
    <svg className="imd-ornament" viewBox="0 0 220 20" aria-hidden="true">
      <path d="M0 10h86M134 10h86" stroke="currentColor" strokeWidth="1" />
      <path d="M110 2l8 8-8 8-8-8z" fill="currentColor" />
      <circle cx="92" cy="10" r="2.2" fill="currentColor" /><circle cx="128" cy="10" r="2.2" fill="currentColor" />
    </svg>
  );
}

function Banner({ children }) {
  return <div className="imd-banner"><span>{children}</span></div>;
}

function Player({ item, autoPlay = false }) {
  if (item.embed?.src && !isSocial(item)) {
    const yt = item.embed.provider === "youtube";
    const src = item.embed.src + (yt ? `?rel=0&modestbranding=1${autoPlay ? "&autoplay=1" : ""}` : "");
    return (
      <div className={`imd-embed is-${item.kind} is-${item.embed.provider}${item.embed.tall ? " is-tall" : ""}`}>
        <iframe src={src} title={item.title || "IMPILO media"} loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; clipboard-write" allowFullScreen />
      </div>
    );
  }
  if (item.kind === "video") return <video className="imd-video" src={item.url} poster={item.poster || undefined} controls playsInline autoPlay={autoPlay} preload="metadata" />;
  return <img src={item.url} alt={item.alt || item.title || ""} />;
}

function Thumb({ item }) {
  if (item.kind === "image") return <img src={item.url} alt={item.alt || item.title || ""} loading="lazy" />;
  if (item.poster) return <img src={item.poster} alt={item.title || ""} loading="lazy" />;
  if (!item.embed) return <video src={`${item.url}#t=0.5`} muted playsInline preload="metadata" />;
  return <span className="imd-thumb-blank">{PROVIDER_LABELS[item.embed.provider] || "Video"}</span>;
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
    <div className="imd-lightbox imd-royal-lb" role="dialog" aria-modal="true" aria-label={KIND_LABELS[it.kind]}>
      <button type="button" className="imd-lb-close" onClick={onClose} aria-label="Close">×</button>
      <button type="button" className="imd-lb-nav is-prev" onClick={() => onMove(-1)} aria-label="Previous">‹</button>
      <figure className={`is-${it.kind}`}>
        <div className="imd-lb-frame"><Player key={it.url} item={it} autoPlay /></div>
        <figcaption className="imd-plaque is-wide">
          {tagOf(it) && <small>{tagOf(it)}</small>}
          {it.title && <strong>{it.title}</strong>}
          {it.caption && <p>{it.caption}</p>}
          {it.credit && <em>© {it.credit}</em>}
          <span className="imd-lb-count">{index + 1} / {items.length}</span>
        </figcaption>
      </figure>
      <button type="button" className="imd-lb-nav is-next" onClick={() => onMove(1)} aria-label="Next">›</button>
    </div>
  );
}

function Track({ item, name }) {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const embedded = Boolean(item.embed?.src);
  return (
    <article className={`imd-track${playing ? " is-playing" : ""}`}>
      <div className="imd-vinyl" aria-hidden="true"><span>IMPILO</span></div>
      <div className="imd-track-body">
        {tagOf(item) && <small>{tagOf(item)}</small>}
        <strong>{item.title || `${name}: ${ITEM_LABELS[item.category] || "audio"}`}</strong>
        {item.caption && <p>{item.caption}</p>}
        {item.credit && <em>© {item.credit}</em>}
        {embedded ? (
          <div className={`imd-embed is-audio is-${item.embed.provider}`}>
            <iframe src={item.embed.src} title={item.title || "Audio"} loading="lazy" allow="autoplay; encrypted-media" />
          </div>
        ) : (
          <audio ref={ref} className="imd-audio-el" src={item.url} controls preload="metadata"
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
        )}
      </div>
    </article>
  );
}

// The gallery's display fonts, loaded on model pages only
function useRoyalFonts() {
  useEffect(() => {
    if (document.getElementById("imd-royal-fonts")) return;
    const l = document.createElement("link");
    l.id = "imd-royal-fonts";
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700;900&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&display=swap";
    document.head.appendChild(l);
  }, []);
}

const fmt = (n) => (n === null || n === undefined ? "—" : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K` : String(n));

// Instagram media kit: the numbers (refreshed nightly) and the latest photos, each linking to the post.
// Models with two accounts (e.g. modelling + styling/makeup) get their combined reach and a switch between them.
function InstagramKit({ ig, name }) {
  const accounts = ig.accounts?.length ? ig.accounts : [ig];
  const [which, setWhich] = useState(0);
  const a = accounts[Math.min(which, accounts.length - 1)];
  const stats = [
    ...(accounts.length > 1 ? [["Combined reach", fmt(ig.totalFollowers)]] : []),
    ["Followers", fmt(a.followers)], ["Posts", fmt(a.posts)], ["Avg. likes", fmt(a.avgLikes)],
    ["Engagement", a.engagement === null || a.engagement === undefined ? "—" : `${a.engagement}%`],
  ];
  return (
    <>
      <div className="imd-chapter"><Ornament /><h3 className="imd-foil">On Instagram</h3></div>
      <div className="imd-igkit">
        {accounts.length > 1 && (
          <div className="imd-royal-filter is-ig" role="tablist" aria-label="Instagram accounts">
            {accounts.map((x, i) => (
              <button key={x.username} type="button" role="tab" aria-selected={i === which} className={i === which ? "is-on" : ""} onClick={() => setWhich(i)}>
                {x.label || (i ? "Second account" : "Model")} · @{x.username}
              </button>
            ))}
          </div>
        )}
        <a className="imd-igkit-profile" href={`https://instagram.com/${a.username}`} target="_blank" rel="noopener noreferrer">
          <span className="imd-igkit-ring">{a.avatar ? <img src={a.avatar} alt={name} /> : null}</span>
          <span><strong>@{a.username}</strong>{a.bio && <small>{a.bio}</small>}</span>
        </a>
        <dl className={`imd-igkit-stats${stats.length > 4 ? " is-five" : ""}`}>
          {stats.map(([k, v]) => <div key={k} className="imd-medal-stat"><dd>{v}</dd><dt>{k}</dt></div>)}
        </dl>
        {a.media.length > 0 && (
          <div className="imd-igkit-grid">
            {a.media.map((m) => (
              <a key={m.id} href={m.permalink} target="_blank" rel="noopener noreferrer" className="imd-gilt is-ig" aria-label={`Open the Instagram post${m.caption ? `: ${m.caption.slice(0, 60)}` : ""}`}>
                <span className="imd-gilt-inner">
                  <img src={m.image} alt="" loading="lazy" />
                  <span className="imd-glint" aria-hidden="true" />
                  {m.type !== "photo" && <span className="imd-igkit-type">{m.type === "album" ? "▤" : "▶"}</span>}
                  {m.likes !== null && m.likes !== undefined && <span className="imd-igkit-likes">♥ {fmt(m.likes)}</span>}
                </span>
              </a>
            ))}
          </div>
        )}
        <p className="imd-igkit-note">Live from Instagram{a.syncedAt ? ` · updated ${new Date(a.syncedAt).toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric" })}` : ""}</p>
      </div>
    </>
  );
}

export default function Showcase({ items, name, theme = "royal", instagram = null }) {
  useRoyalFonts();
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(null);

  const reel = useMemo(() => items.find((x) => x.kind === "video" && x.category === "showreel" && !isSocial(x)), [items]);
  const rest = useMemo(() => items.filter((x) => x !== reel), [items, reel]);
  const social = useMemo(() => rest.filter(isSocial), [rest]);
  const audio = useMemo(() => rest.filter((x) => x.kind === "audio"), [rest]);
  const gallery = useMemo(() => rest.filter((x) => !isSocial(x) && x.kind !== "audio"), [rest]);
  const cats = useMemo(() => [...new Set(gallery.map((x) => x.category).filter(Boolean))], [gallery]);
  const hasVideo = gallery.some((x) => x.kind === "video");
  const visual = gallery.filter((x) => filter === "all" || x.kind === filter || x.category === filter);

  const move = useCallback((d) => setOpen((i) => (i === null ? i : (i + d + visual.length) % visual.length)), [visual.length]);
  const close = useCallback(() => setOpen(null), []);

  const nPhotos = gallery.filter((x) => x.kind === "image").length;
  const nVideos = gallery.filter((x) => x.kind === "video").length + (reel ? 1 : 0);
  const summary = [
    (instagram?.totalFollowers || instagram?.followers) && `${fmt(instagram.totalFollowers || instagram.followers)} on Instagram`,
    nPhotos && `${nPhotos} photograph${nPhotos > 1 ? "s" : ""}`,
    nVideos && `${nVideos} film${nVideos > 1 ? "s" : ""}`,
    social.length && `${social.length} social post${social.length > 1 ? "s" : ""}`,
    audio.length && `${audio.length} recording${audio.length > 1 ? "s" : ""}`,
  ].filter(Boolean).join("  ·  ");

  return (
    <section id="portfolio" className="imd-royal" data-theme={theme}>
      <div className="imd-royal-inner">
        <header className="imd-royal-head">
          <Ornament />
          <span className="imd-royal-kicker">IMPILO MODELS PRESENTS</span>
          <h2 className="imd-foil">The Portfolio</h2>
          <p className="imd-royal-name">{name}</p>
          {summary && <Banner>{summary}</Banner>}
        </header>

        {reel && (
          <div className="imd-reel-stage">
            <span className="imd-sash">SHOWREEL</span>
            <div className="imd-gilt is-reel"><div className="imd-gilt-inner"><Player item={reel} /></div></div>
            <div className="imd-plaque is-center">
              <strong>{reel.title || `${name}: Showreel`}</strong>
              {reel.caption && <p>{reel.caption}</p>}
              {reel.credit && <em>© {reel.credit}</em>}
            </div>
          </div>
        )}

        {gallery.length > 0 && (
          <>
            <div className="imd-chapter"><Ornament /><h3 className="imd-foil">The Gallery</h3></div>
            {(cats.length > 1 || hasVideo) && (
              <div className="imd-royal-filter" role="group" aria-label="Filter the gallery">
                <button type="button" className={filter === "all" ? "is-on" : ""} onClick={() => setFilter("all")}>All</button>
                {hasVideo && nPhotos > 0 && <button type="button" className={filter === "image" ? "is-on" : ""} onClick={() => setFilter("image")}>Photographs</button>}
                {hasVideo && nPhotos > 0 && <button type="button" className={filter === "video" ? "is-on" : ""} onClick={() => setFilter("video")}>Films</button>}
                {cats.map((c) => <button key={c} type="button" className={filter === c ? "is-on" : ""} onClick={() => setFilter(c)}>{ITEM_LABELS[c]}</button>)}
              </div>
            )}
            <div className="imd-salon">
              {visual.map((it, i) => (
                <figure key={it.url + i} className={`imd-piece is-${it.kind}${i % 7 === 0 ? " is-hero" : ""}`}>
                  <button type="button" className="imd-gilt" onClick={() => setOpen(i)} aria-label={`Open ${KIND_LABELS[it.kind].toLowerCase()}${it.title ? `: ${it.title}` : ""}`}>
                    <span className="imd-gilt-inner">
                      <Thumb item={it} />
                      <span className="imd-glint" aria-hidden="true" />
                      {it.kind === "video" && <span className="imd-medallion" aria-hidden="true"><i /></span>}
                    </span>
                    {it.category && <span className="imd-corner-ribbon"><span>{ITEM_LABELS[it.category]}</span></span>}
                  </button>
                  {(it.title || it.date) && (
                    <figcaption className="imd-plaque">
                      {it.title && <strong>{it.title}</strong>}
                      {it.date && <small>{it.date}</small>}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          </>
        )}

        {social.length > 0 && (
          <>
            <div className="imd-chapter"><Ornament /><h3 className="imd-foil">On Social</h3></div>
            <div className="imd-social-wall">
              {social.map((it, i) => (
                <figure key={it.url + i} className="imd-social-piece">
                  <div className="imd-gilt is-phone"><div className="imd-gilt-inner"><SocialEmbed item={it} /></div></div>
                  <figcaption className="imd-plaque is-center">
                    <small>{[PROVIDER_LABELS[it.embed?.provider], ITEM_LABELS[it.category], it.date].filter(Boolean).join(" · ")}</small>
                    {it.title && <strong>{it.title}</strong>}
                    {it.caption && <p>{it.caption}</p>}
                  </figcaption>
                </figure>
              ))}
            </div>
          </>
        )}

        {instagram && <InstagramKit ig={instagram} name={name} />}

        {audio.length > 0 && (
          <>
            <div className="imd-chapter"><Ornament /><h3 className="imd-foil">Listen</h3></div>
            <div className="imd-tracks">{audio.map((it, i) => <Track key={it.url + i} item={it} name={name} />)}</div>
          </>
        )}
      </div>

      <Lightbox items={visual} index={open} onClose={close} onMove={move} />
    </section>
  );
}

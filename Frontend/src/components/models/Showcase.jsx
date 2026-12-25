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

// The portfolio's rooms. A room only opens when it has something to show: media AND a caption or a
// "what it is" (category). Uncategorised, uncaptioned pieces hang in The Gallery.
const ROOMS = [
  { id: "events", label: "Runway & Events", title: "Runway & Events", cats: ["runway", "event", "pageant"], exhibit: true },
  { id: "work", label: "Previous Work", title: "Previous Work", cats: ["campaign", "editorial", "interview", "other"], exhibit: true },
  { id: "studio", label: "Studio", title: "In the Studio", cats: ["studio"] },
  { id: "bts", label: "Behind the Scenes", title: "Behind the Scenes", cats: ["bts"] },
  { id: "gallery", label: "The Gallery", title: "The Gallery" },
  { id: "social", label: "On Social", title: "On Social" },
  { id: "instagram", label: "On Instagram", title: "On Instagram" },
  { id: "listen", label: "Voice & Music", title: "Listen" },
];
const described = (x) => Boolean(x.url && (String(x.caption || "").trim() || x.category || String(x.title || "").trim()));

// Pieces from the same event or job (same title) hang together as one exhibit, newest first
function exhibitsOf(list) {
  const groups = new Map();
  list.forEach((it) => {
    const key = String(it.title || "").trim().toLowerCase() || `__${it.url}`;
    if (!groups.has(key)) groups.set(key, { title: it.title || "", date: it.date || "", category: it.category, caption: "", credit: "", items: [] });
    const g = groups.get(key);
    g.items.push(it);
    if (!g.caption && it.caption) g.caption = it.caption;
    if (!g.credit && it.credit) g.credit = it.credit;
    if (!g.date && it.date) g.date = it.date;
  });
  const when = (d) => { const t = Date.parse(`1 ${d}`) || Date.parse(d); return Number.isFinite(t) ? t : 0; };
  return [...groups.values()].sort((x, y) => when(y.date) - when(x.date));
}

function Piece({ it, i, hero, onOpen }) {
  return (
    <figure className={`imd-piece is-${it.kind}${hero ? " is-hero" : ""}`}>
      <button type="button" className="imd-gilt" onClick={() => onOpen(it)} aria-label={`Open ${KIND_LABELS[it.kind].toLowerCase()}${it.title ? `: ${it.title}` : ""}`}>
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
  );
}

export default function Showcase({ items, name, theme = "royal", instagram = null }) {
  useRoyalFonts();
  const [room, setRoom] = useState(null);
  const [open, setOpen] = useState(null);

  const reel = useMemo(() => items.find((x) => x.kind === "video" && x.category === "showreel" && !isSocial(x)), [items]);
  const rest = useMemo(() => items.filter((x) => x !== reel && x.url), [items, reel]);

  // what goes in each room
  const content = useMemo(() => {
    const visual = rest.filter((x) => !isSocial(x) && x.kind !== "audio");
    const out = {};
    const placed = new Set();
    ROOMS.forEach((r) => {
      if (!r.cats) return;
      out[r.id] = visual.filter((x) => r.cats.includes(x.category) && described(x));
      out[r.id].forEach((x) => placed.add(x));
    });
    out.gallery = visual.filter((x) => !placed.has(x));
    out.social = rest.filter(isSocial);
    out.listen = rest.filter((x) => x.kind === "audio");
    out.instagram = instagram ? [instagram] : [];
    return out;
  }, [rest, instagram]);

  const rooms = ROOMS.filter((r) => (content[r.id] || []).length > 0);
  const current = rooms.find((r) => r.id === room) || rooms[0];
  const visualInRoom = current && !["social", "instagram", "listen"].includes(current.id) ? content[current.id] : [];

  const openItem = useCallback((it) => setOpen(visualInRoom.indexOf(it)), [visualInRoom]);
  const move = useCallback((d) => setOpen((i) => (i === null ? i : (i + d + visualInRoom.length) % visualInRoom.length)), [visualInRoom.length]);
  const close = useCallback(() => setOpen(null), []);

  const all = rest.filter((x) => !isSocial(x) && x.kind !== "audio");
  const nPhotos = all.filter((x) => x.kind === "image").length;
  const nVideos = all.filter((x) => x.kind === "video").length + (reel ? 1 : 0);
  const nEvents = exhibitsOf(content.events || []).length;
  const summary = [
    (instagram?.totalFollowers || instagram?.followers) && `${fmt(instagram.totalFollowers || instagram.followers)} on Instagram`,
    nEvents && `${nEvents} show${nEvents > 1 ? "s" : ""} & event${nEvents > 1 ? "s" : ""}`,
    nPhotos && `${nPhotos} photograph${nPhotos > 1 ? "s" : ""}`,
    nVideos && `${nVideos} film${nVideos > 1 ? "s" : ""}`,
    content.listen.length && `${content.listen.length} recording${content.listen.length > 1 ? "s" : ""}`,
  ].filter(Boolean).join("  ·  ");

  const pick = (id) => { setRoom(id); setOpen(null); };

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

        {rooms.length > 1 && (
          <nav className="imd-rooms" role="tablist" aria-label="Portfolio sections">
            {rooms.map((r) => (
              <button key={r.id} type="button" role="tab" aria-selected={current?.id === r.id} className={current?.id === r.id ? "is-on" : ""} onClick={() => pick(r.id)}>
                <span>{r.label}</span>
                <small>{r.id === "instagram" ? `@${instagram.username}` : r.exhibit ? `${exhibitsOf(content[r.id]).length}` : content[r.id].length}</small>
              </button>
            ))}
          </nav>
        )}

        {current && (
          <div className={`imd-room is-${current.id}`} role="tabpanel" key={current.id}>
            {current.id !== "instagram" && <div className="imd-chapter"><Ornament /><h3 className="imd-foil">{current.title}</h3></div>}

            {current.exhibit && (
              <div className="imd-exhibits">
                {exhibitsOf(content[current.id]).map((g, gi) => (
                  <article key={g.title + gi} className="imd-exhibit">
                    <header className="imd-exhibit-head">
                      <span className="imd-exhibit-num">{String(gi + 1).padStart(2, "0")}</span>
                      <div>
                        <small>{[ITEM_LABELS[g.category], g.date].filter(Boolean).join(" · ")}</small>
                        {g.title && <h4>{g.title}</h4>}
                        {g.caption && <p>{g.caption}</p>}
                        {g.credit && <em>© {g.credit}</em>}
                      </div>
                    </header>
                    <div className={`imd-salon is-exhibit is-${Math.min(g.items.length, 4)}`}>
                      {g.items.map((it, i) => <Piece key={it.url + i} it={{ ...it, title: g.items.length > 1 ? "" : it.title, date: g.items.length > 1 ? "" : it.date, category: i === 0 ? it.category : "" }} i={i} hero={i === 0 && g.items.length > 2} onOpen={() => openItem(it)} />)}
                    </div>
                  </article>
                ))}
              </div>
            )}

            {!current.exhibit && ["studio", "bts", "gallery"].includes(current.id) && (
              <div className="imd-salon">
                {content[current.id].map((it, i) => <Piece key={it.url + i} it={it} i={i} hero={i % 7 === 0} onOpen={openItem} />)}
              </div>
            )}

            {current.id === "social" && (
              <div className="imd-social-wall">
                {content.social.map((it, i) => (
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
            )}

            {current.id === "instagram" && <InstagramKit ig={instagram} name={name} />}

            {current.id === "listen" && <div className="imd-tracks">{content.listen.map((it, i) => <Track key={it.url + i} item={it} name={name} />)}</div>}
          </div>
        )}
      </div>

      <Lightbox items={visualInRoom} index={open} onClose={close} onMove={move} />
    </section>
  );
}

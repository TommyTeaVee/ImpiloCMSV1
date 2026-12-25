import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useInitialData } from "../initialData";
import LayoutFlow from "../components/editorial/LayoutFlow";
import SocialLinks from "../components/models/SocialLinks.jsx";
import { getModel, getModels, firstName, bookingLinks, CATEGORY_LABELS } from "../services/models";
import NotFound from "./NotFound";

// impilomag.co.za/models/:slug — a model's own page, built to market them:
//   1. Cover      magazine cover with the model's photo, name and cover lines
//   2. Editorial  their story (the Model Editorial article)
//   3. Portfolio  every photo, full screen on tap
//   4. Book       comp card (stats), booking by email / WhatsApp / form, socials, printable comp card
// Content: the model's article + CMS → Models → Profile.

const BOOK_HEADINGS = /^(gallery|portfolio|book|booking|book\s*&\s*follow|follow|contact)\b/i;

// The story: text, quotes and the first two photos (hero + portrait). The rest of the photos live in the
// Portfolio, and the "Gallery" / "Book & Follow" sections are replaced by this page's own sections.
function editorialBlocks(blocks) {
  const out = [];
  let images = 0;
  let skipping = false;
  for (const b of blocks || []) {
    const type = String(b.type || "").toUpperCase();
    const role = b?.content?.editorialLayout?.role;
    const text = String(b?.content?.text || "").trim();
    if (["eyebrow", "title", "deck"].includes(role)) continue; // already on the cover
    if (type === "HEADING" && role !== "title") {
      skipping = BOOK_HEADINGS.test(text);
      if (skipping) continue;
    }
    if (skipping) continue;
    if (type === "IMAGE") {
      images += 1;
      if (images > 2) continue;
    }
    out.push(b);
  }
  return out;
}

function Lightbox({ photos, index, onClose, onMove }) {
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
  if (index === null) return null;
  const p = photos[index];
  return (
    <div className="imd-lightbox" role="dialog" aria-modal="true" aria-label="Photo">
      <button type="button" className="imd-lb-close" onClick={onClose} aria-label="Close">×</button>
      <button type="button" className="imd-lb-nav is-prev" onClick={() => onMove(-1)} aria-label="Previous photo">‹</button>
      <figure>
        <img src={p.url} alt={p.alt || ""} />
        <figcaption>{p.caption || ""}<span>{index + 1} / {photos.length}</span></figcaption>
      </figure>
      <button type="button" className="imd-lb-nav is-next" onClick={() => onMove(1)} aria-label="Next photo">›</button>
    </div>
  );
}

export default function ModelPage() {
  const { slug } = useParams();
  const initial = useInitialData(`model:${slug}`);
  const [model, setModel] = useState(initial || null);
  const [missing, setMissing] = useState(false);
  const [others, setOthers] = useState([]);
  const [lightbox, setLightbox] = useState(null);

  useEffect(() => {
    let alive = true;
    if (!initial || initial.slug !== slug) {
      setModel(null);
      getModel(slug).then((m) => alive && setModel(m)).catch((err) => alive && err?.response?.status === 404 && setMissing(true));
    }
    getModels().then((list) => alive && setOthers(list.filter((m) => m.slug !== slug).slice(0, 4))).catch(() => {});
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    if (model && typeof document !== "undefined") document.title = `${model.name}: Impilo Models`;
  }, [model]);

  const story = useMemo(() => editorialBlocks(model?.blocks), [model]);
  const move = useCallback((d) => setLightbox((i) => (i === null ? i : (i + d + model.photos.length) % model.photos.length)), [model]);
  const close = useCallback(() => setLightbox(null), []);

  if (missing) return <NotFound />;
  if (!model) return <main className="imd imd-loading"><p>Loading…</p></main>;

  const p = model.profile;
  const first = firstName(model.name);
  const book = bookingLinks(model);
  const nameParts = model.name.split(/\s+/);
  const year = new Date(model.publishedAt || Date.now()).getFullYear();
  const printPhotos = model.photos.filter((x) => x.url !== p.cover).slice(0, 4);

  return (
    <main className="imd">
      {/* 1. COVER */}
      <section className="imd-cover" style={p.cover ? { backgroundImage: `url("${String(p.cover).replace(/"/g, "%22")}")` } : undefined} aria-label="Cover">
        <div className="imd-cover-top">
          <span className="imd-mast">IMPILO</span>
          <span className="imd-cover-issue">MODELS · {year}</span>
        </div>
        {p.coverLines.length > 0 && (
          <ul className="imd-cover-lines">
            {p.coverLines.map((line) => <li key={line}>{line}</li>)}
          </ul>
        )}
        <div className="imd-cover-bottom">
          <span className="imd-kicker">THE COVER</span>
          <h1>
            {nameParts.length > 1 ? <>{nameParts.slice(0, -1).join(" ")}<br />{nameParts[nameParts.length - 1]}</> : model.name}
          </h1>
          {model.subtitle && <p className="imd-cover-sub">{model.subtitle}</p>}
          {p.location && <p className="imd-cover-loc">{p.location}</p>}
          <div className="imd-cover-cta">
            <a href="#book" className="imd-btn is-gold">Book {first}</a>
            <a href="#portfolio" className="imd-btn is-ghost">Portfolio</a>
            <SocialLinks socials={p.socials} name={model.name} />
          </div>
        </div>
      </section>

      <nav className="imd-tabs" aria-label="On this page">
        <a href="#story">Editorial</a>
        <a href="#portfolio">Portfolio</a>
        <a href="#book">Book</a>
      </nav>

      {/* 2. EDITORIAL */}
      <section id="story" className="imd-section imd-story">
        <header className="imd-head">
          <span className="imd-kicker">THE EDITORIAL</span>
          <h2>{first}'s story</h2>
        </header>
        <LayoutFlow templateId="MODEL_EDITORIAL" blocks={story} />
      </section>

      {/* 3. PORTFOLIO */}
      {model.photos.length > 0 && (
        <section id="portfolio" className="imd-section imd-portfolio">
          <header className="imd-head">
            <span className="imd-kicker">VISUAL PORTFOLIO</span>
            <h2>Portfolio</h2>
            <p>{model.photos.length} photos · tap to view full screen</p>
          </header>
          <div className="imd-grid">
            {model.photos.map((ph, i) => (
              <button key={ph.url + i} type="button" className="imd-tile" onClick={() => setLightbox(i)} aria-label={`Open photo ${i + 1}`}>
                <img src={ph.url} alt={ph.alt || model.name} loading="lazy" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 4. COMP CARD + BOOKING */}
      <section id="book" className="imd-section imd-book">
        <div className="imd-comp">
          <span className="imd-kicker">COMP CARD</span>
          <h2>{model.name}</h2>
          {p.categories.length > 0 && (
            <ul className="imd-chips">{p.categories.map((c) => <li key={c}>{CATEGORY_LABELS[c] || c}</li>)}</ul>
          )}
          {p.stats.length > 0 ? (
            <dl className="imd-stats">
              {p.stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              {p.location && <div><dt>Based in</dt><dd>{p.location}</dd></div>}
            </dl>
          ) : (
            <p className="imd-muted">Measurements and rates on request.</p>
          )}
        </div>
        <div className="imd-booking">
          <span className="imd-kicker">BOOKINGS</span>
          <h2>Book {first}</h2>
          <p>For campaigns, runway, editorials, events and brand work. Booked through Impilo Models.</p>
          <div className="imd-book-buttons">
            {book.whatsapp && <a className="imd-btn is-gold" href={book.whatsapp} target="_blank" rel="noopener noreferrer"><span uk-icon="whatsapp" aria-hidden="true" /> WhatsApp</a>}
            {book.email && <a className="imd-btn is-light" href={book.email}><span uk-icon="mail" aria-hidden="true" /> Email</a>}
            <Link className="imd-btn is-ghost" to={book.form}>Booking form</Link>
            <button type="button" className="imd-btn is-ghost" onClick={() => window.print()}><span uk-icon="download" aria-hidden="true" /> Comp card (PDF)</button>
          </div>
          {book.emailAddress && <p className="imd-muted">{book.emailAddress}</p>}
          <SocialLinks socials={p.socials} name={model.name} variant="pills" />
        </div>
      </section>

      {/* MORE MODELS */}
      {others.length > 0 && (
        <section className="imd-section imd-more">
          <header className="imd-head">
            <span className="imd-kicker">IMPILO MODELS</span>
            <h2>More faces</h2>
          </header>
          <div className="imd-more-grid">
            {others.map((o) => (
              <Link key={o.slug} to={`/models/${o.slug}`} className="imd-card">
                {o.photo && <img src={o.photo} alt={o.name} loading="lazy" />}
                <span><strong>{o.name}</strong><small>{o.subtitle}</small></span>
              </Link>
            ))}
          </div>
          <p className="imd-center"><Link to="/models" className="imd-btn is-ghost">All models</Link></p>
        </section>
      )}

      <div className="imd-bookbar">
        <span>{model.name}</span>
        <a href="#book" className="imd-btn is-gold">Book {first}</a>
      </div>

      <Lightbox photos={model.photos} index={lightbox} onClose={close} onMove={move} />

      {/* printable comp card (Comp card (PDF) button → print → Save as PDF) */}
      <section className="imd-print" aria-hidden="true">
        <div className="imd-print-main">{p.cover && <img src={p.cover} alt="" />}</div>
        <div className="imd-print-side">
          <span className="imd-mast">IMPILO</span><small>MODELS</small>
          <h1>{model.name}</h1>
          {p.categories.length > 0 && <p>{p.categories.map((c) => CATEGORY_LABELS[c] || c).join(" · ")}</p>}
          <dl>{p.stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}{p.location && <div><dt>Based in</dt><dd>{p.location}</dd></div>}</dl>
          <p className="imd-print-book">Bookings: {book.emailAddress}{p.booking.whatsapp ? ` · +${p.booking.whatsapp}` : ""}<br />impilomag.co.za/models/{model.slug}</p>
        </div>
        <div className="imd-print-row">{printPhotos.map((x) => <img key={x.url} src={x.url} alt="" />)}</div>
      </section>
    </main>
  );
}

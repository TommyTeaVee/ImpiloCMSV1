import React, { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useInitialData } from "../initialData";
import LayoutFlow from "../components/editorial/LayoutFlow";
import SocialLinks from "../components/models/SocialLinks.jsx";
import Showcase from "../components/models/Showcase.jsx";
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

export default function ModelPage() {
  const { slug } = useParams();
  const initial = useInitialData(`model:${slug}`);
  const [model, setModel] = useState(initial || null);
  const [missing, setMissing] = useState(false);
  const [others, setOthers] = useState([]);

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

  if (missing) return <NotFound />;
  if (!model) return <main className="imd imd-loading"><p>Loading…</p></main>;
  return <ModelView model={model} others={others} />;
}

// The page itself (also used by the CMS preview)
export function ModelView({ model, others = [] }) {
  const story = useMemo(() => editorialBlocks(model?.blocks), [model]);
  const p = model.profile;
  const first = firstName(model.name);
  const inHouse = p.representation === "inhouse";
  const book = bookingLinks(model);
  const agency = p.agency || {};
  const agencyHref = !inHouse && (agency.url || (agency.email ? `mailto:${agency.email}?subject=${encodeURIComponent(`Enquiry: ${model.name}`)}` : ""));
  const contactLabel = agency.name ? `Contact ${agency.name}` : "Contact their agency";
  // Featured models: their own Instagram is the way to reach them (profile + direct message)
  const igUrl = p.socials?.instagram || "";
  const igHandle = (igUrl.match(/instagram\.com\/([A-Za-z0-9._]+)/i) || [])[1] || "";
  const igDm = igHandle ? `https://ig.me/m/${igHandle}` : "";
  const nameParts = model.name.split(/\s+/);
  const year = new Date(model.publishedAt || Date.now()).getFullYear();
  const printPhotos = model.photos.filter((x) => x.kind === "image" && x.url !== p.cover).slice(0, 4);

  return (
    <main className={`imd is-${inHouse ? "inhouse" : "featured"}`}>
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
          <span className="imd-kicker">{inHouse ? "THE COVER · AN IMPILO MODEL" : "THE COVER · FEATURED BY IMPILO"}</span>
          <h1>
            {nameParts.length > 1 ? <>{nameParts.slice(0, -1).join(" ")}<br />{nameParts[nameParts.length - 1]}</> : model.name}
          </h1>
          {model.subtitle && <p className="imd-cover-sub">{model.subtitle}</p>}
          {p.location && <p className="imd-cover-loc">{p.location}</p>}
          <div className="imd-cover-cta">
            {inHouse
              ? <a href="#book" className="imd-btn is-gold">Book {first}</a>
              : <a href="#portfolio" className="imd-btn is-gold">View the portfolio</a>}
            {inHouse ? <a href="#portfolio" className="imd-btn is-ghost">Portfolio</a> : <a href="#book" className="imd-btn is-ghost">Representation</a>}
            {!inHouse && igHandle && (
              <a href={igUrl} className="imd-btn is-ig" target="_blank" rel="noopener noreferrer"><span uk-icon="instagram" aria-hidden="true" /> @{igHandle}</a>
            )}
            <SocialLinks socials={p.socials} name={model.name} />
          </div>
        </div>
      </section>

      <nav className="imd-tabs" aria-label="On this page">
        <a href="#story">Editorial</a>
        <a href="#portfolio">Portfolio</a>
        <a href="#book">{inHouse ? "Book" : "Representation"}</a>
      </nav>

      {/* 2. EDITORIAL */}
      <section id="story" className="imd-section imd-story">
        <header className="imd-head">
          <span className="imd-kicker">THE EDITORIAL</span>
          <h2>{first}'s story</h2>
        </header>
        <LayoutFlow templateId="MODEL_EDITORIAL" blocks={story} />
      </section>

      {/* 3. PORTFOLIO (showcase: photos, videos, audio) */}
      {(model.photos.length > 0 || model.instagram) && <Showcase items={model.photos} name={model.name} theme={p.theme} instagram={model.instagram} />}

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
        {inHouse ? (
          <div className="imd-booking">
            <span className="imd-kicker">BOOKINGS · AN IMPILO MODEL</span>
            <h2>Book {first}</h2>
            <p>For campaigns, runway, editorials, events and brand work. {first} is an Impilo in-house model, booked directly through Impilo Models.</p>
            <div className="imd-book-buttons">
              {book.whatsapp && <a className="imd-btn is-gold" href={book.whatsapp} target="_blank" rel="noopener noreferrer"><span uk-icon="whatsapp" aria-hidden="true" /> WhatsApp</a>}
              {book.email && <a className="imd-btn is-light" href={book.email}><span uk-icon="mail" aria-hidden="true" /> Email</a>}
              <Link className="imd-btn is-ghost" to={book.form}>Booking form</Link>
              <button type="button" className="imd-btn is-ghost" onClick={() => window.print()}><span uk-icon="download" aria-hidden="true" /> Comp card (PDF)</button>
            </div>
            {book.emailAddress && <p className="imd-muted">{book.emailAddress}</p>}
            <SocialLinks socials={p.socials} name={model.name} variant="pills" />
          </div>
        ) : (
          <div className="imd-booking is-featured">
            <span className="imd-kicker">REPRESENTATION</span>
            <h2>{agency.name ? <>Represented by<br />{agency.name}</> : `Booking ${first}`}</h2>
            <p>
              {first} is featured by Impilo Magazine. Impilo does not book {first}: for campaigns, runway and brand work,
              please contact {agency.name || (igHandle ? `${first} directly on Instagram` : `${first}'s agency or management`)}{agency.name || !igHandle ? " directly" : ""}.
            </p>
            <div className="imd-book-buttons">
              {agencyHref && <a className="imd-btn is-gold" href={agencyHref} target={agency.url ? "_blank" : undefined} rel="noopener noreferrer">{contactLabel}{agency.url ? " ↗" : ""}</a>}
              {igHandle && (
                <a className={`imd-btn ${agencyHref ? "is-ig" : "is-gold"}`} href={igDm} target="_blank" rel="noopener noreferrer">
                  <span uk-icon="instagram" aria-hidden="true" /> Message @{igHandle}
                </a>
              )}
              <a className="imd-btn is-ghost" href={`mailto:info@impilomag.co.za?subject=${encodeURIComponent(`Press / editorial: ${model.name}`)}`}>Press &amp; editorial</a>
            </div>
            {(model.instagram?.accounts?.length ? model.instagram.accounts : igHandle ? [{ username: igHandle, avatar: null, label: "" }] : []).map((acc) => (
              <a key={acc.username} className="imd-ig-card" href={`https://instagram.com/${acc.username}`} target="_blank" rel="noopener noreferrer">
                <span className="imd-ig-ring"><img src={acc.avatar || p.cover} alt="" loading="lazy" /></span>
                <span>
                  <strong>@{acc.username}</strong>
                  <small>{acc.label ? `${acc.label} · ` : ""}{acc.followers ? `${acc.followers >= 1000 ? `${(acc.followers / 1000).toFixed(1).replace(/\.0$/, "")}K` : acc.followers} followers · ` : ""}Follow on Instagram ↗</small>
                </span>
              </a>
            ))}
            {!agencyHref && !igHandle && Object.keys(p.socials || {}).length > 0 && <p className="imd-muted">Reach {first} through their official channels:</p>}
            <SocialLinks socials={igHandle ? Object.fromEntries(Object.entries(p.socials || {}).filter(([k]) => k !== "instagram")) : p.socials} name={model.name} variant="pills" />
          </div>
        )}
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

      {(inHouse || agencyHref || igHandle) && (
        <div className="imd-bookbar">
          <span>{model.name}</span>
          {inHouse
            ? <a href="#book" className="imd-btn is-gold">Book {first}</a>
            : agencyHref
              ? <a href="#book" className="imd-btn is-gold">Representation</a>
              : <a href={igUrl} className="imd-btn is-gold" target="_blank" rel="noopener noreferrer">@{igHandle}</a>}
        </div>
      )}


      {/* printable comp card (Comp card (PDF) button → print → Save as PDF) */}
      <section className="imd-print" aria-hidden="true">
        <div className="imd-print-main">{p.cover && <img src={p.cover} alt="" />}</div>
        <div className="imd-print-side">
          <span className="imd-mast">IMPILO</span><small>MODELS</small>
          <h1>{model.name}</h1>
          {p.categories.length > 0 && <p>{p.categories.map((c) => CATEGORY_LABELS[c] || c).join(" · ")}</p>}
          <dl>{p.stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}{p.location && <div><dt>Based in</dt><dd>{p.location}</dd></div>}</dl>
          <p className="imd-print-book">
            {inHouse
              ? <>Bookings: {book.emailAddress}{p.booking?.whatsapp ? ` · +${p.booking.whatsapp}` : ""}</>
              : <>Represented by {agency.name || "their agency"}{agency.email ? ` · ${agency.email}` : ""}{agency.url ? ` · ${agency.url.replace(/^https:\/\//, "")}` : ""}</>}
            <br />impilomag.co.za/models/{model.slug}
          </p>
        </div>
        <div className="imd-print-row">{printPhotos.map((x) => <img key={x.url} src={x.url} alt="" />)}</div>
      </section>
    </main>
  );
}

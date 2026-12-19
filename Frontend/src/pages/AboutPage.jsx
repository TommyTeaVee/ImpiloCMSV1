import { useEffect } from "react";
import { Link } from "react-router-dom";

// /about, and the About page inside each magazine issue (`embedded`).
// Facts only: founded at the UCT GSB Solution Space in Cape Town, founder-led with freelance
// creatives, published by Impilo Digital Media Group. Each section has at most one next step,
// so the page no longer sends readers round in circles.

const CO = "https://co.impilomag.co.za";

const SERVICES = [
  {
    title: "Impilo Magazine",
    text: "Interactive issues you flip through like print, with video, stories and games built in. Free to read on any phone or computer.",
    to: "/",
    cta: "Read the latest issue",
    internal: true,
  },
  {
    title: "Talent Agency",
    text: "Models and creatives apply once and get booked for shoots, runways and campaigns, and featured in the magazine.",
    href: `${CO}/ita.html`,
    cta: "About the agency",
  },
  {
    title: "Runway & Event Coverage",
    text: "Photo, video and written coverage of fashion shows, launches and events, published in the magazine and on social.",
    href: `${CO}/media-production.html`,
    cta: "Media production",
  },
  {
    title: "Live Streaming",
    text: "Multi-camera live streams for shows, launches and conferences, so audiences anywhere can watch as it happens.",
    href: `${CO}/streaming-service.html`,
    cta: "Streaming service",
  },
  {
    title: "The Impilo Catalogue",
    text: "A curated collection of South African brands, designers and creatives featured in the magazine and at our events.",
    href: `${CO}/catalogue.html`,
    cta: "Browse the catalogue",
  },
  {
    title: "Advertising & Partnerships",
    text: "Brand features, sponsored issues and campaigns that reach readers who love fashion, culture and entertainment.",
    href: `${CO}/ads.html`,
    cta: "Advertise with Impilo",
  },
];

const STANDARDS = [
  ["Independent", "We choose stories on their merit. Paid content is always labelled as sponsored or a partnership."],
  ["Accurate", "We check names, facts and quotes before publishing, and correct mistakes openly: tell us at info@impilomag.co.za."],
  ["Consent first", "We publish photos of models and talent only with their permission, and remove them on request."],
  ["Credited", "Photographers, stylists, writers and designers are credited for their work."],
];

const FACTS = [
  ["Founded at", "UCT Graduate School of Business Solution Space, Cape Town"],
  ["Based in", "Cape Town, South Africa"],
  ["Published by", "Impilo Digital Media Group"],
  ["General", "info@impilomag.co.za"],
  ["Advertising", "sales@impilomag.co.za"],
  ["Talent", "agency@impilomag.co.za"],
];

function Mission() {
  return (
    <>
      <span className="impilo-about-kicker">ABOUT IMPILO</span>
      <h1 className="impilo-about-title">
        To create for showbiz what Netflix created for movies.
      </h1>
      <p className="impilo-about-lead">
        Impilo is a South African digital magazine and media house for fashion, culture and entertainment, born at the
        UCT Graduate School of Business Solution Space in Cape Town.
      </p>
    </>
  );
}

export default function About({ embedded = false, title }) {
  useEffect(() => {
    if (!embedded) document.title = "About | Impilo Magazine";
  }, [embedded]);

  // Inside an issue: the short version, with no links back out of the magazine.
  if (embedded) {
    return (
      <section className="impilo-page impilo-page-about impilo-about impilo-about-embedded" aria-label={title || "About Impilo"}>
        <div className="impilo-about-embedded-inner">
          <Mission />
          <p>
            Netflix made films available anywhere, any time, and gave new storytellers a stage. Impilo does the same for
            showbiz: fashion, music, culture and the people behind them, in an interactive magazine you can read, watch
            and play.
          </p>
          <dl className="impilo-about-facts">
            {FACTS.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    );
  }

  return (
    <main className="impilo-about">
      <header className="impilo-about-hero">
        <div className="impilo-about-wrap">
          <Link to="/" className="impilo-about-brand" aria-label="Impilo Magazine home">IMPILO</Link>
          <Mission />
        </div>
      </header>

      <div className="impilo-about-wrap">
        <section className="impilo-about-section impilo-about-story">
          <h2>What we&apos;re building</h2>
          <p>
            Netflix changed film by putting it everywhere at once and giving new storytellers a stage. Showbiz in South
            Africa still mostly lives in print, on scattered social feeds and at events most people never get into.
          </p>
          <p>
            Impilo brings it together: an interactive magazine with stories, video and games, published by a media house
            that also covers runways and events, streams them live, and puts new talent in front of brands. Our aim is
            simple: make South African showbiz something anyone can watch, read and be part of, and help the people in it
            get seen.
          </p>
        </section>

        <section className="impilo-about-section">
          <h2>What Impilo does</h2>
          <ul className="impilo-about-cards">
            {SERVICES.map((s) => (
              <li key={s.title}>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
                {s.internal ? (
                  <Link to={s.to}>{s.cta} →</Link>
                ) : (
                  <a href={s.href}>{s.cta} →</a>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="impilo-about-section impilo-about-split">
          <div>
            <h2>How we work</h2>
            <p>
              Impilo is founder-led. Each issue, shoot and event is made with a network of freelance photographers,
              stylists, writers, videographers and models who join project by project. It keeps us independent and lets
              new talent work on real productions.
            </p>
            <p>
              Want to contribute a story, shoot or idea? Email{" "}
              <a href="mailto:info@impilomag.co.za">info@impilomag.co.za</a>.
            </p>
          </div>
          <dl className="impilo-about-facts">
            {FACTS.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v.includes("@") ? <a href={`mailto:${v}`}>{v}</a> : v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="impilo-about-section">
          <h2>Our editorial standards</h2>
          <ul className="impilo-about-standards">
            {STANDARDS.map(([h, t]) => (
              <li key={h}>
                <strong>{h}</strong>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="impilo-about-cta">
          <h2>Be part of Impilo</h2>
          <p>Read the latest issue, or tell us what you&apos;d like to create together.</p>
          <div>
            <Link to="/" className="primary">Read the latest issue</Link>
            <Link to="/contact" className="secondary">Work with us</Link>
          </div>
        </section>
      </div>
    </main>
  );
}

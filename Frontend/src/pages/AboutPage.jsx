import { useEffect } from "react";
import { Link } from "react-router-dom";

// /about, and the About page inside each magazine issue (`embedded`).
// Facts only: based in Johannesburg, founded at the UCT GSB Solution Space in Cape Town, founder-led with freelance
// creatives, published by Impilo Digital Media Group. Each section has at most one next step,
// so the page no longer sends readers round in circles.

const CO = "https://co.impilomag.co.za";
const STUDIO = "https://studio.impilomag.co.za";

const SERVICES = [
  {
    title: "Impilo Magazine",
    text: "An interactive flipbook magazine with embedded video, clickable ads, stories and games. Free to read on any phone or computer.",
    to: "/",
    cta: "Read the latest issue",
    internal: true,
  },
  {
    title: "Cinematic Advertising & VFX",
    text: "Fashion films, commercials and VFX-driven campaigns that turn brands into visual experiences.",
    href: `${CO}/cinematic.html`,
    cta: "Cinematic media",
  },
  {
    title: "Event Coverage & Live Broadcasting",
    text: "Multi-camera coverage of fashion shows, launches and concerts, produced live in Brevity, our own live studio, and streamed to your channels.",
    href: `${CO}/#streaming`,
    cta: "Coverage and streaming",
  },
  {
    title: "Brevity Live Studio",
    text: "Our browser-based live studio: host a show, record a podcast or bring guests on camera with nothing to install. Free to start; Premium adds planned productions and personal guest invites.",
    href: STUDIO,
    cta: "Open Brevity",
  },
  {
    title: "Exclusive Jozi Fashion Runway",
    text: "Our own Johannesburg runway brand: a showcase for emerging and established designers that mixes fashion, music and film.",
    href: `${CO}/#jozi-fashion`,
    cta: "The runway",
  },
  {
    title: "Impilo Talent Agency",
    text: "Runway, editorial and performance talent, developed with training, professional shoots, portfolios and media exposure.",
    href: `${CO}/ita.html`,
    cta: "About the agency",
  },
  {
    title: "The Impilo Catalogue",
    text: "A curated collection of African brands, designers and creatives featured in the magazine and at our events.",
    href: `${CO}/catalogue.html`,
    cta: "Browse the catalogue",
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
  ["Based in", "Johannesburg, South Africa"],
  ["Address", "24 Landau Terrace, Richmond, Johannesburg, 2092"],
  ["Published by", "Impilo Digital Media Group"],
  ["General", "info@impilomag.co.za"],
  ["Advertising", "sales@impilomag.co.za"],
  ["Talent", "agency@impilomag.co.za"],
];

// One place for the social profiles (the About and Contact pages, and Google's structured data).
export const SOCIAL = [
  ["Instagram", "https://instagram.com/impilomag"],
  ["Facebook", "https://facebook.com/impilomag"],
  ["LinkedIn", "https://www.linkedin.com/company/impilomedia"],
  ["TikTok", "https://tiktok.com/@impilomag"],
  ["YouTube", "https://youtube.com/@impilomag"],
];

function Mission() {
  return (
    <>
      <span className="impilo-about-kicker">ABOUT IMPILO</span>
      <h1 className="impilo-about-title">
        To create for showbiz what Netflix created for movies.
      </h1>
      <p className="impilo-about-lead">
        Impilo is a Johannesburg-based digital magazine and media house for global creators, where visuals, voice and
        performance storytelling meet to elevate culture beyond borders. It was born at the UCT Graduate School of
        Business Solution Space in Cape Town.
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
            showbiz, from Jozi streets to global runways: fashion, music, culture and the people behind them, in a
            magazine you can read, watch and play, with our own runway, live broadcasts and talent agency behind it.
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
            Netflix changed film by putting it everywhere at once and giving new storytellers a stage. Showbiz in Africa
            still mostly lives in print, on scattered social feeds and at events most people never get into.
          </p>
          <p>
            Impilo brings it together, from Jozi streets to global runways: an interactive magazine with stories, video
            and games, cinematic campaigns for brands, our own runway, live broadcasts of shows and events, and a talent
            agency that puts new faces in front of the camera. The aim is simple: make showbiz something anyone can
            watch, read and be part of, and help the people in it get seen.
          </p>
          <p>
            Behind it is <strong>Brevity</strong>, our own browser-based live studio. We use it to produce the events we
            cover, and it is already open to everyone: any creator, brand or venue can{" "}
            <a href={STUDIO}>host a show, record a podcast or bring guests on camera</a> free from a browser, and event
            hosts can book Brevity Premium for planned productions with personal guest invites. That is the
            &quot;Netflix for showbiz&quot; idea in practice: the stage, the cameras and the audience in one place.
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
            <div>
              <dt>Follow</dt>
              <dd className="impilo-about-social">
                {SOCIAL.map(([name, url]) => (
                  <a key={name} href={url} rel="noopener noreferrer" target="_blank">{name}</a>
                ))}
              </dd>
            </div>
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

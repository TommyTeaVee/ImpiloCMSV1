import { useEffect } from "react";
import { Link } from "react-router-dom";

// Shared layout for About, Contact and Privacy.
//
// Two ways to show it:
// - on its own page (/about, /contact, /privacy): UIkit layout, and it sets the browser title.
// - `embedded` inside the magazine (the About page of an issue): it uses the magazine's own page
//   design (eyebrow, big title, gold rule) and does NOT touch the browser title. Before, it renamed
//   every page of the site "About Impilo Magazine", and Matomo recorded every page view under it.
export default function StaticPage({ title, updated, embedded = false, eyebrow = "THE MAGAZINE", children }) {
  useEffect(() => {
    if (!embedded) document.title = `${title} | Impilo Magazine`;
  }, [title, embedded]);

  if (embedded) {
    return (
      <section className="impilo-page impilo-page-about impilo-magazine-editorial-page">
        <div className="impilo-magazine-section-inner">
          <span className="impilo-magazine-eyebrow">{eyebrow}</span>
          <h1 className="impilo-magazine-section-title">{title}</h1>
          <div className="impilo-magazine-gold-rule" />
          <div className="impilo-magazine-about-body">{children}</div>
        </div>
      </section>
    );
  }

  return (
    <main className="impilo-about impilo-static">
      <header className="impilo-about-hero impilo-static-hero">
        <div className="impilo-about-wrap">
          <Link to="/" className="impilo-about-brand" aria-label="Impilo Magazine home">IMPILO</Link>
          <span className="impilo-about-kicker">{eyebrow}</span>
          <h1 className="impilo-about-title impilo-static-title">{title}</h1>
          {updated && <p className="impilo-about-lead">Last updated: {updated}</p>}
        </div>
      </header>
      <div className="impilo-about-wrap">
        <div className="impilo-static-body">{children}</div>
      </div>
    </main>
  );

}

import ContactForm from "../site/ContactForm";
import Privacy from "../../pages/PrivacyPage";

// Magazine pages for the CONTACT, PRIVACY and STATIC page types (they used to show only a title).
// Inside the flipbook, taps, typing and scrolling on these pages must not turn the page.
const keepInPage = {
  onPointerDown: (e) => e.stopPropagation(),
  onTouchStart: (e) => e.stopPropagation(),
  onKeyDown: (e) => e.stopPropagation(),
  onWheel: (e) => e.stopPropagation(),
};

export function MagazineContactPage({ page }) {
  return (
    <section className="impilo-page impilo-about impilo-about-embedded impilo-magazine-contact" aria-label={page?.title || "Contact Impilo"}>
      <div className="impilo-about-embedded-inner" {...keepInPage}>
        <span className="impilo-about-kicker">CONTACT</span>
        <h1 className="impilo-about-title">{page?.title || "Work with Impilo"}</h1>
        <p className="impilo-about-lead">
          Advertising, event coverage, talent or a story idea: send a message and it goes straight to the right person.
        </p>
        <ContactForm />
        <dl className="impilo-about-facts impilo-magazine-contact-inboxes">
          <div><dt>General</dt><dd>info@impilomag.co.za</dd></div>
          <div><dt>Advertising</dt><dd>sales@impilomag.co.za</dd></div>
          <div><dt>Talent</dt><dd>agency@impilomag.co.za</dd></div>
        </dl>
      </div>
    </section>
  );
}

export function MagazinePrivacyPage() {
  return (
    <div className="impilo-magazine-scroll-page" {...keepInPage}>
      <Privacy embedded />
    </div>
  );
}

// STATIC: the text typed into the page's content field in the CMS (plain text, or JSON with
// heading / intro / body). Blank lines start a new paragraph.
export function MagazineStaticPage({ page }) {
  const c = page?.content;
  const obj = c && typeof c === "object" ? c : null;
  const heading = obj?.heading || page?.title || "Impilo";
  const intro = obj?.intro || "";
  const body = typeof c === "string" ? c : obj?.body || obj?.text || "";
  const paragraphs = String(body).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <section className="impilo-page impilo-about impilo-about-embedded impilo-magazine-static" aria-label={heading}>
      <div className="impilo-about-embedded-inner" {...keepInPage}>
        <span className="impilo-about-kicker">IMPILO</span>
        <h1 className="impilo-about-title">{heading}</h1>
        {intro && <p className="impilo-about-lead">{intro}</p>}
        {paragraphs.map((p, i) => (
          <p key={i} className="impilo-magazine-static-text">{p}</p>
        ))}
      </div>
    </section>
  );
}

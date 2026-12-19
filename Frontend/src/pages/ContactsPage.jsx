import { SOCIAL } from "./AboutPage";
import StaticPage from "./StaticPage.jsx";
import ContactForm from "../components/site/ContactForm";

export default function Contact() {
  return (
    <StaticPage title="Contact us">
      <p className="uk-text-lead">
        Advertising, event coverage, talent, story ideas or corrections: send us a message and it goes straight to the
        right person.
      </p>

      <ContactForm />

      <h2 className="uk-heading-small">Or email us directly</h2>

      <ul>
        <li><strong>General and editorial:</strong> <a href="mailto:info@impilomag.co.za">info@impilomag.co.za</a></li>
        <li><strong>Advertising and partnerships:</strong> <a href="mailto:sales@impilomag.co.za">sales@impilomag.co.za</a></li>
        <li><strong>Talent and the agency:</strong> <a href="mailto:agency@impilomag.co.za">agency@impilomag.co.za</a></li>
      </ul>

      <p>
        <strong>Address:</strong> Impilo Digital Media Group, 24 Landau Terrace, Richmond, Johannesburg, 2092, South Africa
      </p>

      <p>We aim to reply within a few working days.</p>

      <h2 className="uk-heading-small">Follow Impilo</h2>
      <ul>
        {SOCIAL.map(([name, url]) => (
          <li key={name}>
            <a href={url} rel="noopener noreferrer" target="_blank">{name}</a>
          </li>
        ))}
      </ul>
    </StaticPage>
  );
}
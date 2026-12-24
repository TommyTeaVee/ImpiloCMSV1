import { Link, useLocation } from "react-router-dom";
import NewsletterSignup from "../components/site/NewsletterSignup";

// Pages that must not show the public footer (private tools and the full-screen reader).
const HIDE_ON = ["/editorial", "/admin", "/reader", "/read", "/preview", "/media-picker-test", "/cloudfront-test"];

export default function SiteFooter() {
  const { pathname } = useLocation();
  if (HIDE_ON.some((p) => pathname === p || pathname.startsWith(p + "/"))) return null;

  return (
    <>
    <NewsletterSignup />
    <footer className="impilo-site-footer">
      <div className="impilo-site-footer-inner">
        <ul className="impilo-site-footer-links">
          <li>
            <Link to="/games">Games</Link>
          </li>
          <li>
            <Link to="/readers-digest">Readers' Digest</Link>
          </li>
          <li>
            <Link to="/competition-rules">Prizes</Link>
          </li>
          <li>
            <Link to="/about">About</Link>
          </li>
          <li>
            <Link to="/contact">Contact</Link>
          </li>
          <li>
            <Link to="/privacy">Privacy Policy</Link>
          </li>
          <li>
            <a href="https://co.impilomag.co.za/terms.html" rel="noopener noreferrer" target="_blank">
              Terms
            </a>
          </li>
          <li>
            <a href="/sitemap.xml">Sitemap</a>
          </li>
        </ul>
        <p className="impilo-site-footer-copy">
          © {new Date().getFullYear()} Impilo Digital Media Group. All rights reserved.
        </p>
      </div>
    </footer>
    </>
  );
}
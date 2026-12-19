import { useState } from "react";
import { useLocation } from "react-router-dom";
import api from "../../services/api";
import { trackEvent } from "../../services/Matomo";

// Newsletter sign-up, shown above the public footer. Saved in the CMS (Users → Subscribers);
// the welcome email carries a one-click unsubscribe link.
export default function NewsletterSignup() {
  const { pathname } = useLocation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [trap, setTrap] = useState(""); // hidden field: only bots fill it
  const [state, setState] = useState("idle"); // idle | sending | done | error
  const [message, setMessage] = useState("");

  const source = pathname.startsWith("/games") ? "games" : pathname.startsWith("/articles") ? "article" : "magazine";

  async function submit(event) {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setState("error");
      setMessage("Please enter a valid email address.");
      return;
    }
    setState("sending");
    try {
      const { data } = await api.post("/subscribers", { email: email.trim(), fullName: name.trim(), source, website: trap });
      setState("done");
      setMessage(data?.message || "You're subscribed. Welcome to Impilo!");
      try { trackEvent("Newsletter", "Subscribed", source); } catch { /* analytics optional */ }
    } catch (err) {
      setState("error");
      setMessage(err.response?.data?.message || "Something went wrong. Please try again.");
    }
  }

  return (
    <section className="impilo-newsletter" aria-labelledby="newsletter-title">
      <div className="impilo-newsletter-inner">
        <div className="impilo-newsletter-copy">
          <span className="impilo-newsletter-kicker">THE IMPILO LETTER</span>
          <h2 id="newsletter-title">New issues, stories and events in your inbox</h2>
          <p>No spam. Unsubscribe with one click any time.</p>
        </div>

        {state === "done" ? (
          <p className="impilo-newsletter-done" role="status">✓ {message}</p>
        ) : (
          <form className="impilo-newsletter-form" onSubmit={submit} noValidate>
            <label>
              <span className="impilo-visually-hidden">Your name</span>
              <input type="text" autoComplete="name" placeholder="Your name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              <span className="impilo-visually-hidden">Email address</span>
              <input type="email" autoComplete="email" required placeholder="Email address" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <input className="impilo-newsletter-trap" type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={(e) => setTrap(e.target.value)} name="website" />
            <button type="submit" disabled={state === "sending"}>{state === "sending" ? "Subscribing…" : "Subscribe"}</button>
            {state === "error" && <p className="impilo-newsletter-error" role="alert">{message}</p>}
          </form>
        )}
      </div>
    </section>
  );
}

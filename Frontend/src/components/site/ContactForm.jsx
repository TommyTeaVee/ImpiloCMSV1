import { useEffect, useState } from "react";
import api from "../../services/api";
import { trackEvent } from "../../services/Matomo";

// Contact form: saved in the CMS (Leads) and emailed to the right inbox; the sender gets a confirmation.
const TOPICS = [
  ["GENERAL", "General question"],
  ["ADVERTISING", "Advertising or partnership"],
  ["COVERAGE", "Event coverage or live streaming"],
  ["TALENT", "Talent and the agency"],
  ["EDITORIAL", "Story idea or correction"],
];
const WHATSAPP = "27688542416";

export default function ContactForm() {
  const [f, setF] = useState({ topic: "GENERAL", name: "", email: "", phone: "", company: "", eventDate: "", message: "", website: "" });
  const [state, setState] = useState("idle"); // idle | sending | done | error
  const [msg, setMsg] = useState("");
  const set = (k) => (e) => setF((v) => ({ ...v, [k]: e.target.value }));

  // /contact?topic=TALENT&about=Lerato  (the "Book" buttons on model pages)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const topic = q.get("topic");
    const about = (q.get("about") || "").slice(0, 80);
    if (topic && TOPICS.some(([id]) => id === topic)) {
      setF((v) => ({ ...v, topic, message: v.message || (about ? `Booking enquiry for ${about}.\n\nDate(s):\nLocation:\nType of job:\nBudget:` : "") }));
    }
  }, []);

  async function submit(e) {
    e.preventDefault();
    const problems = [];
    if (!f.name.trim()) problems.push("your name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()) && f.phone.replace(/\D/g, "").length < 9) problems.push("an email address or phone number");
    if (f.message.trim().length < 5) problems.push("a message");
    if (problems.length) {
      setState("error");
      setMsg(`Please add ${problems.join(", ")}.`);
      return;
    }
    setState("sending");
    try {
      const { data } = await api.post("/enquiries", { ...f, sourcePage: typeof window !== "undefined" ? window.location.href : "" });
      setState("done");
      setMsg(data?.message || "Thank you. We'll reply soon.");
      try { trackEvent("Contact", "Sent", f.topic); } catch { /* optional */ }
    } catch (err) {
      setState("error");
      setMsg(err.response?.data?.message || "Something went wrong. Please try again, or email info@impilomag.co.za.");
    }
  }

  if (state === "done") {
    return (
      <div className="impilo-contact-done" role="status">
        <strong>✓ Message sent</strong>
        <p>{msg} A copy is on its way to your email.</p>
      </div>
    );
  }

  const whatsappText = encodeURIComponent(`Hi Impilo, I'm ${f.name || "…"}. ${f.message || ""}`.trim());

  return (
    <form className="impilo-contact-form" onSubmit={submit} noValidate>
      <label className="full">
        <span>What is it about?</span>
        <select value={f.topic} onChange={set("topic")}>
          {TOPICS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label>
        <span>Your name *</span>
        <input type="text" autoComplete="name" maxLength={120} value={f.name} onChange={set("name")} />
      </label>
      <label>
        <span>Company or brand</span>
        <input type="text" autoComplete="organization" maxLength={160} value={f.company} onChange={set("company")} />
      </label>
      <label>
        <span>Email</span>
        <input type="email" autoComplete="email" maxLength={254} value={f.email} onChange={set("email")} />
      </label>
      <label>
        <span>Phone or WhatsApp</span>
        <input type="tel" autoComplete="tel" maxLength={40} value={f.phone} onChange={set("phone")} />
      </label>
      {f.topic === "COVERAGE" && (
        <label className="full">
          <span>Event date</span>
          <input type="date" value={f.eventDate} onChange={set("eventDate")} />
        </label>
      )}
      <label className="full">
        <span>Your message *</span>
        <textarea rows={6} maxLength={5000} value={f.message} onChange={set("message")} />
      </label>
      <input className="impilo-newsletter-trap" type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={f.website} onChange={set("website")} />
      {state === "error" && <p className="impilo-contact-error full" role="alert">{msg}</p>}
      <div className="impilo-contact-actions full">
        <button type="submit" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send message"}</button>
        <a href={`https://wa.me/${WHATSAPP}?text=${whatsappText}`} target="_blank" rel="noopener noreferrer">Or WhatsApp us</a>
      </div>
      <p className="impilo-contact-note full">* Required. We also need an email address or a phone number to reply. We use your details only to answer you.</p>
    </form>
  );
}

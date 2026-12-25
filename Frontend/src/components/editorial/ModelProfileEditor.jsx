import React, { useEffect, useState } from "react";
import api from "../../services/api";

// CMS → Models → Profile: what makes the model page sell — cover photo and cover lines, comp-card stats,
// categories, booking contacts and social links. The story and photos stay in the article.
const STAT_SUGGESTIONS = ["Height", "Bust", "Waist", "Hips", "Dress", "Shoe", "Hair", "Eyes"];
const SOCIAL_LABELS = { instagram: "Instagram", tiktok: "TikTok", x: "X", facebook: "Facebook", youtube: "YouTube", linkedin: "LinkedIn", website: "Website" };
const CAT_LABELS = { runway: "Runway", editorial: "Editorial", commercial: "Commercial", fitness: "Fitness", pageant: "Pageant", beauty: "Beauty", "plus-size": "Plus-size", creative: "Creative" };

export default function ModelProfileEditor({ model, onClose, onSaved }) {
  const [data, setData] = useState(null);
  const [p, setP] = useState(null);
  const [state, setState] = useState({ saving: false, msg: "", error: "" });

  useEffect(() => {
    api.get(`/models/admin/${model.id}/profile`).then((r) => {
      setData(r.data);
      const prof = r.data.profile;
      const stats = prof.stats.length ? prof.stats : STAT_SUGGESTIONS.slice(0, 6).map((k) => [k, ""]);
      setP({ ...prof, coverLines: [...prof.coverLines, "", "", ""].slice(0, 3), stats });
    }).catch((e) => setState((s) => ({ ...s, error: e.response?.data?.message || "Unable to load the profile." })));
  }, [model.id]);

  const set = (k, v) => setP((x) => ({ ...x, [k]: v }));
  const setLine = (i, v) => set("coverLines", p.coverLines.map((l, j) => (j === i ? v : l)));
  const setStat = (i, col, v) => set("stats", p.stats.map((r, j) => (j === i ? (col ? [r[0], v] : [v, r[1]]) : r)));
  const toggleCat = (c) => set("categories", p.categories.includes(c) ? p.categories.filter((x) => x !== c) : [...p.categories, c]);

  async function save() {
    setState({ saving: true, msg: "", error: "" });
    try {
      await api.put(`/models/admin/${model.id}/profile`, p);
      setState({ saving: false, msg: "Saved. The model page updates within 5 minutes.", error: "" });
      onSaved?.();
    } catch (e) {
      setState({ saving: false, msg: "", error: e.response?.data?.message || "Unable to save." });
    }
  }

  return (
    <div className="impilo-mp-backdrop" role="dialog" aria-modal="true" aria-label={`${model.name}: profile`}>
      <div className="impilo-mp">
        <header>
          <div>
            <small>MODEL PROFILE</small>
            <h3>{model.name}</h3>
          </div>
          <button type="button" className="impilo-mp-x" onClick={onClose} aria-label="Close">×</button>
        </header>

        {!p && !state.error && <p>Loading…</p>}
        {state.error && !p && <p className="impilo-mp-error">{state.error}</p>}

        {p && (
          <div className="impilo-mp-body">
            <section>
              <h4>Cover photo</h4>
              <p className="impilo-mp-hint">The big photo on the model's cover, the models page and link previews. Pick one from the article, or paste a link.</p>
              <div className="impilo-mp-photos">
                {data.photos.map((u) => (
                  <button key={u} type="button" className={p.coverUrl === u ? "is-on" : ""} onClick={() => set("coverUrl", u)}>
                    <img src={u} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
              <input value={p.coverUrl} onChange={(e) => set("coverUrl", e.target.value)} placeholder="…or paste an image link (https://…)" />
            </section>

            <section>
              <h4>Cover lines</h4>
              <p className="impilo-mp-hint">Short magazine-style lines down the side of the cover (desktop). Up to 3.</p>
              {p.coverLines.map((l, i) => (
                <input key={i} value={l} maxLength={80} onChange={(e) => setLine(i, e.target.value)}
                  placeholder={["e.g. Polokwane's rising star", "e.g. From pageant stage to campaign shoots", "e.g. The face of Jozi Fashion Runway"][i]} />
              ))}
            </section>

            <section className="impilo-mp-two">
              <label>Based in<input value={p.location} onChange={(e) => set("location", e.target.value)} placeholder="Johannesburg, South Africa" /></label>
              <label>Order on the models page<input type="number" value={p.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} /></label>
              <label className="impilo-mp-check"><input type="checkbox" checked={p.featured} onChange={(e) => set("featured", e.target.checked)} /> Cover star (shown first, with a badge)</label>
            </section>

            <section>
              <h4>Categories</h4>
              <div className="impilo-mp-chips">
                {data.options.categories.map((c) => (
                  <button key={c} type="button" className={p.categories.includes(c) ? "is-on" : ""} onClick={() => toggleCat(c)}>{CAT_LABELS[c] || c}</button>
                ))}
              </div>
            </section>

            <section>
              <h4>Comp card</h4>
              <p className="impilo-mp-hint">Leave a value empty to hide that line. Measurements as the model wants them shown (e.g. 174 cm / 5'8").</p>
              <div className="impilo-mp-stats">
                {p.stats.map((r, i) => (
                  <div key={i}>
                    <input value={r[0]} onChange={(e) => setStat(i, 0, e.target.value)} placeholder="Label" list="impilo-mp-stat-labels" />
                    <input value={r[1]} onChange={(e) => setStat(i, 1, e.target.value)} placeholder="Value" />
                    <button type="button" onClick={() => set("stats", p.stats.filter((_, j) => j !== i))} aria-label="Remove">×</button>
                  </div>
                ))}
                <datalist id="impilo-mp-stat-labels">{STAT_SUGGESTIONS.map((s) => <option key={s} value={s} />)}</datalist>
                {p.stats.length < 12 && <button type="button" className="impilo-mp-add" onClick={() => set("stats", [...p.stats, ["", ""]])}>+ Add a line</button>}
              </div>
            </section>

            <section>
              <h4>Social links</h4>
              <p className="impilo-mp-hint">A full link or just the @handle.</p>
              <div className="impilo-mp-socials">
                {data.options.socials.map((k) => (
                  <label key={k}>{SOCIAL_LABELS[k]}
                    <input value={p.socials[k] || ""} onChange={(e) => set("socials", { ...p.socials, [k]: e.target.value })} placeholder={k === "website" ? "https://…" : "@handle"} />
                  </label>
                ))}
              </div>
            </section>

            <section className="impilo-mp-two">
              <label>Booking email<input value={p.bookingEmail} onChange={(e) => set("bookingEmail", e.target.value)} placeholder={data.options.defaultEmail} /></label>
              <label>Booking WhatsApp<input value={p.bookingPhone} onChange={(e) => set("bookingPhone", e.target.value)} placeholder={`+${data.options.defaultWhatsapp}`} /></label>
            </section>
            <p className="impilo-mp-hint">Leave booking empty to use the agency's ({data.options.defaultEmail}). Bookings through Impilo keep the agency in the loop.</p>
          </div>
        )}

        {p && (
          <footer>
            {state.error && <span className="impilo-mp-error">{state.error}</span>}
            {state.msg && <span className="impilo-mp-ok">{state.msg}</span>}
            {model.status === "PUBLISHED" && <a href={`/models/${model.slug}`} target="_blank" rel="noreferrer">View page</a>}
            <button type="button" className="impilo-mp-save" onClick={save} disabled={state.saving}>{state.saving ? "Saving…" : "Save profile"}</button>
          </footer>
        )}
      </div>
    </div>
  );
}

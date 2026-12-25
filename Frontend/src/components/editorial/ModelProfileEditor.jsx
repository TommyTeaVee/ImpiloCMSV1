import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";
import MediaPicker from "./MediaPicker.jsx";

// CMS → Models → Edit model: one place for the whole model page, in the same order as the page.
//   Cover      cover photo, cover lines, location, cover star (with a live preview)
//   Editorial  the story (opens the article editor)
//   Portfolio  the photos, in order, with captions; add from the media library or upload
//   Book       comp card, categories, booking contacts, social links
const STAT_SUGGESTIONS = ["Height", "Bust", "Chest", "Waist", "Hips", "Dress", "Shoe", "Hair", "Eyes"];
const SOCIAL_LABELS = { instagram: "Instagram", tiktok: "TikTok", x: "X", facebook: "Facebook", youtube: "YouTube", linkedin: "LinkedIn", website: "Website" };
const CAT_LABELS = { runway: "Runway", editorial: "Editorial", commercial: "Commercial", fitness: "Fitness", pageant: "Pageant", beauty: "Beauty", "plus-size": "Plus-size", creative: "Creative" };
const TABS = [["cover", "1 · Cover"], ["story", "2 · Editorial"], ["portfolio", "3 · Portfolio"], ["book", "4 · Comp card & booking"]];

function CoverPreview({ name, subtitle, p }) {
  const parts = String(name || "").split(/\s+/);
  return (
    <div className="impilo-ms-cover" style={p.coverUrl ? { backgroundImage: `url("${p.coverUrl.replace(/"/g, "%22")}")` } : undefined}>
      <span className="impilo-ms-cover-mast">IMPILO</span>
      <ul>{p.coverLines.filter((l) => l.trim()).map((l, i) => <li key={i}>{l}</li>)}</ul>
      <div className="impilo-ms-cover-foot">
        <small>THE COVER</small>
        <strong>{parts.length > 1 ? <>{parts.slice(0, -1).join(" ")}<br />{parts[parts.length - 1]}</> : name}</strong>
        {subtitle && <em>{subtitle}</em>}
        {p.location && <b>{p.location}</b>}
      </div>
      {!p.coverUrl && <span className="impilo-ms-cover-empty">Pick a cover photo</span>}
    </div>
  );
}

export default function ModelProfileEditor({ model, onClose, onSaved }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [p, setP] = useState(null);
  const [tab, setTab] = useState("cover");
  const [picker, setPicker] = useState(null); // "cover" | "portfolio"
  const [dirty, setDirty] = useState(false);
  const [state, setState] = useState({ saving: false, msg: "", error: "" });

  useEffect(() => {
    api.get(`/models/admin/${model.id}/profile`).then((r) => {
      setData(r.data);
      const prof = r.data.profile;
      setP({
        ...prof,
        coverLines: [...prof.coverLines, "", "", ""].slice(0, 3),
        stats: prof.stats.length ? prof.stats : STAT_SUGGESTIONS.slice(0, 6).map((k) => [k, ""]),
        portfolio: prof.portfolio.length ? prof.portfolio : r.data.storyPhotos,
      });
    }).catch((e) => setState((s) => ({ ...s, error: e.response?.data?.message || "Unable to load this model." })));
  }, [model.id]);

  const set = (k, v) => { setDirty(true); setP((x) => ({ ...x, [k]: v })); };
  const setLine = (i, v) => set("coverLines", p.coverLines.map((l, j) => (j === i ? v : l)));
  const setStat = (i, col, v) => set("stats", p.stats.map((r, j) => (j === i ? (col ? [r[0], v] : [v, r[1]]) : r)));
  const toggleCat = (c) => set("categories", p.categories.includes(c) ? p.categories.filter((x) => x !== c) : [...p.categories, c]);
  const movePhoto = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= p.portfolio.length) return;
    const next = [...p.portfolio];
    [next[i], next[j]] = [next[j], next[i]];
    set("portfolio", next);
  };
  const setCaption = (i, v) => set("portfolio", p.portfolio.map((x, j) => (j === i ? { ...x, caption: v } : x)));
  const removePhoto = (i) => set("portfolio", p.portfolio.filter((_, j) => j !== i));

  const coverChoices = useMemo(() => {
    if (!p || !data) return [];
    return [...new Set([...data.photos, ...p.portfolio.map((x) => x.url)])];
  }, [p, data]);

  function picked(media) {
    const url = media?.url || media?.secureUrl;
    if (!url) return;
    if (picker === "cover") set("coverUrl", url);
    else if (!p.portfolio.some((x) => x.url === url)) set("portfolio", [...p.portfolio, { url, caption: media.caption || "" }]);
    setPicker(null);
  }

  async function save() {
    setState({ saving: true, msg: "", error: "" });
    try {
      await api.put(`/models/admin/${model.id}/profile`, p);
      setDirty(false);
      setState({ saving: false, msg: "Saved. The model page updates within 5 minutes.", error: "" });
      onSaved?.();
    } catch (e) {
      setState({ saving: false, msg: "", error: e.response?.data?.message || "Unable to save." });
    }
  }

  function close() {
    if (dirty && !window.confirm("You have changes that aren't saved. Close anyway?")) return;
    onClose();
  }

  const m = data?.model || model;

  return (
    <div className="impilo-mp-backdrop" role="dialog" aria-modal="true" aria-label={`${model.name}: edit model`}>
      <div className="impilo-mp impilo-ms">
        <header>
          <div>
            <small>EDIT MODEL PAGE</small>
            <h3>{model.name}</h3>
          </div>
          <div className="impilo-ms-head-actions">
            {m.status === "PUBLISHED"
              ? <a href={`/models/${model.slug}`} target="_blank" rel="noreferrer">View page ↗</a>
              : <span className="impilo-ms-draft">Not live yet: publish the story to show this page</span>}
            <button type="button" className="impilo-mp-x" onClick={close} aria-label="Close">×</button>
          </div>
        </header>

        <nav className="impilo-ms-tabs" role="tablist">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "is-on" : ""} onClick={() => setTab(id)}>{label}</button>
          ))}
        </nav>

        {!p && !state.error && <p className="impilo-ms-pad">Loading…</p>}
        {state.error && !p && <p className="impilo-mp-error impilo-ms-pad">{state.error}</p>}

        {p && (
          <div className="impilo-mp-body">
            {/* 1. COVER */}
            {tab === "cover" && (
              <div className="impilo-ms-split">
                <div>
                  <section>
                    <h4>Cover photo</h4>
                    <p className="impilo-mp-hint">The full-screen photo on the model's cover, the models page and link previews (WhatsApp, Facebook). A tall portrait works best.</p>
                    <div className="impilo-mp-photos">
                      {coverChoices.map((u) => (
                        <button key={u} type="button" className={p.coverUrl === u ? "is-on" : ""} onClick={() => set("coverUrl", u)}>
                          <img src={u} alt="" loading="lazy" />
                        </button>
                      ))}
                      <button type="button" className="impilo-ms-addtile" onClick={() => setPicker("cover")}>+ Upload<br />or library</button>
                    </div>
                  </section>
                  <section>
                    <h4>Cover lines</h4>
                    <p className="impilo-mp-hint">Short magazine-style lines on the side of the cover. Titles, wins, a hook. Up to 3.</p>
                    {p.coverLines.map((l, i) => (
                      <input key={i} value={l} maxLength={80} onChange={(e) => setLine(i, e.target.value)}
                        placeholder={["e.g. Mr Waterfall South Africa 2025", "e.g. From Sterkspruit to the Jozi runway", "e.g. Pageant king, presenter, creative leader"][i]} />
                    ))}
                  </section>
                  <section className="impilo-mp-two">
                    <label>Based in<input value={p.location} onChange={(e) => set("location", e.target.value)} placeholder="Johannesburg, South Africa" /></label>
                    <label>Order on the models page<input type="number" value={p.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} /></label>
                    <label className="impilo-mp-check"><input type="checkbox" checked={p.featured} onChange={(e) => set("featured", e.target.checked)} /> Cover star (shown first on the models page, with a badge)</label>
                  </section>
                  <p className="impilo-mp-hint">The name and the line under it come from the story's headline and deck (tab 2).</p>
                </div>
                <CoverPreview name={model.name} subtitle={m.subtitle} p={p} />
              </div>
            )}

            {/* 2. EDITORIAL */}
            {tab === "story" && (
              <section className="impilo-ms-story">
                <h4>The editorial</h4>
                <p className="impilo-mp-hint">The model's story is an article in the Model Editorial layout. Its headline is the name on the cover, its deck is the line under the name, and its first two photos sit beside the story.</p>
                <div className="impilo-ms-storycard">
                  <strong>{model.name}</strong>
                  {m.subtitle && <em>{m.subtitle}</em>}
                  <p>{m.storyStart ? `${m.storyStart}${m.storyStart.length >= 220 ? "…" : ""}` : "No story written yet."}</p>
                  <small>{m.storyWords || 0} words · {m.status === "PUBLISHED" ? "Live" : "Not live yet"}</small>
                </div>
                <button type="button" className="impilo-mp-save" onClick={() => { if (!dirty || window.confirm("Leave without saving the changes on the other tabs?")) navigate(`/editorial/new?articleId=${model.id}`); }}>
                  Open the story editor
                </button>
                <p className="impilo-mp-hint">Publishing the story is what puts the model page live.</p>
              </section>
            )}

            {/* 3. PORTFOLIO */}
            {tab === "portfolio" && (
              <section>
                <div className="impilo-ms-row">
                  <div>
                    <h4>Portfolio · {p.portfolio.length} photo{p.portfolio.length === 1 ? "" : "s"}</h4>
                    <p className="impilo-mp-hint">Shown in this order. Put the strongest first: brands decide in the first three. Captions are optional (photographer, brand, event).</p>
                  </div>
                  <button type="button" className="impilo-mp-save" onClick={() => setPicker("portfolio")}>+ Add photo</button>
                </div>
                {p.portfolio.length === 0 && <p className="impilo-models-empty">No photos yet. Add some, or reset to the story's photos.</p>}
                <ol className="impilo-ms-portfolio">
                  {p.portfolio.map((ph, i) => (
                    <li key={ph.url}>
                      <img src={ph.url} alt="" loading="lazy" />
                      <span className="impilo-ms-num">{i + 1}</span>
                      <input value={ph.caption} maxLength={200} onChange={(e) => setCaption(i, e.target.value)} placeholder="Caption (optional)" />
                      <div className="impilo-ms-photo-actions">
                        <button type="button" onClick={() => movePhoto(i, -1)} disabled={i === 0} aria-label="Move earlier">←</button>
                        <button type="button" onClick={() => movePhoto(i, 1)} disabled={i === p.portfolio.length - 1} aria-label="Move later">→</button>
                        <button type="button" onClick={() => set("coverUrl", ph.url)} className={p.coverUrl === ph.url ? "is-on" : ""}>{p.coverUrl === ph.url ? "★ Cover" : "Make cover"}</button>
                        <button type="button" onClick={() => removePhoto(i)} aria-label="Remove">✕</button>
                      </div>
                    </li>
                  ))}
                </ol>
                {data.storyPhotos.length > 0 && (
                  <button type="button" className="impilo-mp-add" onClick={() => set("portfolio", data.storyPhotos)}>Reset to the story's photos</button>
                )}
              </section>
            )}

            {/* 4. COMP CARD & BOOKING */}
            {tab === "book" && (
              <>
                <section>
                  <h4>Categories</h4>
                  <p className="impilo-mp-hint">What the model can be booked for. Also the filters on the models page.</p>
                  <div className="impilo-mp-chips">
                    {data.options.categories.map((c) => (
                      <button key={c} type="button" className={p.categories.includes(c) ? "is-on" : ""} onClick={() => toggleCat(c)}>{CAT_LABELS[c] || c}</button>
                    ))}
                  </div>
                </section>
                <section>
                  <h4>Comp card</h4>
                  <p className="impilo-mp-hint">Leave a value empty to hide that line. Write measurements as the model wants them shown (e.g. 174 cm / 5'8").</p>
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
                <section className="impilo-mp-two">
                  <label>Booking email<input value={p.bookingEmail} onChange={(e) => set("bookingEmail", e.target.value)} placeholder={data.options.defaultEmail} /></label>
                  <label>Booking WhatsApp<input value={p.bookingPhone} onChange={(e) => set("bookingPhone", e.target.value)} placeholder={`+${data.options.defaultWhatsapp}`} /></label>
                </section>
                <p className="impilo-mp-hint">Leave booking empty to use the agency's ({data.options.defaultEmail}), so Impilo stays in the loop.</p>
                <section>
                  <h4>Social links</h4>
                  <p className="impilo-mp-hint">A full link or just the @handle. Each one becomes an icon on the cover and the booking section.</p>
                  <div className="impilo-mp-socials">
                    {data.options.socials.map((k) => (
                      <label key={k}>{SOCIAL_LABELS[k]}
                        <input value={p.socials[k] || ""} onChange={(e) => set("socials", { ...p.socials, [k]: e.target.value })} placeholder={k === "website" ? "https://…" : "@handle"} />
                      </label>
                    ))}
                  </div>
                </section>
              </>
            )}
          </div>
        )}

        {p && tab !== "story" && (
          <footer>
            {state.error && <span className="impilo-mp-error">{state.error}</span>}
            {state.msg && !dirty && <span className="impilo-mp-ok">{state.msg}</span>}
            {dirty && <span className="impilo-ms-unsaved">Unsaved changes</span>}
            <button type="button" className="impilo-mp-save" onClick={save} disabled={state.saving}>{state.saving ? "Saving…" : "Save model page"}</button>
          </footer>
        )}

        {picker && (
          <div className="impilo-ms-picker">
            <MediaPicker type="IMAGE" onSelect={picked} onClose={() => setPicker(null)} />
          </div>
        )}
      </div>
    </div>
  );
}

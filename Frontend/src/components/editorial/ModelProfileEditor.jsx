import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";
import MediaPicker from "./MediaPicker.jsx";
import { THEME_LABELS, THEME_SWATCH } from "../../services/models";

// CMS → Models → Edit model: one place for the whole model page, in the same order as the page.
//   Cover      cover photo, cover lines, location, cover star (with a live preview)
//   Editorial  the story (opens the article editor)
//   Portfolio  the photos, in order, with captions; add from the media library or upload
//   Book       comp card, categories, booking contacts, social links
const STAT_SUGGESTIONS = ["Height", "Bust", "Chest", "Waist", "Hips", "Dress", "Shoe", "Hair", "Eyes"];
const SOCIAL_LABELS = { instagram: "Instagram", tiktok: "TikTok", x: "X", facebook: "Facebook", youtube: "YouTube", linkedin: "LinkedIn", website: "Website" };
const CAT_LABELS = { runway: "Runway", editorial: "Editorial", commercial: "Commercial", fitness: "Fitness", pageant: "Pageant", beauty: "Beauty", "plus-size": "Plus-size", creative: "Creative" };
const TABS = [["cover", "1 · Cover & theme"], ["story", "2 · Editorial"], ["portfolio", "3 · Portfolio"], ["book", "4 · Comp card & representation"], ["instagram", "5 · Instagram"]];
const fmt = (n) => (n === null || n === undefined ? "—" : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K` : String(n));
const monthOf = (ts) => (ts ? new Date(ts).toLocaleDateString("en-ZA", { month: "short", year: "numeric" }) : "");

// 5 · Instagram: look the model up (Business/Creator accounts), then use the photos for the story, cover and portfolio
function InstagramPanel({ model, data, p, set, onSynced }) {
  const [ig, setIg] = useState(p.instagram || null);
  const [all, setAll] = useState(p.instagramAll || []);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState({ ok: "", error: "" });
  const [acct, setAcct] = useState("all");
  const handle2 = (String(p.instagram2 || "").match(/instagram\.com\/([A-Za-z0-9._]+)/i) || String(p.instagram2 || "").match(/^@?([A-Za-z0-9._]+)$/) || [])[1] || "";
  const handle = (String(p.socials?.instagram || "").match(/instagram\.com\/([A-Za-z0-9._]+)/i) || String(p.socials?.instagram || "").match(/^@?([A-Za-z0-9._]+)$/) || [])[1] || "";

  async function sync() {
    setBusy("sync"); setMsg({ ok: "", error: "" });
    try {
      const r = await api.post(`/models/admin/${model.id}/instagram`, { handle, handle2, label: p.instagramLabel || "", label2: p.instagram2Label || "" });
      setIg(r.data.instagram); setAll(r.data.all || []);
      setMsg({
        ok: `Updated from ${(r.data.instagram.accounts || [r.data.instagram]).map((a) => `@${a.username}`).join(" and ")}.`,
        error: r.data.secondError ? `Second account: ${r.data.secondError}` : "",
      });
      onSynced?.(r.data);
    } catch (e) { setMsg({ ok: "", error: e.response?.data?.message || "Unable to reach Instagram." }); }
    setBusy("");
  }
  async function storyPhoto(role, url) {
    setBusy(role + url);
    try { await api.post(`/models/admin/${model.id}/story-photo`, { role, url }); setMsg({ ok: role === "hero" ? "Set as the story's main photo." : "Set as the photo beside the story.", error: "" }); }
    catch (e) { setMsg({ ok: "", error: e.response?.data?.message || "Unable to set the photo." }); }
    setBusy("");
  }
  const inPortfolio = (url) => p.portfolio.some((x) => x.url === url);
  const addToPortfolio = (m) => {
    if (inPortfolio(m.image)) return;
    set("portfolio", [...p.portfolio, { kind: "image", url: m.image, poster: "", title: "", caption: String(m.caption || "").split("\n")[0].slice(0, 200), category: "", credit: `@${m.account || ig.username} on Instagram`, date: monthOf(m.timestamp) }]);
  };

  return (
    <section className="impilo-ig">
      <h4>Instagram</h4>
      {!data.options.instagramReady && (
        <p className="impilo-mp-error">Instagram isn't connected on the server yet (IG_ACCESS_TOKEN and IG_BUSINESS_ID in the backend's .env). See the setup steps.</p>
      )}
      <p className="impilo-mp-hint">
        Impilo looks the model up through @impilomag: their numbers and latest posts, refreshed every night. It works for <strong>Business and Creator</strong> accounts
        (free to switch in Instagram settings). Photos are copied to Impilo's storage, so they keep working. Use them for the story, the cover and the portfolio.
      </p>
      <div className="impilo-ig-bar">
        <span>{handle || handle2
          ? <>Account{handle && handle2 ? "s" : ""}: {[handle, handle2].filter(Boolean).map((h, i) => <strong key={h}>{i ? " + " : ""}@{h}</strong>)}</>
          : "Add the Instagram link in tab 4 (Social links) first."}</span>
        <button type="button" className="impilo-mp-save" onClick={sync} disabled={(!handle && !handle2) || busy === "sync" || !data.options.instagramReady}>{busy === "sync" ? "Looking up…" : ig ? "Refresh now" : "Get from Instagram"}</button>
      </div>
      {msg.error && <p className="impilo-mp-error">{msg.error}</p>}
      {msg.ok && <p className="impilo-mp-ok">{msg.ok}</p>}
      {ig && (
        <>
          {(ig.accounts || [ig]).map((a) => (
            <div key={a.username} className="impilo-ig-acct">
              <div className="impilo-ig-head">
                {a.avatar && <img src={a.avatar} alt="" />}
                <div>
                  <strong>{a.name || `@${a.username}`} <em className="impilo-ig-label">{a.label}</em></strong>
                  <small>@{a.username} · updated {new Date(a.syncedAt).toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short" })}</small>
                  {a.bio && <p>{a.bio}</p>}
                </div>
              </div>
              <dl className="impilo-ig-stats">
                <div><dt>Followers</dt><dd>{fmt(a.followers)}</dd></div>
                <div><dt>Posts</dt><dd>{fmt(a.posts)}</dd></div>
                <div><dt>Avg likes</dt><dd>{fmt(a.avgLikes)}</dd></div>
                <div><dt>Engagement</dt><dd>{a.engagement === null || a.engagement === undefined ? "—" : `${a.engagement}%`}</dd></div>
              </dl>
            </div>
          ))}
          {(ig.accounts || []).length > 1 && (
            <>
              <p className="impilo-mp-ok">Combined reach: {fmt(ig.totalFollowers)} followers across both accounts.</p>
              <div className="impilo-mp-chips">
                <button type="button" className={acct === "all" ? "is-on" : ""} onClick={() => setAcct("all")}>All photos</button>
                {ig.accounts.map((a) => <button key={a.username} type="button" className={acct === a.username ? "is-on" : ""} onClick={() => setAcct(a.username)}>@{a.username}</button>)}
              </div>
            </>
          )}
          <p className="impilo-mp-hint">These numbers and the latest 12 photos also show on the model's page as their Instagram media kit.</p>
          <div className="impilo-ig-grid">
            {all.filter((m) => acct === "all" || m.account === acct).map((m) => (
              <figure key={m.id}>
                <a href={m.permalink} target="_blank" rel="noreferrer"><img src={m.image} alt="" loading="lazy" />{m.type !== "photo" && <em>{m.type}</em>}</a>
                <figcaption>
                  <button type="button" onClick={() => storyPhoto("hero", m.image)} disabled={!!busy}>Story main</button>
                  <button type="button" onClick={() => storyPhoto("portrait", m.image)} disabled={!!busy}>Beside story</button>
                  <button type="button" onClick={() => set("coverUrl", m.image)} className={p.coverUrl === m.image ? "is-on" : ""}>{p.coverUrl === m.image ? "★ Cover" : "Cover"}</button>
                  <button type="button" onClick={() => addToPortfolio(m)} disabled={inPortfolio(m.image)}>{inPortfolio(m.image) ? "✓ Portfolio" : "+ Portfolio"}</button>
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="impilo-mp-hint">“Story main” and “Beside story” change the story straight away. “Cover” and “+ Portfolio” are saved with <strong>Save model page</strong>.</p>
        </>
      )}
    </section>
  );
}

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

const ITEM_LABELS = {
  showreel: "Showreel", runway: "Runway", bts: "Behind the scenes", studio: "Studio", editorial: "Editorial", campaign: "Campaign",
  event: "Event", pageant: "Pageant", interview: "Interview", "voice-over": "Voice-over", music: "Music", other: "Other",
};
const KIND_ICON = { image: "▣ Photo", video: "▶ Video", audio: "♪ Audio", social: "◎ Social post" };
const newItem = (url, kind, media = {}) => ({ kind, url, poster: "", title: "", caption: media.caption || "", category: kind === "audio" ? "voice-over" : "", credit: media.credit || "", date: "" });
function guessKind(url) {
  if (/instagram\.com\/(p|reel|tv)\/|tiktok\.com\/.*\/video\/|facebook\.com\/|fb\.watch\/|(x|twitter)\.com\/.*\/status\/|linkedin\.com\/(posts|feed)\/|pinterest\.[a-z.]+\/pin\//i.test(url)) return "social";
  if (/youtu\.?be|vimeo\.com|tiktok\.com|instagram\.com\/(reel|tv)/i.test(url) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url)) return "video";
  if (/soundcloud\.com|open\.spotify\.com/i.test(url) || /\.(mp3|m4a|wav|ogg|aac|flac)(\?|$)/i.test(url)) return "audio";
  return "image";
}
const ytId = (url) => (String(url).match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{6,})/) || [])[1];
function ItemThumb({ it }) {
  const poster = it.poster || (ytId(it.url) ? `https://img.youtube.com/vi/${ytId(it.url)}/hqdefault.jpg` : "");
  if (it.kind === "image") return <img src={it.url} alt="" loading="lazy" />;
  if (poster) return <img src={poster} alt="" loading="lazy" />;
  if (it.kind === "video" && !/youtu|vimeo|tiktok|instagram/i.test(it.url)) return <video src={`${it.url}#t=0.5`} muted preload="metadata" />;
  let host = "";
  try { host = new URL(it.url).hostname.replace(/^www\./, ""); } catch { /* shown as the type */ }
  return <span className="impilo-ms-thumb-blank">{it.kind === "audio" ? "♪" : "▶"}<small>{host}</small></span>;
}

export default function ModelProfileEditor({ model, onClose, onSaved }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [p, setP] = useState(null);
  const [tab, setTab] = useState("cover");
  const [picker, setPicker] = useState(null); // { for: "cover" | "add" | "poster", type: "IMAGE" | "VIDEO" | "AUDIO", index }
  const [link, setLink] = useState("");
  const [preview, setPreview] = useState(null); // null | "desktop" | "phone"
  const frame = useRef(null);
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

  // Unsaved changes go to the preview (open in the panel or in another tab)
  const draft = useMemo(() => (p && data ? { ...p, defaults: { email: data.options.defaultEmail, whatsapp: data.options.defaultWhatsapp } } : null), [p, data]);
  useEffect(() => {
    if (!draft) return;
    try { localStorage.setItem(`impilo-model-draft:${model.id}`, JSON.stringify(draft)); } catch { /* preview still works without it */ }
    frame.current?.contentWindow?.postMessage({ type: "impilo-model-draft", articleId: model.id, draft }, window.location.origin);
  }, [draft, model.id]);
  const sendDraft = () => frame.current?.contentWindow?.postMessage({ type: "impilo-model-draft", articleId: model.id, draft }, window.location.origin);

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
  const setItem = (i, k, v) => set("portfolio", p.portfolio.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const removePhoto = (i) => set("portfolio", p.portfolio.filter((_, j) => j !== i));

  const coverChoices = useMemo(() => {
    if (!p || !data) return [];
    return [...new Set([...data.photos, ...p.portfolio.filter((x) => x.kind === "image").map((x) => x.url), ...(p.instagramAll || []).slice(0, 8).map((x) => x.image)])];
  }, [p, data]);

  function picked(media) {
    const yt = String(media?.provider || "").toUpperCase() === "YOUTUBE" && (media.externalId || media.providerId);
    const url = yt ? `https://www.youtube.com/watch?v=${media.externalId || media.providerId}` : media?.url || media?.secureUrl;
    if (!url) return;
    if (picker.for === "cover") set("coverUrl", url);
    else if (picker.for === "poster") setItem(picker.index, "poster", url);
    else if (!p.portfolio.some((x) => x.url === url)) {
      const kind = { IMAGE: "image", VIDEO: "video", AUDIO: "audio" }[picker.type] || "image";
      set("portfolio", [...p.portfolio, newItem(url, kind, media)]);
    }
    setPicker(null);
  }

  function addLink() {
    const url = link.trim().replace(/^http:\/\//i, "https://");
    if (!/^https:\/\/\S+\.\S+/.test(url)) { setState((s) => ({ ...s, error: "Paste a full link that starts with https://" })); return; }
    if (p.portfolio.some((x) => x.url === url)) { setLink(""); return; }
    set("portfolio", [...p.portfolio, newItem(url, guessKind(url))]);
    setLink("");
    setState((s) => ({ ...s, error: "" }));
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
    try { localStorage.removeItem(`impilo-model-draft:${model.id}`); } catch { /* nothing kept */ }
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
            <button type="button" className="impilo-ms-preview-btn" onClick={() => setPreview("desktop")} disabled={!p}>👁 Preview</button>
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
                      <button type="button" className="impilo-ms-addtile" onClick={() => setPicker({ for: "cover", type: "IMAGE" })}>+ Upload<br />or library</button>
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
                  <section>
                    <h4>Portfolio theme</h4>
                    <p className="impilo-mp-hint">The colours of the portfolio gallery: velvet, ribbons and frames. Pick one that suits the model's look. Use 👁 Preview to see it.</p>
                    <div className="impilo-ms-themes">
                      {(data.options.themes || Object.keys(THEME_LABELS)).map((th) => (
                        <button key={th} type="button" className={p.theme === th ? "is-on" : ""} onClick={() => set("theme", th)} title={THEME_LABELS[th]}>
                          <span className="impilo-ms-swatch" style={{ background: /gradient/.test(THEME_SWATCH[th][0])
                            ? `linear-gradient(135deg, transparent 0 62%, ${THEME_SWATCH[th][1]} 62% 100%), ${THEME_SWATCH[th][0]}`
                            : `linear-gradient(135deg, ${THEME_SWATCH[th][0]} 0 62%, ${THEME_SWATCH[th][1]} 62% 100%)` }} />
                          <small>{THEME_LABELS[th]}</small>
                        </button>
                      ))}
                    </div>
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
                <p className="impilo-mp-hint">Want their Instagram photos in the story? Open <strong>5 · Instagram</strong> and pick “Story main” or “Beside story” on any photo.</p>
              </section>
            )}

            {tab === "instagram" && <InstagramPanel model={model} data={data} p={p} set={set} />}

            {/* 3. PORTFOLIO (showcase: photos, videos, audio) */}
            {tab === "portfolio" && (
              <section>
                <h4>Showcase · {p.portfolio.length} item{p.portfolio.length === 1 ? "" : "s"}</h4>
                <p className="impilo-mp-hint">
                  Photos, videos and audio, in this order. Put the strongest first: brands decide in the first three.
                  Mark one video as <strong>Showreel</strong> and it plays big at the top. Social posts (Instagram, TikTok, Facebook, X…) show as the real post in their own “On Social” section.
                  Say what each one is (Runway, BTS, Studio…) and add a line about the event, shoot or job.
                  <br />On the page, the portfolio has tabs that only appear when they have something in them: <strong>Runway &amp; Events</strong> (Runway, Event, Pageant),
                  <strong> Previous Work</strong> (Campaign, Editorial, Interview, Other), <strong>Studio</strong>, <strong>Behind the Scenes</strong>, <strong>The Gallery</strong> (anything without a “what is it”),
                  <strong> On Social</strong>, <strong>On Instagram</strong> and <strong>Voice &amp; Music</strong>. Pieces with the <strong>same title</strong> are shown together as one event or job, with the description once.
                </p>
                <div className="impilo-ms-addbar">
                  <button type="button" onClick={() => setPicker({ for: "add", type: "IMAGE" })}>+ Photo</button>
                  <button type="button" onClick={() => setPicker({ for: "add", type: "VIDEO" })}>+ Video</button>
                  <button type="button" onClick={() => setPicker({ for: "add", type: "AUDIO" })}>+ Audio / voice-over</button>
                  <div className="impilo-ms-link">
                    <input value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addLink())}
                      placeholder="…or paste a link: an Instagram / TikTok / Facebook / X / LinkedIn / Pinterest post, YouTube, Vimeo, SoundCloud, Spotify, or a file link" />
                    <button type="button" onClick={addLink}>Add link</button>
                  </div>
                </div>
                {state.error && <p className="impilo-mp-error">{state.error}</p>}
                {p.portfolio.length === 0 && <p className="impilo-models-empty">Nothing here yet. Add photos, videos or audio, or reset to the story's media.</p>}
                <ol className="impilo-ms-items">
                  {p.portfolio.map((it, i) => (
                    <li key={it.url} className={`is-${it.kind}`}>
                      <div className="impilo-ms-item-media">
                        <ItemThumb it={it} />
                        <span className="impilo-ms-num">{i + 1}</span>
                        <span className="impilo-ms-kind">{KIND_ICON[it.kind]}</span>
                      </div>
                      <div className="impilo-ms-item-fields">
                        <div className="impilo-ms-item-row">
                          <select value={it.category} onChange={(e) => setItem(i, "category", e.target.value)} aria-label="What it is">
                            <option value="">What is it?</option>
                            {(data.options.itemCategories || Object.keys(ITEM_LABELS)).map((c) => <option key={c} value={c}>{ITEM_LABELS[c] || c}</option>)}
                          </select>
                          <input value={it.date} maxLength={30} onChange={(e) => setItem(i, "date", e.target.value)} placeholder="When (e.g. Aug 2025)" />
                        </div>
                        <input value={it.title} maxLength={120} onChange={(e) => setItem(i, "title", e.target.value)}
                          placeholder={it.kind === "audio" ? "Title (e.g. Radio ad for …)" : "Title (e.g. Jozi Fashion Runway 2025)"} />
                        <textarea value={it.caption} maxLength={600} rows={2} onChange={(e) => setItem(i, "caption", e.target.value)}
                          placeholder="About it: the event, the shoot, the brand, the role" />
                        <input value={it.credit} maxLength={120} onChange={(e) => setItem(i, "credit", e.target.value)} placeholder="Credit (photographer, director, studio)" />
                        <div className="impilo-ms-photo-actions">
                          <button type="button" onClick={() => movePhoto(i, -1)} disabled={i === 0} aria-label="Move earlier">↑</button>
                          <button type="button" onClick={() => movePhoto(i, 1)} disabled={i === p.portfolio.length - 1} aria-label="Move later">↓</button>
                          {it.kind === "image" && (
                            <button type="button" onClick={() => set("coverUrl", it.url)} className={p.coverUrl === it.url ? "is-on" : ""}>{p.coverUrl === it.url ? "★ Cover" : "Make cover"}</button>
                          )}
                          {(it.kind === "video" || it.kind === "audio") && (
                            <button type="button" onClick={() => setPicker({ for: "poster", type: "IMAGE", index: i })}>{it.poster ? "Change thumbnail" : "Add thumbnail"}</button>
                          )}
                          <a href={it.url} target="_blank" rel="noreferrer">Open ↗</a>
                          <button type="button" onClick={() => removePhoto(i)} aria-label="Remove">✕</button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
                {data.storyPhotos.length > 0 && (
                  <button type="button" className="impilo-mp-add" onClick={() => set("portfolio", data.storyPhotos)}>Reset to the story's photos and videos</button>
                )}
              </section>
            )}

            {/* 4. COMP CARD & BOOKING */}
            {tab === "book" && (
              <>
                <section>
                  <h4>Representation</h4>
                  <p className="impilo-mp-hint">Only in-house models are booked through Impilo. For featured models, the page sends bookings to their own agency, so there's no conflict with other agencies.</p>
                  <div className="impilo-ms-rep">
                    <button type="button" className={p.representation === "inhouse" ? "is-on" : ""} onClick={() => set("representation", "inhouse")}>
                      <strong>In-house</strong><small>An Impilo model. Booked through Impilo: Book buttons, WhatsApp and the booking form.</small>
                    </button>
                    <button type="button" className={p.representation !== "inhouse" ? "is-on" : ""} onClick={() => set("representation", "featured")}>
                      <strong>Featured</strong><small>Featured by Impilo, represented elsewhere. No Impilo booking: “Contact their agency” instead.</small>
                    </button>
                  </div>
                </section>
                {p.representation !== "inhouse" && (
                  <section className="impilo-mp-two">
                    <label>Agency or management<input value={p.agencyName} onChange={(e) => set("agencyName", e.target.value)} placeholder="e.g. Boss Models" /></label>
                    <label>Agency website<input value={p.agencyUrl} onChange={(e) => set("agencyUrl", e.target.value)} placeholder="https://…" /></label>
                    <label>Agency email<input value={p.agencyEmail} onChange={(e) => set("agencyEmail", e.target.value)} placeholder="bookings@agency.co.za" /></label>
                  </section>
                )}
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
                {p.representation === "inhouse" && <section className="impilo-mp-two">
                  <label>Booking email<input value={p.bookingEmail} onChange={(e) => set("bookingEmail", e.target.value)} placeholder={data.options.defaultEmail} /></label>
                  <label>Booking WhatsApp<input value={p.bookingPhone} onChange={(e) => set("bookingPhone", e.target.value)} placeholder={`+${data.options.defaultWhatsapp}`} /></label>
                </section>}
                {p.representation === "inhouse" && <p className="impilo-mp-hint">Leave booking empty to use the agency's ({data.options.defaultEmail}), so Impilo stays in the loop.</p>}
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
                <section>
                  <h4>A second Instagram account</h4>
                  <p className="impilo-mp-hint">For models with two sides, e.g. a modelling account and a styling or makeup account. Both show on the page, side by side, with their combined reach.</p>
                  <div className="impilo-mp-socials">
                    <label>Main account is for<input value={p.instagramLabel || ""} maxLength={40} onChange={(e) => set("instagramLabel", e.target.value)} placeholder="Model" /></label>
                    <span />
                    <label>Second Instagram<input value={p.instagram2 || ""} onChange={(e) => set("instagram2", e.target.value)} placeholder="@handle" /></label>
                    <label>Second account is for<input value={p.instagram2Label || ""} maxLength={40} onChange={(e) => set("instagram2Label", e.target.value)} placeholder="e.g. Styling & makeup" /></label>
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

        {preview && (
          <div className="impilo-ms-preview">
            <div className="impilo-ms-preview-bar">
              <strong>Preview{dirty ? " · with unsaved changes" : ""}</strong>
              <div role="group" aria-label="Screen size">
                <button type="button" className={preview === "desktop" ? "is-on" : ""} onClick={() => setPreview("desktop")}>Desktop</button>
                <button type="button" className={preview === "phone" ? "is-on" : ""} onClick={() => setPreview("phone")}>Phone</button>
              </div>
              <a href={`/editorial/model-preview/${model.id}`} target="_blank" rel="noreferrer">New tab ↗</a>
              {dirty && <button type="button" className="impilo-mp-save" onClick={save} disabled={state.saving}>{state.saving ? "Saving…" : "Save"}</button>}
              <button type="button" className="impilo-ms-preview-close" onClick={() => setPreview(null)}>Back to editing</button>
            </div>
            <div className={`impilo-ms-preview-stage is-${preview}`}>
              <iframe ref={frame} title="Model page preview" src={`/editorial/model-preview/${model.id}`} onLoad={sendDraft} />
            </div>
          </div>
        )}

        {picker && (
          <div className="impilo-ms-picker">
            <MediaPicker key={`${picker.for}-${picker.type}`} type={picker.type} onSelect={picked} onClose={() => setPicker(null)} />
          </div>
        )}
      </div>
    </div>
  );
}

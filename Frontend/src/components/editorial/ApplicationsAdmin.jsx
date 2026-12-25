import React, { useEffect, useState } from "react";
import api from "../../services/api";

// CMS → Models → Applications: people who applied on apply.impilomag.co.za.
// Shortlist, decline, or accept → a draft model page with their photos, comp card and socials.
const STATUS = [
  ["pending", "New"], ["shortlisted", "Shortlisted"], ["approved", "Accepted"], ["rejected", "Declined"],
];
const LABEL = Object.fromEntries(STATUS);
const when = (v) => (v ? new Date(v).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" }) : "");

function Detail({ id, onClose, onChanged, onOpenModel }) {
  const [a, setA] = useState(null);
  const [notes, setNotes] = useState("");
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState({ ok: "", error: "" });
  const [big, setBig] = useState(null);

  const load = () => api.get(`/applications/${id}`).then((r) => { setA(r.data.application); setNotes(r.data.application.notes || ""); })
    .catch((e) => setMsg({ ok: "", error: e.response?.data?.message || "Unable to load the application." }));
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);

  async function setStatus(status) {
    if (status === "rejected" && !window.confirm(`Decline ${a.name}?${notify ? " They'll get a polite email." : ""}`)) return;
    setBusy(status);
    try {
      const r = await api.patch(`/applications/${id}`, { status, notify: notify && ["approved", "rejected"].includes(status) });
      setMsg({ ok: `Marked ${LABEL[status].toLowerCase()}.${r.data.emailed ? " Email sent." : ""}`, error: "" });
      await load(); onChanged();
    } catch (e) { setMsg({ ok: "", error: e.response?.data?.message || "Unable to update." }); }
    setBusy("");
  }

  async function saveNotes() {
    setBusy("notes");
    try { await api.patch(`/applications/${id}`, { notes }); setMsg({ ok: "Notes saved.", error: "" }); onChanged(); }
    catch (e) { setMsg({ ok: "", error: e.response?.data?.message || "Unable to save the notes." }); }
    setBusy("");
  }

  async function accept() {
    setBusy("accept");
    try {
      const r = await api.post(`/applications/${id}/accept`, { notify });
      setMsg({ ok: `Model page created as a draft.${r.data.emailed ? " Welcome email sent." : ""}`, error: "" });
      await load(); onChanged();
      onOpenModel(r.data.articleId);
    } catch (e) { setMsg({ ok: "", error: e.response?.data?.message || "Unable to create the model page." }); }
    setBusy("");
  }

  return (
    <div className="impilo-mp-backdrop" role="dialog" aria-modal="true">
      <div className="impilo-mp impilo-ms impilo-app">
        <header>
          <div>
            <small>MODEL APPLICATION{a ? ` · ${LABEL[a.status].toUpperCase()}` : ""}</small>
            <h3>{a?.name || "…"}</h3>
          </div>
          <button type="button" className="impilo-mp-x" onClick={onClose} aria-label="Close">×</button>
        </header>
        {!a && <p className="impilo-ms-pad">{msg.error || "Loading…"}</p>}
        {a && (
          <div className="impilo-mp-body">
            <section className="impilo-app-top">
              <dl className="impilo-app-facts">
                <div><dt>Applied</dt><dd>{when(a.createdAt)}</dd></div>
                <div><dt>Type</dt><dd>{a.modelType === "InHouse" ? "In-house" : "Featured"}</dd></div>
                <div><dt>Age</dt><dd>{a.age ?? "—"}</dd></div>
                <div><dt>Gender</dt><dd>{a.gender || "—"}</dd></div>
                <div><dt>Email</dt><dd><a href={`mailto:${a.email}`}>{a.email}</a></dd></div>
                <div><dt>Phone</dt><dd><a href={`https://wa.me/${String(a.phone || "").replace(/[^\d]/g, "").replace(/^0/, "27")}`} target="_blank" rel="noreferrer">{a.phone}</a></dd></div>
                {a.stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                {a.weight ? <div><dt>Weight</dt><dd>{a.weight} kg</dd></div> : null}
                {a.agency && <div><dt>Agency</dt><dd>{a.agency}</dd></div>}
                {a.portfolio && <div><dt>Portfolio</dt><dd><a href={a.portfolio} target="_blank" rel="noreferrer">Open ↗</a></dd></div>}
                {Object.entries(a.socials).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd><a href={v} target="_blank" rel="noreferrer">Open ↗</a></dd></div>)}
              </dl>
              {a.bio && <><h4>Bio</h4><p className="impilo-app-bio">{a.bio}</p></>}
              {a.visualArts.length > 0 && <p className="impilo-mp-hint">Also does: {a.visualArts.join(", ")}</p>}
              {a.allergiesOrSkin && <p className="impilo-mp-hint">Allergies / skin: {a.allergiesOrSkin}</p>}
            </section>

            <section>
              <h4>Photos · {a.photos.length}</h4>
              <div className="impilo-app-photos">
                {a.photos.map((p, i) => (
                  <button key={p.url} type="button" onClick={() => setBig(i)}>
                    <img src={p.url} alt={p.label} loading="lazy" />
                    <span>{p.label}</span>
                  </button>
                ))}
              </div>
            </section>

            <section>
              <h4>Notes (only the team sees these)</h4>
              <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Strong runway walk, needs new headshots, call after 20 Jan" />
              <button type="button" className="impilo-mp-add" onClick={saveNotes} disabled={busy === "notes"}>{busy === "notes" ? "Saving…" : "Save notes"}</button>
            </section>
          </div>
        )}
        {a && (
          <footer className="impilo-app-actions">
            {msg.error && <span className="impilo-mp-error">{msg.error}</span>}
            {msg.ok && <span className="impilo-mp-ok">{msg.ok}</span>}
            <label className="impilo-app-notify"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Email them when accepted or declined</label>
            {a.status !== "shortlisted" && a.status !== "approved" && <button type="button" onClick={() => setStatus("shortlisted")} disabled={!!busy}>☆ Shortlist</button>}
            {a.status !== "rejected" && !a.article && <button type="button" onClick={() => setStatus("rejected")} disabled={!!busy}>Decline</button>}
            {a.article
              ? <button type="button" className="impilo-mp-save" onClick={() => onOpenModel(a.article.id)}>Open model page →</button>
              : <button type="button" className="impilo-mp-save" onClick={accept} disabled={!!busy}>{busy === "accept" ? "Creating…" : "Accept → create model page"}</button>}
          </footer>
        )}
        {big !== null && a && (
          <div className="impilo-app-big" onClick={() => setBig(null)} role="presentation">
            <img src={a.photos[big].url} alt={a.photos[big].label} />
            <span>{a.photos[big].label} · {big + 1} / {a.photos.length} · tap to close</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ApplicationsAdmin({ onOpenModel, onCounts }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("pending");
  const [open, setOpen] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    api.get("/applications").then((r) => { setData(r.data); onCounts?.(r.data.counts); })
      .catch((e) => setError(e.response?.status === 404
        ? "Applications aren't on the server yet: deploy the backend."
        : e.response?.data?.message || "Unable to load applications."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload]);

  const list = (data?.applications || []).filter((a) => filter === "all" || a.status === filter);

  return (
    <div className="impilo-models-admin">
      <div className="impilo-models-admin-bar">
        <p>
          Applications from <a href="https://apply.impilomag.co.za" target="_blank" rel="noreferrer">apply.impilomag.co.za</a>.
          Shortlist the ones you like. <strong>Accept</strong> creates a draft model page with their photos, measurements and socials, ready for you to finish and publish.
        </p>
      </div>
      {error && <p className="impilo-models-error">{error}</p>}
      {!data && !error && <p className="impilo-models-empty">Loading applications…</p>}
      {data && (
        <>
          <div className="impilo-models-filters" role="tablist">
            {[...STATUS, ["all", "All"]].map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={filter === id} className={filter === id ? "is-on" : ""} onClick={() => setFilter(id)}>
                {label} ({data.counts[id] ?? 0})
              </button>
            ))}
          </div>
          {list.length === 0 ? (
            <p className="impilo-models-empty">{filter === "pending" ? "No new applications." : "Nothing here."}</p>
          ) : (
            <div className="impilo-models-grid">
              {list.map((a) => (
                <article key={a.id} className="impilo-model-tile">
                  <button type="button" className="impilo-model-photo" onClick={() => setOpen(a.id)} aria-label={`Open ${a.name}`}>
                    {a.photo ? <img src={a.photo} alt="" loading="lazy" /> : <span>{a.name.slice(0, 1)}</span>}
                    <em className={`is-app-${a.status}`}>{LABEL[a.status]}</em>
                  </button>
                  <strong>{a.name}</strong>
                  <small>{[a.age && `${a.age}`, a.height, a.modelType === "InHouse" ? "In-house" : "Featured"].filter(Boolean).join(" · ")}</small>
                  <small>Applied {when(a.createdAt)}{a.hasNotes ? " · 📝" : ""}{a.articleId ? " · has a page" : ""}</small>
                </article>
              ))}
            </div>
          )}
        </>
      )}
      {open && <Detail id={open} onClose={() => setOpen(null)} onChanged={() => setReload((n) => n + 1)} onOpenModel={(articleId) => { setOpen(null); onOpenModel(articleId); }} />}
    </div>
  );
}

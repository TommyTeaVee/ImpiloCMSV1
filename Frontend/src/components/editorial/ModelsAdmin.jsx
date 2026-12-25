import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";
import ModelProfileEditor from "./ModelProfileEditor.jsx";
import ApplicationsAdmin from "./ApplicationsAdmin.jsx";

// CMS → Models. A model is an article in the "Model Editorial" (or "Model Comp Card") layout.
// Publishing it puts the model on the models page of co.impilomag.co.za (it reads /api/models).

const STATUS_LABEL = { DRAFT: "Draft", IN_REVIEW: "In review", APPROVED: "Approved", PUBLISHED: "Live", ARCHIVED: "Archived" };
const when = (v) => (v ? new Date(v).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" }) : "");

// Two views: the models, and the applications from apply.impilomag.co.za
export default function ModelsAdmin() {
  const [view, setView] = useState("models");
  const [openId, setOpenId] = useState(null);
  const [appCounts, setAppCounts] = useState(null);

  useEffect(() => {
    api.get("/applications").then((r) => setAppCounts(r.data.counts)).catch(() => {});
  }, []);

  return (
    <div className="impilo-models-shell">
      <nav className="impilo-models-views" role="tablist">
        <button type="button" role="tab" aria-selected={view === "models"} className={view === "models" ? "is-on" : ""} onClick={() => setView("models")}>Models</button>
        <button type="button" role="tab" aria-selected={view === "applications"} className={view === "applications" ? "is-on" : ""} onClick={() => setView("applications")}>
          Applications{appCounts?.pending ? <b>{appCounts.pending} new</b> : null}
        </button>
      </nav>
      {view === "models"
        ? <ModelsList openId={openId} onOpened={() => setOpenId(null)} />
        : <ApplicationsAdmin onCounts={setAppCounts} onOpenModel={(id) => { setOpenId(id); setView("models"); }} />}
    </div>
  );
}

function ModelsList({ openId, onOpened }) {
  const navigate = useNavigate();
  const [models, setModels] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [editing, setEditing] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    api
      .get("/models/admin")
      .then((r) => alive && setModels(r.data.models || []))
      .catch((err) =>
        alive &&
        setError(
          err.response?.status === 404
            ? "Models aren't on the server yet: deploy the backend (git pull, pm2 restart backend-CMS)."
            : err.response?.data?.message || "Unable to load models."
        )
      );
    return () => { alive = false; };
  }, [reload]);

  // opened from an application ("Accept → create model page")
  useEffect(() => {
    if (!openId || !models) return;
    const m = models.find((x) => x.id === openId);
    if (m) { setEditing(m); onOpened(); }
  }, [openId, models, onOpened]);

  const live = (models || []).filter((m) => m.status === "PUBLISHED").length;
  const shown = (models || []).filter((m) => filter === "ALL" || (filter === "LIVE" ? m.status === "PUBLISHED" : m.status !== "PUBLISHED"));

  return (
    <div className="impilo-models-admin">
      <div className="impilo-models-admin-bar">
        <p>
          Each model is an article in the <strong>Model Editorial</strong> layout. <strong>Publish</strong> it and the
          model gets their own page (<a href="/models" target="_blank" rel="noreferrer">impilomag.co.za/models</a>) and appears on <a href="https://co.impilomag.co.za/models.html" target="_blank" rel="noreferrer">co.impilomag.co.za</a>.
          Click a model to edit the whole page: <strong>Cover</strong>, <strong>Editorial</strong>, <strong>Portfolio</strong>, and <strong>Comp card &amp; booking</strong>. ● = cover not set up yet.
        </p>
        <button type="button" className="impilo-models-new" onClick={() => navigate("/editorial/new?layout=MODEL_EDITORIAL")}>
          + New model
        </button>
      </div>

      {error && <p className="impilo-models-error">{error}</p>}
      {!models && !error && <p className="impilo-models-empty">Loading models…</p>}

      {models && (
        <>
          <div className="impilo-models-filters" role="tablist">
            {[["ALL", `All (${models.length})`], ["LIVE", `Live (${live})`], ["DRAFTS", `Not live yet (${models.length - live})`]].map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={filter === id} className={filter === id ? "is-on" : ""} onClick={() => setFilter(id)}>
                {label}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <p className="impilo-models-empty">
              {models.length === 0
                ? "No models yet. Click “+ New model”, or run the import script on the server (scripts/import-models.js)."
                : "Nothing here."}
            </p>
          ) : (
            <div className="impilo-models-grid">
              {shown.map((m) => (
                <article key={m.id} className="impilo-model-tile">
                  <button type="button" className="impilo-model-photo" onClick={() => setEditing(m)} aria-label={`Edit ${m.name}`}>
                    {m.photo ? <img src={m.photo} alt="" loading="lazy" /> : <span>{m.name.slice(0, 1)}</span>}
                    <em className={`is-${String(m.status).toLowerCase()}`}>{STATUS_LABEL[m.status] || m.status}</em>
                  </button>
                  <strong>{m.name}</strong>
                  <span className={`impilo-model-rep is-${m.representation || "featured"}`}>{m.representation === "inhouse" ? "In-house · booked by Impilo" : "Featured · not booked by Impilo"}</span>
                  <small>{m.status === "PUBLISHED" ? `Live since ${when(m.publishedAt)}` : `Edited ${when(m.updatedAt)}`}</small>
                  <div className="impilo-model-actions">
                    <button type="button" onClick={() => setEditing(m)}>Edit model{m.hasProfile ? "" : " ●"}</button>
                    <a href={`/editorial/model-preview/${m.id}`} target="_blank" rel="noreferrer">Preview</a>
                    {m.status === "PUBLISHED" && <a href={`/models/${m.slug}`} target="_blank" rel="noreferrer">Live ↗</a>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
      {editing && <ModelProfileEditor model={editing} onClose={() => setEditing(null)} onSaved={() => setReload((n) => n + 1)} />}
    </div>
  );
}

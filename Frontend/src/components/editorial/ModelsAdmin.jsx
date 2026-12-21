import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";

// CMS → Models. A model is an article in the "Model Editorial" (or "Model Comp Card") layout.
// Publishing it puts the model on the models page of co.impilomag.co.za (it reads /api/models).

const STATUS_LABEL = { DRAFT: "Draft", IN_REVIEW: "In review", APPROVED: "Approved", PUBLISHED: "Live", ARCHIVED: "Archived" };
const when = (v) => (v ? new Date(v).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" }) : "");

export default function ModelsAdmin() {
  const navigate = useNavigate();
  const [models, setModels] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("ALL");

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
  }, []);

  const live = (models || []).filter((m) => m.status === "PUBLISHED").length;
  const shown = (models || []).filter((m) => filter === "ALL" || (filter === "LIVE" ? m.status === "PUBLISHED" : m.status !== "PUBLISHED"));
  const open = (m) => navigate(`/editorial/new?articleId=${m.id}`);

  return (
    <div className="impilo-models-admin">
      <div className="impilo-models-admin-bar">
        <p>
          Each model is an article in the <strong>Model Editorial</strong> layout. <strong>Publish</strong> it and the
          model appears on <a href="https://co.impilomag.co.za/models.html" target="_blank" rel="noreferrer">co.impilomag.co.za/models</a>.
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
                  <button type="button" className="impilo-model-photo" onClick={() => open(m)} aria-label={`Edit ${m.name}`}>
                    {m.photo ? <img src={m.photo} alt="" loading="lazy" /> : <span>{m.name.slice(0, 1)}</span>}
                    <em className={`is-${String(m.status).toLowerCase()}`}>{STATUS_LABEL[m.status] || m.status}</em>
                  </button>
                  <strong>{m.name}</strong>
                  <small>{m.status === "PUBLISHED" ? `Live since ${when(m.publishedAt)}` : `Edited ${when(m.updatedAt)}`}</small>
                  <div className="impilo-model-actions">
                    <button type="button" onClick={() => open(m)}>Edit</button>
                    {m.status === "PUBLISHED" && <a href={`/articles/${m.slug}`} target="_blank" rel="noreferrer">View</a>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

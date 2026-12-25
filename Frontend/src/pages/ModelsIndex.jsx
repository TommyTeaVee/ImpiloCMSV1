import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useInitialData } from "../initialData";
import { getModels, CATEGORY_LABELS } from "../services/models";

// impilomag.co.za/models — every Impilo model as a magazine cover. Featured models first (CMS → Models → Profile).
export default function ModelsIndex() {
  const initial = useInitialData("models");
  const [models, setModels] = useState(initial || null);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    if (!initial) getModels().then(setModels).catch(() => setModels([]));
    if (typeof document !== "undefined") document.title = "Impilo Models";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cats = useMemo(() => [...new Set((models || []).flatMap((m) => m.categories || []))], [models]);
  const shown = (models || []).filter((m) => filter === "all" || (m.categories || []).includes(filter));

  return (
    <main className="imd imd-index">
      <header className="imd-index-head">
        <span className="imd-mast">IMPILO</span>
        <span className="imd-kicker">MODELS · JOHANNESBURG</span>
        <h1>The faces of Impilo</h1>
        <p>South African talent for runway, editorial, commercial and brand campaigns. Every model has a cover, a story and a full portfolio. Book directly through Impilo Models.</p>
        <div className="imd-index-cta">
          <a className="imd-btn is-gold" href="mailto:agency@impilomag.co.za?subject=Casting%20enquiry">Casting enquiry</a>
          <a className="imd-btn is-ghost" href="https://reg.impilomag.co.za" target="_blank" rel="noopener noreferrer">Become an Impilo model</a>
        </div>
        {cats.length > 1 && (
          <div className="imd-filter" role="group" aria-label="Filter models">
            <button type="button" className={filter === "all" ? "is-on" : ""} onClick={() => setFilter("all")}>All</button>
            {cats.map((c) => (
              <button key={c} type="button" className={filter === c ? "is-on" : ""} onClick={() => setFilter(c)}>{CATEGORY_LABELS[c] || c}</button>
            ))}
          </div>
        )}
      </header>

      {models === null ? (
        <p className="imd-center imd-muted">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="imd-center imd-muted">New faces coming soon.</p>
      ) : (
        <div className="imd-covers">
          {shown.map((m) => (
            <Link key={m.slug} to={`/models/${m.slug}`} className={`imd-mini-cover${m.featured ? " is-featured" : ""}`}>
              {m.photo && <img src={m.photo} alt={m.name} loading="lazy" />}
              <span className="imd-mini-mast">IMPILO</span>
              {m.featured && <span className="imd-mini-flag">COVER STAR</span>}
              <span className="imd-mini-foot">
                <strong>{m.name}</strong>
                {m.subtitle && <small>{m.subtitle}</small>}
                {m.location && <em>{m.location}</em>}
              </span>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}

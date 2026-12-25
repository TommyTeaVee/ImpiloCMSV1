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
  const [rep, setRep] = useState("all");
  const hasBoth = (models || []).some((m) => m.representation === "inhouse") && (models || []).some((m) => m.representation !== "inhouse");
  const shown = (models || [])
    .filter((m) => rep === "all" || (rep === "inhouse" ? m.representation === "inhouse" : m.representation !== "inhouse"))
    .filter((m) => filter === "all" || (m.categories || []).includes(filter));

  return (
    <main className="imd imd-index">
      <header className="imd-index-head">
        <span className="imd-mast">IMPILO</span>
        <span className="imd-kicker">MODELS · JOHANNESBURG</span>
        <h1>The faces of Impilo</h1>
        <p>South African talent for runway, editorial, commercial and brand campaigns. Every model has a cover, a story and a full portfolio. Impilo models are booked directly through Impilo; featured talent through their own agencies.</p>
        <div className="imd-index-cta">
          <a className="imd-btn is-gold" href="mailto:agency@impilomag.co.za?subject=Casting%20enquiry">Casting enquiry</a>
          <a className="imd-btn is-ghost" href="https://reg.impilomag.co.za" target="_blank" rel="noopener noreferrer">Become an Impilo model</a>
        </div>
        {hasBoth && (
          <div className="imd-filter is-rep" role="group" aria-label="Show">
            <button type="button" className={rep === "all" ? "is-on" : ""} onClick={() => setRep("all")}>Everyone</button>
            <button type="button" className={rep === "inhouse" ? "is-on" : ""} onClick={() => setRep("inhouse")}>Impilo models · bookable</button>
            <button type="button" className={rep === "featured" ? "is-on" : ""} onClick={() => setRep("featured")}>Featured talent</button>
          </div>
        )}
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
              <span className={`imd-mini-rep is-${m.representation === "inhouse" ? "inhouse" : "featured"}`}>{m.representation === "inhouse" ? "IMPILO MODEL" : "FEATURED"}</span>
              <span className="imd-mini-foot">
                <strong>{m.name}</strong>
                {m.subtitle && <small>{m.subtitle}</small>}
                {m.location && <em>{m.location}</em>}
                {m.representation !== "inhouse" && m.instagram && (m.instagram.match(/instagram\.com\/([A-Za-z0-9._]+)/i) || [])[1] && (
                  <i className="imd-mini-ig">@{(m.instagram.match(/instagram\.com\/([A-Za-z0-9._]+)/i) || [])[1]}</i>
                )}
              </span>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}

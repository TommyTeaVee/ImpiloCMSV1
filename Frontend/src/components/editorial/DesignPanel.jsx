import React from "react";
import { EDITORIAL_TEMPLATES, EDITORIAL_THEMES } from "../../lib/editorialDesign";

// Editor sidebar: how the story looks, in three choices (layout, colour, text columns).
// It replaces the old template list, theme grid and the separate "Layout Builder" pop-up, which
// overlapped: the builder stamped text columns on every block, so side-by-side columns ended up
// split again into four narrow ones.
// A small drawing of each layout, so editors can see the shape before choosing it.
const LAYOUT_SKETCHES = {
  EDITORIAL_FEATURE: [["img", 3], ["txt", 1, "txt", 1], ["quote", 2], ["txt", 1, "txt", 1]],
  PROFILE: [["img-tall", 1, "txt", 1], ["quote", 2], ["txt", 1, "txt", 1]],
  BRAND_POWER: [["txt", 2], ["video", 3], ["txt", 1, "txt", 1], ["box", 2]],
  EDUCATIONAL: [["img", 2], ["drop", 2], ["txt", 1, "txt", 1], ["box", 2]],
  MEDIA_FEATURE: [["video", 3], ["txt", 2], ["img", 1, "txt", 1]],
  PORTFOLIO: [["img", 1, "img", 1, "img", 1], ["quote", 2], ["img", 1, "img", 1, "img", 1]],
  MODEL_EDITORIAL: [["img", 3], ["quote", 2], ["round", 3, "txt", 3], ["img", 1, "img", 1, "img", 1]],
  COMP_CARD: [["img-tall", 1, "stats", 3], ["img", 1, "img", 1, "img", 1, "img", 1]],
  COVER_STORY: [["cover", 3], ["drop", 2], ["txt", 2]],
  LOOKBOOK: [["img-tall", 1, "img", 3], ["quote", 2], ["img", 3, "img-tall", 1]],
  SPREAD: [["img-tall", 1, "txt", 3], ["img-tall", 1, "txt", 3]],
  INTERVIEW: [["img-tall", 1, "txt", 3], ["q", 2], ["txt", 2], ["q", 2]],
  NEWS_REPORT: [["red", 2], ["txt", 1], ["img", 3], ["txt", 1, "txt", 1]],
  TIMELINE: [["dot", 2, "txt", 1], ["txt", 1, "dot", 2], ["dot", 2, "txt", 1]],
  LIST_GUIDE: [["num", 3, "txt", 3], ["num", 3, "txt", 3], ["num", 3, "txt", 3]],
  LONGREAD: [["img", 3], ["drop", 2], ["chap", 2], ["txt", 1, "quote", 1]],
  ARTIST_FEATURE: [["cover", 3], ["q", 2], ["frame", 1, "frame", 1, "frame", 1], ["box", 2]],
};

// Layouts grouped by what the story is, so the list stays easy to scan.
const LAYOUT_GROUPS = [
  { name: "Stories", ids: ["EDITORIAL_FEATURE", "COVER_STORY", "SPREAD", "LONGREAD", "EDUCATIONAL", "BRAND_POWER"] },
  { name: "People", ids: ["PROFILE", "INTERVIEW", "ARTIST_FEATURE", "MODEL_EDITORIAL", "COMP_CARD"] },
  { name: "Pictures & media", ids: ["PORTFOLIO", "LOOKBOOK", "MEDIA_FEATURE"] },
  { name: "News & explainers", ids: ["NEWS_REPORT", "TIMELINE", "LIST_GUIDE"] },
];

function LayoutSketch({ id }) {
  const rows = LAYOUT_SKETCHES[id] || LAYOUT_SKETCHES.EDITORIAL_FEATURE;
  return (
    <span className="impilo-layout-sketch" aria-hidden="true">
      {rows.map((row, r) => {
        const cells = [];
        for (let i = 0; i < row.length; i += 2) cells.push([row[i], row[i + 1]]);
        return (
          <span key={r} className="row">
            {cells.map(([kind, size], c) => (
              <i key={c} className={`k-${kind} h-${size}`} />
            ))}
          </span>
        );
      })}
    </span>
  );
}

export default function DesignPanel({ layoutTemplate, themeId, textColumns, onLayout, onTheme, onColumns, onPreview }) {
  return (
    <div className="impilo-design-panel impilo-design-steps">
      <div className="impilo-design-panel-heading">
        <span>EDITORIAL DESIGN</span>
        <h2>How the story looks</h2>
      </div>

      <p className="impilo-design-panel-copy">
        Three choices. Your words and pictures stay as they are; only their arrangement and colour change.
      </p>

      {/* 1. LAYOUT */}
      <section className="impilo-design-step" aria-labelledby="design-step-layout">
        <h3 id="design-step-layout"><b>1</b> Layout</h3>
        {LAYOUT_GROUPS.map((group) => (
        <div key={group.name} className="impilo-layout-group">
        <span className="impilo-layout-group-name">{group.name}</span>
        <div className="impilo-layout-cards" role="radiogroup" aria-label={`Layout: ${group.name}`}>
          {group.ids.map((id) => EDITORIAL_TEMPLATES[id]).filter(Boolean).map((template) => (
            <button
              key={template.id}
              type="button"
              role="radio"
              aria-checked={layoutTemplate === template.id}
              className={layoutTemplate === template.id ? "is-selected" : ""}
              onClick={() => onLayout(template.id)}
            >
              <LayoutSketch id={template.id} />
              <span>
                <strong>{template.name}</strong>
                <small>{template.description}</small>
              </span>
            </button>
          ))}
        </div>
        </div>
        ))}
      </section>

      {/* 2. COLOUR */}
      <section className="impilo-design-step" aria-labelledby="design-step-colour">
        <h3 id="design-step-colour">
          <b>2</b> Colour <em>{EDITORIAL_THEMES[themeId]?.name || "Neutral"}</em>
        </h3>
        <div className="impilo-colour-swatches" role="radiogroup" aria-label="Colour">
          {Object.values(EDITORIAL_THEMES).map((theme) => (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={themeId === theme.id}
              title={`${theme.name}: ${theme.description}`}
              className={themeId === theme.id ? "is-selected" : ""}
              onClick={() => onTheme(theme.id)}
            >
              <span className="impilo-colour-chip" aria-hidden="true">
                <i style={{ background: theme.header }} />
                <i style={{ background: theme.accentStrong }} />
                <i style={{ background: theme.paper }} />
              </span>
              <span className="impilo-colour-name">{theme.name}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 3. TEXT COLUMNS */}
      <section className="impilo-design-step" aria-labelledby="design-step-columns">
        <h3 id="design-step-columns"><b>3</b> Text columns</h3>
        <div className="impilo-columns-switch" role="radiogroup" aria-label="Text columns">
          {[1, 2, 3].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={textColumns === n}
              className={textColumns === n ? "is-selected" : ""}
              onClick={() => onColumns(n)}
            >
              <span className={`impilo-columns-glyph cols-${n}`} aria-hidden="true">
                {Array.from({ length: n }, (_, i) => <i key={i} />)}
              </span>
              {n}
            </button>
          ))}
        </div>
        <small className="impilo-design-hint">
          For full-width text on computers. Phones always show one column.
        </small>
      </section>

      <button type="button" className="impilo-design-preview" onClick={onPreview}>
        See how it looks →
      </button>
    </div>
  );
}

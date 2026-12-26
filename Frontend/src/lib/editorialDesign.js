// IMPILO editorial design: the ONE list of page themes and article layouts.
//
// Before this file there were five copies (the editor, the article preview, the magazine page
// renderer, editorialThemeConfig.js and editorialTemplates.js) with different colours and different
// options, so an article could look one way in the editor and another in the magazine.
// Everything now imports from here. editorialThemeConfig.js and editorialTemplates.js are kept as
// thin re-exports so older imports keep working.
//
// Where an article keeps its design: every block's content.editorialLayout = { template, theme, role }.
// The editor stamps template + theme on EVERY block when saving, so any block can be read.

/* ------------------------------------------------------------------ themes */

// Colour roles:
//   accent        rules, labels, links          accentStrong  strong accents, drop caps, bars
//   soft          tinted panels (callouts)      surface       editor swatch / light page tint
//   paper         page background               ink / muted   text
//   header        article header band           headerInk     text on the header band
export const EDITORIAL_THEMES = {
  NEUTRAL: {
    id: "NEUTRAL", name: "Neutral", description: "White editorial page with restrained gold accents.",
    accent: "#a58216", accentStrong: "#d4af37", soft: "#f1eee8", surface: "#f7f3ee", paper: "#fffdf9",
    ink: "#161616", muted: "#666666", header: "#f7f3ee", headerInk: "#151515",
  },
  SIGNATURE_GOLD: {
    id: "SIGNATURE_GOLD", name: "Signature Gold", description: "IMPILO's core luxury finish.",
    accent: "#9a7511", accentStrong: "#d4af37", soft: "#f3e8bf", surface: "#f8f2df", paper: "#fffdf8",
    ink: "#17130b", muted: "#6f654e", header: "#f4ecd4", headerInk: "#16130c",
  },
  NOIR: {
    id: "NOIR", name: "Noir", description: "Black editorial accents on a white page.",
    accent: "#242424", accentStrong: "#111111", soft: "#e9e9e9", surface: "#f3f3f3", paper: "#ffffff",
    ink: "#111111", muted: "#646464", header: "#151515", headerInk: "#ffffff",
  },
  RED_WINE: {
    id: "RED_WINE", name: "Red Wine", description: "Dramatic accent for culture and showbiz.",
    accent: "#7a0c0c", accentStrong: "#4e0707", soft: "#efdddd", surface: "#f8eded", paper: "#fffafa",
    ink: "#1c1111", muted: "#765e5e", header: "#7a0c0c", headerInk: "#ffffff",
  },
  DARK_BLUE: {
    id: "DARK_BLUE", name: "Dark Blue", description: "Cinema, technology and serious features.",
    accent: "#0b2a55", accentStrong: "#021027", soft: "#e2ecf6", surface: "#eef4fa", paper: "#fbfdff",
    ink: "#0e1721", muted: "#617080", header: "#0b2a55", headerInk: "#ffffff",
  },
  EMERALD: {
    id: "EMERALD", name: "Emerald", description: "Growth, heritage and premium natural themes.",
    accent: "#008c5b", accentStrong: "#062e2a", soft: "#dcefe7", surface: "#edf8f3", paper: "#fbfffd",
    ink: "#102019", muted: "#60786e", header: "#062e2a", headerInk: "#ffffff",
  },
  PURPLE: {
    id: "PURPLE", name: "Purple Silk", description: "Creative identity and fashion-forward work.",
    accent: "#6f3697", accentStrong: "#341147", soft: "#eadcf0", surface: "#f5eff8", paper: "#fffaff",
    ink: "#1b1020", muted: "#6f5f75", header: "#341147", headerInk: "#ffffff",
  },
  LIME: {
    id: "LIME", name: "Lime", description: "Youth culture, innovation and energetic features.",
    accent: "#697d16", accentStrong: "#b8d232", soft: "#e9f1bd", surface: "#f4f8df", paper: "#fefff7",
    ink: "#172006", muted: "#687348", header: "#283001", headerInk: "#ffffff",
  },
  BROWN_NUDE: {
    id: "BROWN_NUDE", name: "Brown & Nude", description: "Warm tones for model portfolios and portraits.",
    accent: "#8a5a44", accentStrong: "#4a3028", soft: "#e8d3c3", surface: "#f6ede5", paper: "#fffaf6",
    ink: "#2c211c", muted: "#786459", header: "#4a3028", headerInk: "#ffffff",
  },
  SILVER: {
    id: "SILVER", name: "Silver", description: "Industrial luxe with a cool finish.",
    accent: "#667078", accentStrong: "#34383d", soft: "#e4e7e9", surface: "#f1f2f3", paper: "#ffffff",
    ink: "#1a1d20", muted: "#646b71", header: "#34383d", headerInk: "#ffffff",
  },
};

export const DEFAULT_THEME_ID = "NEUTRAL";
// Game pages historically defaulted to gold; kept so existing game pages do not change colour.
export const DEFAULT_EDITORIAL_THEME = "SIGNATURE_GOLD";

/* ------------------------------------------------------------------ layouts */

export const EDITORIAL_TEMPLATES = {
  EDITORIAL_FEATURE: {
    id: "EDITORIAL_FEATURE", name: "Editorial Feature", shortName: "Feature",
    description: "Hero-led feature with editorial columns and a pull quote.",
    eyebrow: "IMPILO EDITORIAL", ribbon: "FEATURE",
  },
  PROFILE: {
    id: "PROFILE", name: "Profile / Model", shortName: "Profile",
    description: "Portrait-led profile with biography columns and quote treatment.",
    eyebrow: "PROFILE / EDITORIAL", ribbon: "THE PROFILE",
  },
  BRAND_POWER: {
    id: "BRAND_POWER", name: "Brand Power", shortName: "Brand",
    description: "Thought-leadership layout with insight panels and media.",
    eyebrow: "BRAND POWER", ribbon: "BRAND POWER",
  },
  EDUCATIONAL: {
    id: "EDUCATIONAL", name: "Educational / Essay", shortName: "Insight",
    description: "Structured essay with sections, columns and key ideas.",
    eyebrow: "IMPILO INSIGHT", ribbon: "INSIGHT",
  },
  MEDIA_FEATURE: {
    id: "MEDIA_FEATURE", name: "Media Feature", shortName: "Media",
    description: "Mixed-media story built around video, image and editorial text.",
    eyebrow: "IMPILO MEDIA", ribbon: "WATCH · LISTEN · READ",
  },
  PORTFOLIO: {
    id: "PORTFOLIO", name: "Visual Portfolio", shortName: "Portfolio",
    description: "Image-forward composition for models, photographers and visual work.",
    eyebrow: "VISUAL PORTFOLIO", ribbon: "PORTFOLIO",
  },
  // ---- layouts drawn by LayoutFlow (components/editorial/LayoutFlow.jsx), the same on the editor
  // preview, the magazine and the web article. They arrange blocks by type and order, so editors
  // only write and add pictures: no roles to set.
  MODEL_EDITORIAL: {
    id: "MODEL_EDITORIAL", name: "Model Editorial", shortName: "Model",
    description: "A model's feature: wide hero, statement quote, round portrait beside the bio, then a photo grid.",
    eyebrow: "IMPILO MODELS", ribbon: "THE MODEL", flow: true, imageLed: true,
  },
  COMP_CARD: {
    id: "COMP_CARD", name: "Model Comp Card", shortName: "Comp card",
    description: "Agency card: big photo, stats (Height: 174 cm, one per line) and a strip of looks.",
    eyebrow: "IMPILO MODELS", ribbon: "COMP CARD", flow: true, imageLed: true,
  },
  COVER_STORY: {
    id: "COVER_STORY", name: "Cover Story", shortName: "Cover",
    description: "The first picture becomes a full cover with the headline on it, then a drop-cap story.",
    eyebrow: "COVER STORY", ribbon: "COVER STORY", flow: true,
  },
  LOOKBOOK: {
    id: "LOOKBOOK", name: "Lookbook", shortName: "Lookbook",
    description: "Pictures first: a mosaic of looks with short captions and statement lines between them.",
    eyebrow: "THE LOOKBOOK", ribbon: "LOOKBOOK", flow: true, imageLed: true,
  },
  SPREAD: {
    id: "SPREAD", name: "Magazine Spread", shortName: "Spread",
    description: "Print-style double page: one tall picture on the left, the story on the right.",
    eyebrow: "IMPILO EDITORIAL", ribbon: "THE SPREAD", flow: true,
  },
  INTERVIEW: {
    id: "INTERVIEW", name: "Interview / Q&A", shortName: "Q&A",
    description: "Portrait and intro, then each heading is a question and the text under it the answer.",
    eyebrow: "IN CONVERSATION", ribbon: "Q&A", flow: true,
  },
  NEWS_REPORT: {
    id: "NEWS_REPORT", name: "News Report", shortName: "News",
    description: "Hard news: bold standfirst, picture, two-column copy and a key-facts box.",
    eyebrow: "IMPILO NEWS", ribbon: "REPORT", flow: true,
  },
  TIMELINE: {
    id: "TIMELINE", name: "Timeline", shortName: "Timeline",
    description: "Each heading is a date or moment on a vertical line, with its story beside it.",
    eyebrow: "HOW IT HAPPENED", ribbon: "TIMELINE", flow: true,
  },
  LIST_GUIDE: {
    id: "LIST_GUIDE", name: "List / Guide", shortName: "List",
    description: "Numbered items: every heading becomes 01, 02, 03 with its picture and text.",
    eyebrow: "THE GUIDE", ribbon: "THE LIST", flow: true,
  },
  ARTIST_FEATURE: {
    id: "ARTIST_FEATURE", name: "Artist Feature", shortName: "Artist",
    description: "For painters, illustrators and makers: artwork cover, interview (headings ending in ? become questions), framed gallery of works with captions, and an About the artist card.",
    eyebrow: "ARTIST FEATURE", ribbon: "THE ARTIST", flow: true,
  },
  LONGREAD: {
    id: "LONGREAD", name: "Longread / Report", shortName: "Longread",
    description: "Long journalism: wide opener, drop cap, numbered chapters, quotes in the margin.",
    eyebrow: "THE LONG READ", ribbon: "LONGREAD", flow: true,
  },
};

export const DEFAULT_TEMPLATE_ID = "EDITORIAL_FEATURE";

// Layouts that existed in an older file but were never supported by the preview or the magazine:
// articles saved with them are shown with the closest supported layout.
const TEMPLATE_ALIASES = {
  MODEL_ALBUM: "MODEL_EDITORIAL",
  FASHION_RUNWAY: "LOOKBOOK",
  PHOTO_ESSAY: "LOOKBOOK",
};

/** Layouts drawn by LayoutFlow (the same on every screen). */
export const isFlowTemplate = (id) => Boolean(EDITORIAL_TEMPLATES[id]?.flow);
/** Picture-led layouts: the magazine puts fewer words on each page for these. */
export const isImageLedTemplate = (id) =>
  ["PORTFOLIO", "MODEL_ALBUM", "PHOTO_ESSAY", "FASHION_RUNWAY"].includes(id) || Boolean(EDITORIAL_TEMPLATES[id]?.imageLed);

export function resolveTemplateId(id) {
  if (EDITORIAL_TEMPLATES[id]) return id;
  if (TEMPLATE_ALIASES[id]) return TEMPLATE_ALIASES[id];
  return DEFAULT_TEMPLATE_ID;
}

export function resolveThemeId(id, fallback = DEFAULT_THEME_ID) {
  return EDITORIAL_THEMES[id] ? id : fallback;
}

// Block structure each layout starts with: [type, role, starter text].
export const EDITORIAL_BLUEPRINTS = {
  EDITORIAL_FEATURE: [
    ["TEXT", "eyebrow", "IMPILO EDITORIAL"], ["HEADING", "title", ""], ["TEXT", "deck", ""],
    ["IMAGE", "hero", ""], ["TEXT", "body-left", ""], ["TEXT", "body-right", ""],
    ["QUOTE", "pull-quote", ""], ["HEADING", "section-heading", "The Story Continues"],
    ["TEXT", "body-left", ""], ["TEXT", "body-right", ""], ["IMAGE", "inline-image", ""],
  ],
  PROFILE: [
    ["TEXT", "eyebrow", "PROFILE / EDITORIAL"], ["HEADING", "title", ""], ["TEXT", "deck", ""],
    ["IMAGE", "portrait-hero", ""], ["QUOTE", "signature-quote", ""],
    ["HEADING", "section-heading", "Editorial Biography"], ["TEXT", "body-left", ""], ["TEXT", "body-right", ""],
    ["HEADING", "section-heading", "Career & Direction"], ["TEXT", "body-left", ""], ["TEXT", "body-right", ""],
    ["IMAGE", "portrait-small", ""],
  ],
  BRAND_POWER: [
    ["TEXT", "eyebrow", "BRAND POWER"], ["HEADING", "title", ""], ["TEXT", "deck", ""], ["TEXT", "body-full", ""],
    ["VIDEO", "hero-video", ""], ["HEADING", "section-heading", "Value Is Framed"],
    ["TEXT", "body-left", ""], ["TEXT", "body-right", ""], ["QUOTE", "pull-quote", ""], ["TEXT", "body-full", ""],
    ["HEADING", "insight-heading", "Perspective as Competitive Edge"], ["TEXT", "callout", ""],
  ],
  EDUCATIONAL: [
    ["TEXT", "eyebrow", "IMPILO INSIGHT"], ["HEADING", "title", ""], ["TEXT", "deck", ""], ["IMAGE", "hero", ""],
    ["TEXT", "dropcap", ""], ["HEADING", "section-heading", ""], ["TEXT", "body-left", ""], ["TEXT", "body-right", ""],
    ["QUOTE", "pull-quote", ""], ["HEADING", "section-heading", "Key Considerations"], ["TEXT", "callout", ""],
    ["TEXT", "body-full", ""],
  ],
  MEDIA_FEATURE: [
    ["TEXT", "eyebrow", "IMPILO MEDIA"], ["HEADING", "title", ""], ["TEXT", "deck", ""], ["VIDEO", "hero-video", ""],
    ["TEXT", "body-full", ""], ["IMAGE", "split-image", ""], ["TEXT", "body-right", ""], ["QUOTE", "pull-quote", ""],
    ["TEXT", "body-full", ""],
  ],
  PORTFOLIO: [
    ["TEXT", "eyebrow", "VISUAL PORTFOLIO"], ["HEADING", "title", ""], ["TEXT", "deck", ""],
    ["IMAGE", "gallery-1", ""], ["IMAGE", "gallery-2", ""], ["IMAGE", "gallery-3", ""], ["IMAGE", "gallery-4", ""],
    ["QUOTE", "gallery-quote", ""], ["IMAGE", "gallery-5", ""], ["IMAGE", "gallery-6", ""],
  ],
  MODEL_EDITORIAL: [
    ["TEXT", "eyebrow", "IMPILO MODELS"], ["HEADING", "title", ""], ["TEXT", "deck", ""],
    ["IMAGE", "hero", ""], ["QUOTE", "pull-quote", ""], ["IMAGE", "portrait", ""],
    ["TEXT", "body-full", ""], ["HEADING", "section-heading", "Interests & Vision"], ["TEXT", "body-full", ""],
    ["HEADING", "section-heading", "Gallery"], ["IMAGE", "gallery", ""], ["IMAGE", "gallery", ""],
    ["IMAGE", "gallery", ""], ["IMAGE", "gallery", ""], ["HEADING", "section-heading", "Book & Follow"], ["TEXT", "body-full", ""],
  ],
  COMP_CARD: [
    ["TEXT", "eyebrow", "IMPILO MODELS"], ["HEADING", "title", ""], ["TEXT", "deck", ""],
    ["IMAGE", "hero", ""], ["TEXT", "stats", "Height: \nBust/Chest: \nWaist: \nHips: \nShoe: \nHair: \nEyes: \nBased in: "],
    ["TEXT", "body-full", ""], ["IMAGE", "gallery", ""], ["IMAGE", "gallery", ""], ["IMAGE", "gallery", ""], ["IMAGE", "gallery", ""],
  ],
  COVER_STORY: [
    ["TEXT", "eyebrow", "COVER STORY"], ["HEADING", "title", ""], ["TEXT", "deck", ""],
    ["IMAGE", "cover", ""], ["TEXT", "body-full", ""], ["QUOTE", "pull-quote", ""],
    ["HEADING", "section-heading", ""], ["TEXT", "body-full", ""], ["IMAGE", "inline-image", ""], ["TEXT", "body-full", ""],
  ],
  LOOKBOOK: [
    ["TEXT", "eyebrow", "THE LOOKBOOK"], ["HEADING", "title", ""], ["TEXT", "deck", ""],
    ["TEXT", "body-full", ""], ["IMAGE", "gallery", ""], ["IMAGE", "gallery", ""], ["IMAGE", "gallery", ""],
    ["QUOTE", "pull-quote", ""], ["IMAGE", "gallery", ""], ["IMAGE", "gallery", ""], ["IMAGE", "gallery", ""],
  ],
  SPREAD: [
    ["TEXT", "eyebrow", "IMPILO EDITORIAL"], ["HEADING", "title", ""], ["TEXT", "deck", ""],
    ["IMAGE", "spread-image", ""], ["TEXT", "body-full", ""], ["QUOTE", "pull-quote", ""],
    ["HEADING", "section-heading", ""], ["TEXT", "body-full", ""],
  ],
  INTERVIEW: [
    ["TEXT", "eyebrow", "IN CONVERSATION"], ["HEADING", "title", ""], ["TEXT", "deck", ""],
    ["IMAGE", "portrait", ""], ["TEXT", "body-full", ""],
    ["HEADING", "question", ""], ["TEXT", "answer", ""], ["HEADING", "question", ""], ["TEXT", "answer", ""],
    ["QUOTE", "pull-quote", ""], ["HEADING", "question", ""], ["TEXT", "answer", ""],
  ],
  NEWS_REPORT: [
    ["TEXT", "eyebrow", "IMPILO NEWS"], ["HEADING", "title", ""], ["TEXT", "deck", ""],
    ["IMAGE", "hero", ""], ["TEXT", "standfirst", ""], ["TEXT", "body-full", ""], ["QUOTE", "pull-quote", ""],
    ["TEXT", "callout", "What we know:\n"], ["TEXT", "body-full", ""],
  ],
  TIMELINE: [
    ["TEXT", "eyebrow", "HOW IT HAPPENED"], ["HEADING", "title", ""], ["TEXT", "deck", ""], ["TEXT", "body-full", ""],
    ["HEADING", "moment", ""], ["TEXT", "body-full", ""], ["HEADING", "moment", ""], ["TEXT", "body-full", ""],
    ["HEADING", "moment", ""], ["TEXT", "body-full", ""], ["HEADING", "moment", ""], ["TEXT", "body-full", ""],
  ],
  LIST_GUIDE: [
    ["TEXT", "eyebrow", "THE GUIDE"], ["HEADING", "title", ""], ["TEXT", "deck", ""], ["TEXT", "body-full", ""],
    ["HEADING", "item", ""], ["IMAGE", "item-image", ""], ["TEXT", "body-full", ""],
    ["HEADING", "item", ""], ["IMAGE", "item-image", ""], ["TEXT", "body-full", ""],
    ["HEADING", "item", ""], ["IMAGE", "item-image", ""], ["TEXT", "body-full", ""],
  ],
  // Picture captions become the gallery labels: write "Title, year. Medium or short description",
  // and put the artist / photographer in the picture's credit.
  ARTIST_FEATURE: [
    ["TEXT", "eyebrow", "ARTIST FEATURE"], ["HEADING", "title", ""], ["TEXT", "deck", ""],
    ["IMAGE", "cover", ""], ["TEXT", "body-full", ""], ["QUOTE", "pull-quote", ""],
    ["HEADING", "question", ""], ["TEXT", "answer", ""], ["HEADING", "question", ""], ["TEXT", "answer", ""],
    ["HEADING", "section-heading", "The Works"],
    ["IMAGE", "artwork", ""], ["IMAGE", "artwork", ""], ["IMAGE", "artwork", ""], ["IMAGE", "artwork", ""],
    ["TEXT", "disclosure", ""],
    ["HEADING", "question", ""], ["TEXT", "answer", ""], ["HEADING", "question", ""], ["TEXT", "answer", ""],
    ["TEXT", "artist-card", ""],
  ],
  LONGREAD: [
    ["TEXT", "eyebrow", "THE LONG READ"], ["HEADING", "title", ""], ["TEXT", "deck", ""],
    ["IMAGE", "hero", ""], ["TEXT", "body-full", ""], ["HEADING", "chapter", ""], ["TEXT", "body-full", ""],
    ["QUOTE", "pull-quote", ""], ["TEXT", "body-full", ""], ["HEADING", "chapter", ""], ["TEXT", "body-full", ""],
    ["TEXT", "callout", ""], ["IMAGE", "inline-image", ""], ["TEXT", "body-full", ""],
  ],
};

/* ------------------------------------------------------------------ reading an article's design */

/**
 * The layout and theme of an article, from its blocks. The most common value wins, so one stray
 * block (for example an old block from before a theme change) can no longer flip the whole article.
 */
export function readEditorialSettings(blocks = [], { defaultTheme = DEFAULT_THEME_ID } = {}) {
  const count = (key) => {
    const tally = new Map();
    for (const b of blocks || []) {
      const v = b?.content?.editorialLayout?.[key];
      if (v) tally.set(v, (tally.get(v) || 0) + 1);
    }
    let best = null, n = 0;
    for (const [v, c] of tally) if (c > n) { best = v; n = c; }
    return best;
  };
  const rawTemplate = count("template");
  const rawTheme = count("theme");
  const templateId = resolveTemplateId(rawTemplate);
  const themeId = resolveThemeId(rawTheme, defaultTheme);
  return {
    hasMetadata: Boolean(rawTemplate || rawTheme),
    templateId,
    themeId,
    template: EDITORIAL_TEMPLATES[templateId],
    theme: EDITORIAL_THEMES[themeId],
  };
}

/** Stamp layout + theme on every block (keeps each block's role and other settings). */
export function stampEditorialSettings(blocks = [], templateId, themeId) {
  return blocks.map((b) => ({
    ...b,
    content: {
      ...(b.content || {}),
      editorialLayout: { ...(b.content?.editorialLayout || {}), template: templateId, theme: themeId },
    },
  }));
}

/** CSS custom properties for a theme (used by the magazine, game pages, previews and articles). */
export function makeThemeStyle(theme) {
  const t = theme || EDITORIAL_THEMES[DEFAULT_THEME_ID];
  return {
    "--impilo-theme-accent": t.accent,
    "--impilo-theme-accent-strong": t.accentStrong,
    "--impilo-theme-soft": t.soft,
    "--impilo-theme-paper": t.paper,
    "--impilo-theme-ink": t.ink,
    "--impilo-theme-muted": t.muted,
    "--impilo-theme-header": t.header,
    "--impilo-theme-header-ink": t.headerInk,
  };
}

/* ------------------------------------------------------------------ text columns */

// Blocks the layout already places (side-by-side columns, quotes, labels, the header) never get
// extra text columns: stacking both used to squeeze body-left/right into four narrow columns.
const NO_TEXT_COLUMNS = new Set([
  "body-left", "body-right", "callout", "deck", "eyebrow", "title", "footnote",
  "pull-quote", "signature-quote", "gallery-quote", "section-heading", "insight-heading",
  "stats", "standfirst", "question", "answer", "moment", "item", "chapter",
  "artist-card", "disclosure",
]);

/** 1 to 3: the text columns a block shows on wide screens (phones always show one). */
export function textColumnsOf(block) {
  if (String(block?.type || "").toUpperCase() !== "TEXT") return 1;
  const layout = block?.content?.editorialLayout || {};
  if (block?.content?.footnote || NO_TEXT_COLUMNS.has(layout.role)) return 1;
  return Math.max(1, Math.min(3, Number(layout.columns) || 1));
}

export function textColumnsStyle(block) {
  const n = textColumnsOf(block);
  return n > 1 ? { columnCount: n, columnGap: "1.6em" } : undefined;
}

/** The article's text-column setting: the most common value on its text blocks (1 if none). */
export function readTextColumns(blocks = []) {
  const tally = new Map();
  for (const b of blocks || []) {
    if (String(b?.type || "").toUpperCase() !== "TEXT") continue;
    const n = Number(b?.content?.editorialLayout?.columns) || 1;
    tally.set(n, (tally.get(n) || 0) + 1);
  }
  let best = 1, count = 0;
  for (const [n, c] of tally) if (c > count) { best = n; count = c; }
  return Math.max(1, Math.min(3, best));
}

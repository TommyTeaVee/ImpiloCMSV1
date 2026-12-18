import React from "react";

/**
 * Safe renderer for Tiptap JSON. It renders a whitelist of document nodes and
 * marks as React elements; it never injects HTML into the page.
 */
const TEXT_ALIGNMENTS = new Set(["left", "center", "right", "justify"]);

// Text colours an editor can pick, saved by NAME (the CSS class impilo-tone-<id> gives the colour):
//  - theme colours follow the article's theme (they change when the theme changes);
//  - bright colours are fixed IMPILO colours, the same in every theme.
// A "custom" colour is saved as a #rrggbb code instead and checked before it is shown.
export const TEXT_COLOURS = [
  { id: "accent", name: "Theme colour", group: "theme", swatch: "var(--impilo-theme-accent, #a58216)" },
  { id: "gold", name: "IMPILO gold", group: "theme", swatch: "#9a7511" },
  { id: "muted", name: "Soft grey", group: "theme", swatch: "var(--impilo-theme-muted, #666666)" },
  { id: "red", name: "Red", group: "bright", swatch: "#e5242c" },
  { id: "coral", name: "Coral", group: "bright", swatch: "#ff5a5f" },
  { id: "orange", name: "Orange", group: "bright", swatch: "#ff7a00" },
  { id: "yellow", name: "Sun yellow", group: "bright", swatch: "#f5c400" },
  { id: "lime", name: "Lime", group: "bright", swatch: "#84cc16" },
  { id: "emerald", name: "Emerald", group: "bright", swatch: "#00a86b" },
  { id: "teal", name: "Teal", group: "bright", swatch: "#00a6b5" },
  { id: "blue", name: "Electric blue", group: "bright", swatch: "#1e6bff" },
  { id: "violet", name: "Violet", group: "bright", swatch: "#7c3aed" },
  { id: "magenta", name: "Magenta", group: "bright", swatch: "#c026d3" },
  { id: "pink", name: "Hot pink", group: "bright", swatch: "#ff2d87" },
  { id: "black", name: "Black", group: "bright", swatch: "#111111" },
  { id: "white", name: "White (for dark pages)", group: "bright", swatch: "#ffffff" },
];
export const THEME_TONES = TEXT_COLOURS.map((c) => c.id);
export const safeColour = (value) => (/^#[0-9a-f]{6}$/i.test(String(value || "")) ? String(value).toLowerCase() : null);

function nodeStyle(node) {
  const align = node?.attrs?.textAlign;
  return TEXT_ALIGNMENTS.has(align) ? { textAlign: align } : undefined;
}

function renderMark(child, mark, key) {
  switch (mark?.type) {
    case "bold": return <strong key={key}>{child}</strong>;
    case "italic": return <em key={key}>{child}</em>;
    case "underline": return <u key={key}>{child}</u>;
    case "strike": return <s key={key}>{child}</s>;
    case "code": return <code key={key}>{child}</code>;
    case "link": {
      const href = String(mark?.attrs?.href || "");
      // Only permit ordinary web links. Reject javascript:, data:, etc.
      if (!/^https?:\/\//i.test(href) && !href.startsWith("mailto:")) {
        return <React.Fragment key={key}>{child}</React.Fragment>;
      }
      return <a key={key} href={href} target="_blank" rel="noopener noreferrer">{child}</a>;
    }
    case "highlight": return <mark key={key}>{child}</mark>;
    case "tone": {
      // text colour picked from the article's theme (see THEME_TONES); colours come from CSS
      const tone = THEME_TONES.includes(mark?.attrs?.tone) ? mark.attrs.tone : null;
      if (tone) return <span key={key} className={`impilo-tone impilo-tone-${tone}`}>{child}</span>;
      const colour = safeColour(mark?.attrs?.color); // a custom colour: only a plain #rrggbb code
      return colour
        ? <span key={key} className="impilo-tone" style={{ color: colour }}>{child}</span>
        : <React.Fragment key={key}>{child}</React.Fragment>;
    }
    default: return <React.Fragment key={key}>{child}</React.Fragment>;
  }
}

function renderNode(node, key) {
  if (!node) return null;
  if (node.type === "text") {
    let child = node.text || "";
    (node.marks || []).forEach((mark, index) => {
      child = renderMark(child, mark, `${key}-mark-${index}`);
    });
    return <React.Fragment key={key}>{child}</React.Fragment>;
  }

  const children = (node.content || []).map((child, index) => renderNode(child, `${key}-${index}`));
  const style = nodeStyle(node);
  switch (node.type) {
    case "doc": return <>{children}</>;
    case "paragraph": return <p key={key} style={style}>{children.length ? children : <br />}</p>;
    case "heading": {
      const level = Math.max(2, Math.min(4, Number(node.attrs?.level) || 2));
      const Tag = `h${level}`;
      return <Tag key={key} style={style}>{children}</Tag>;
    }
    case "bulletList": return <ul key={key}>{children}</ul>;
    case "orderedList": return <ol key={key} start={Number(node.attrs?.start) || 1}>{children}</ol>;
    case "listItem": return <li key={key}>{children}</li>;
    case "blockquote": return <blockquote key={key}>{children}</blockquote>;
    case "hardBreak": return <br key={key} />;
    case "horizontalRule": return <hr key={key} />;
    case "codeBlock": return <pre key={key}><code>{children}</code></pre>;
    default: return <React.Fragment key={key}>{children}</React.Fragment>;
  }
}

export function textFromRichText(document) {
  const parts = [];
  const walk = (node) => {
    if (!node) return;
    if (node.type === "text") parts.push(node.text || "");
    else if (node.type === "hardBreak") parts.push("\n");
    else {
      (node.content || []).forEach(walk);
      if (["paragraph", "heading", "listItem"].includes(node.type)) parts.push("\n");
    }
  };
  walk(document);
  return parts.join("").replace(/\n{3,}/g, "\n\n").trim();
}

export function legacyTextToRichText(value = "") {
  const paragraphs = String(value || "").split(/\n{2,}/).map((text) => ({
    type: "paragraph",
    content: text ? [{ type: "text", text }] : []
  }));
  return { type: "doc", content: paragraphs.length ? paragraphs : [{ type: "paragraph" }] };
}

export default function RichTextRenderer({ richText, legacyText = "", className = "", style }) {
  const doc = richText && richText.type === "doc" ? richText : legacyTextToRichText(legacyText);
  return <div className={className} style={style}>{renderNode(doc, "rich-root")}</div>;
}

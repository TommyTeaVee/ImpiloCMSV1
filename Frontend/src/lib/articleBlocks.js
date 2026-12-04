// Shared rules for reading article blocks, so the web article page (/articles/:slug, server-rendered)
// and the magazine reader show the same title, subtitle and body.

export function blockText(block) {
  const c = block?.content;
  if (!c) return "";
  if (typeof c === "string") {
    try {
      const parsed = JSON.parse(c);
      return typeof parsed?.text === "string" ? parsed.text : c;
    } catch {
      return c;
    }
  }
  return typeof c.text === "string" ? c.text : "";
}

export function blockContent(block) {
  const c = block?.content;
  if (typeof c === "string") {
    try { return JSON.parse(c) ?? {}; } catch { return { text: c }; }
  }
  return c ?? {};
}

// Editorial role set in the CMS: title, deck, eyebrow, callout, dropcap, footnote ...
export function blockRole(block) {
  const content = blockContent(block);
  const layout = content.editorialLayout || {};
  if (block?.type === "TEXT" && (layout.variant === "FOOTNOTE" || layout.role === "footnote" || content.footnote === true)) {
    return "footnote";
  }
  return String(layout.role || "").trim().toLowerCase();
}

// Text pasted from Markdown keeps its "# " heading marks; never show them in a title.
export const cleanTitle = (t = "") => String(t).replace(/^\s*#{1,6}\s+/, "").trim();

export const sortedBlocks = (article) =>
  [...(article?.blocks || [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

// Title and subtitle exactly as the magazine shows them.
export function articleHeadline(article) {
  const blocks = sortedBlocks(article);
  const titleBlock = blocks.find((b) => blockRole(b) === "title");
  const deckBlock = blocks.find((b) => blockRole(b) === "deck");
  return {
    title: cleanTitle(blockText(titleBlock)) || cleanTitle(article?.title) || "Untitled Article",
    subtitle: cleanTitle(blockText(deckBlock)) || article?.subtitle || "",
  };
}

// Blocks that belong in the article body (title / deck / eyebrow are shown in the header,
// footnotes are collected at the end).
export const isHeaderRole = (role) => role === "title" || role === "deck" || role === "eyebrow";

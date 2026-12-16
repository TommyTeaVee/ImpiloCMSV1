// Bring an article in from Word (.docx) or from a paste (Word, Google Docs, a web page) as clean
// editor blocks, keeping the writer's formatting: headings, paragraphs, bold, italic, underline,
// strike-through, links, bullet and numbered lists, quotes and pictures.
//
//   readDocx(arrayBuffer)       -> { html, images: Map(name -> Blob) }   (no libraries needed)
//   cleanPastedHtml(html)       -> clean, simple HTML                     (fixes Google Docs / Word quirks)
//   htmlToArticle(html, opts)   -> { title, deck, blocks: [...], stats }
//
// Browser only (uses DOMParser and DecompressionStream, both built into current browsers).

import { textFromRichText } from "../components/editorial/RichTextRenderer";

/* =====================================================================================
   1. ZIP (a .docx file is a zip of XML files)
   ===================================================================================== */

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Reads every file of a zip archive into a Map(path -> Uint8Array). */
export async function unzip(arrayBuffer) {
  const data = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  // End of central directory: search backwards for its signature 0x06054b50
  let eocd = -1;
  for (let i = data.length - 22; i >= Math.max(0, data.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("This is not a Word (.docx) file.");
  const count = view.getUint16(eocd + 10, true);
  let ptr = view.getUint32(eocd + 16, true);
  const files = new Map();
  const decoder = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOffset = view.getUint32(ptr + 42, true);
    const name = decoder.decode(data.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLen + localExtraLen;
    const raw = data.subarray(start, start + compSize);
    if (method === 0) files.set(name, raw.slice());
    else if (method === 8) files.set(name, await inflateRaw(raw));
    // other compression methods do not occur in Word files
  }
  return files;
}

/* =====================================================================================
   2. WORD (.docx) -> simple HTML
   ===================================================================================== */

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const V = "urn:schemas-microsoft-com:vml";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const xml = (bytes) => new DOMParser().parseFromString(new TextDecoder().decode(bytes), "application/xml");
const wAttr = (el, name) => (el ? el.getAttributeNS(W, name) ?? el.getAttribute(`w:${name}`) : null);
const child = (el, name) => (el ? Array.from(el.childNodes).find((c) => c.localName === name) : null);
const children = (el, name) => (el ? Array.from(el.childNodes).filter((c) => c.localName === name) : []);

// A toggle like <w:b/> is on unless it says w:val="0"/"false"/"none".
function isOn(rPr, name) {
  const el = child(rPr, name);
  if (!el) return false;
  const v = wAttr(el, "val");
  return v === null || !/^(0|false|none|off)$/i.test(v);
}

const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" }; // the formats the media library accepts

export async function readDocx(arrayBuffer) {
  const files = await unzip(arrayBuffer);
  const doc = files.get("word/document.xml");
  if (!doc) throw new Error("This Word file has no document inside. Is it a .docx (not an old .doc)?");

  // links and pictures are referenced by id
  const rels = new Map();
  const relsFile = files.get("word/_rels/document.xml.rels");
  if (relsFile) {
    for (const r of Array.from(xml(relsFile).getElementsByTagName("Relationship"))) {
      rels.set(r.getAttribute("Id"), { target: r.getAttribute("Target") || "", external: r.getAttribute("TargetMode") === "External" });
    }
  }

  // paragraph style id -> readable name ("heading 1", "Title", "Quote" ...), works in any Word language
  const styleNames = new Map();
  const styleNumbering = new Map(); // list styles ("List Bullet", "List Number") carry their own numbering
  const stylesFile = files.get("word/styles.xml");
  if (stylesFile) {
    for (const s of Array.from(xml(stylesFile).getElementsByTagNameNS(W, "style"))) {
      const nameEl = child(s, "name");
      const id = wAttr(s, "styleId");
      styleNames.set(id, (wAttr(nameEl, "val") || "").toLowerCase());
      const numPr = child(child(s, "pPr"), "numPr");
      const numId = wAttr(child(numPr, "numId"), "val");
      if (numId && numId !== "0") styleNumbering.set(id, { numId, ilvl: wAttr(child(numPr, "ilvl"), "val") || "0" });
    }
  }

  // list id -> bullet or numbered
  const listKind = new Map(); // `${numId}:${ilvl}` -> "ul" | "ol"
  const numberingFile = files.get("word/numbering.xml");
  if (numberingFile) {
    const nx = xml(numberingFile);
    const abstract = new Map();
    for (const an of Array.from(nx.getElementsByTagNameNS(W, "abstractNum"))) {
      const levels = new Map();
      for (const lvl of children(an, "lvl")) levels.set(wAttr(lvl, "ilvl"), wAttr(child(lvl, "numFmt"), "val"));
      abstract.set(wAttr(an, "abstractNumId"), levels);
    }
    for (const num of Array.from(nx.getElementsByTagNameNS(W, "num"))) {
      const levels = abstract.get(wAttr(child(num, "abstractNumId"), "val")) || new Map();
      for (const [ilvl, fmt] of levels) listKind.set(`${wAttr(num, "numId")}:${ilvl}`, fmt === "bullet" ? "ul" : "ol");
    }
  }

  const images = new Map();
  let imageCount = 0;
  function imageFor(relId) {
    const rel = rels.get(relId);
    if (!rel || rel.external) return "";
    const path = rel.target.startsWith("/") ? rel.target.slice(1) : `word/${rel.target.replace(/^\.\//, "")}`;
    const bytes = files.get(path);
    if (!bytes) return "";
    const ext = (path.split(".").pop() || "").toLowerCase();
    if (!MIME[ext]) return ""; // .emf/.wmf drawings cannot be shown on the web
    const name = `word-image-${++imageCount}.${ext === "jpeg" ? "jpg" : ext}`;
    images.set(name, new Blob([bytes], { type: MIME[ext] }));
    return `<img data-import-image="${esc(name)}" alt="">`;
  }

  function runHtml(run) {
    const rPr = child(run, "rPr");
    let text = "";
    for (const c of Array.from(run.childNodes)) {
      switch (c.localName) {
        case "t": text += esc(c.textContent); break;
        case "tab": text += " "; break;
        case "br": case "cr": text += "<br>"; break;
        case "noBreakHyphen": text += "-"; break;
        case "drawing": {
          const blip = c.getElementsByTagNameNS(A, "blip")[0];
          const id = blip && (blip.getAttributeNS(R, "embed") || blip.getAttribute("r:embed"));
          if (id) text += imageFor(id);
          break;
        }
        case "pict": {
          const img = c.getElementsByTagNameNS(V, "imagedata")[0];
          const id = img && (img.getAttributeNS(R, "id") || img.getAttribute("r:id"));
          if (id) text += imageFor(id);
          break;
        }
        default: break;
      }
    }
    if (!text) return "";
    const vertical = wAttr(child(rPr, "vertAlign"), "val");
    if (vertical === "superscript") text = `<sup>${text}</sup>`;
    if (vertical === "subscript") text = `<sub>${text}</sub>`;
    if (isOn(rPr, "strike") || isOn(rPr, "dstrike")) text = `<s>${text}</s>`;
    const u = child(rPr, "u");
    if (u && !/^none$/i.test(wAttr(u, "val") || "")) text = `<u>${text}</u>`;
    if (isOn(rPr, "i") || isOn(rPr, "iCs")) text = `<em>${text}</em>`;
    if (isOn(rPr, "b") || isOn(rPr, "bCs")) text = `<strong>${text}</strong>`;
    return text;
  }

  function inlineHtml(el) {
    let out = "";
    for (const c of Array.from(el.childNodes)) {
      if (c.localName === "r") out += runHtml(c);
      else if (c.localName === "hyperlink") {
        const rel = rels.get(c.getAttributeNS(R, "id") || c.getAttribute("r:id"));
        const inner = inlineHtml(c);
        out += rel?.external && rel.target ? `<a href="${esc(rel.target)}">${inner}</a>` : inner;
      } else if (["ins", "smartTag", "customXml", "sdt", "sdtContent", "fldSimple"].includes(c.localName)) {
        out += inlineHtml(c); // tracked insertions and wrappers: keep their text
      }
      // w:del (tracked deletions) and anything else: skipped
    }
    return out;
  }

  const body = xml(doc).getElementsByTagNameNS(W, "body")[0];
  const parts = [];
  let openList = null;
  const closeList = () => { if (openList) { parts.push(`</${openList}>`); openList = null; } };

  function paragraph(p) {
    const pPr = child(p, "pPr");
    const styleId = wAttr(child(pPr, "pStyle"), "val") || "";
    const style = styleNames.get(styleId) || styleId.toLowerCase();
    const inner = inlineHtml(p).trim();
    const numPr = child(pPr, "numPr");
    const ownNum = numPr && wAttr(child(numPr, "numId"), "val");
    const styleNum = styleNumbering.get(styleId);
    const listByName = /^list (bullet|number)/.exec(style);
    const isList = (ownNum && ownNum !== "0") || styleNum || listByName;
    if (isList && inner) {
      const numId = ownNum && ownNum !== "0" ? ownNum : styleNum?.numId;
      const ilvl = (numPr && wAttr(child(numPr, "ilvl"), "val")) || styleNum?.ilvl || "0";
      const kind = listKind.get(`${numId}:${ilvl}`) || (listByName?.[1] === "number" ? "ol" : "ul");
      if (openList !== kind) { closeList(); parts.push(`<${kind}>`); openList = kind; }
      parts.push(`<li>${inner}</li>`);
      return;
    }
    closeList();
    if (!inner) return; // empty paragraphs used as spacing
    const heading = /^heading\s*(\d)|^kop\s*(\d)|^überschrift\s*(\d)|^titre\s*(\d)/.exec(style);
    if (style === "title") parts.push(`<h1>${inner}</h1>`);
    else if (style === "subtitle") parts.push(`<p data-import-role="deck">${inner}</p>`);
    else if (heading) parts.push(`<h${Math.min(4, Number(heading[1] || heading[2] || heading[3] || heading[4]) + 1)}>${inner}</h${Math.min(4, Number(heading[1] || heading[2] || heading[3] || heading[4]) + 1)}>`);
    else if (/quote/.test(style)) parts.push(`<blockquote><p>${inner}</p></blockquote>`);
    else parts.push(`<p>${inner}</p>`);
  }

  function walk(el) {
    for (const c of Array.from(el.childNodes)) {
      if (c.localName === "p") paragraph(c);
      else if (c.localName === "tbl") {
        // tables do not exist in the article layouts: each cell's text becomes a paragraph
        closeList();
        for (const cell of Array.from(c.getElementsByTagNameNS(W, "tc"))) walk(cell);
      } else if (c.localName === "sdt" || c.localName === "sdtContent") walk(c);
    }
  }
  walk(body);
  closeList();
  return { html: parts.join("\n"), images };
}

/* =====================================================================================
   3. PASTED HTML (Word, Google Docs, web pages) -> simple HTML
   ===================================================================================== */

const KEEP_BLOCK = new Set(["P", "H1", "H2", "H3", "H4", "BLOCKQUOTE", "UL", "OL", "LI"]);
const KEEP_INLINE = { STRONG: "strong", B: "strong", EM: "em", I: "em", U: "u", S: "s", STRIKE: "s", DEL: "s", SUP: "sup", SUB: "sub" };
const DROP = new Set(["SCRIPT", "STYLE", "META", "LINK", "TITLE", "HEAD", "NOSCRIPT", "IFRAME", "OBJECT", "EMBED", "SVG", "BUTTON", "INPUT", "SELECT", "TEXTAREA", "FORM", "TEMPLATE"]);

function styleFlags(el) {
  const st = el.getAttribute?.("style") || "";
  const weight = /font-weight\s*:\s*(bold|[6-9]00)/i.test(st);
  const normalWeight = /font-weight\s*:\s*(normal|[1-4]00)/i.test(st);
  return {
    bold: weight,
    notBold: normalWeight,
    italic: /font-style\s*:\s*italic/i.test(st),
    underline: /text-decoration[^;]*underline/i.test(st),
    strike: /text-decoration[^;]*line-through/i.test(st),
    sup: /vertical-align\s*:\s*super/i.test(st),
    sub: /vertical-align\s*:\s*sub/i.test(st),
    wordList: /mso-list\s*:\s*l\d/i.test(st) && !/mso-list\s*:\s*ignore/i.test(st),
    wordListMarker: /mso-list\s*:\s*ignore/i.test(st),
  };
}

/** Pasted HTML -> simple HTML the converter (and the editor) understand. */
export function cleanPastedHtml(html) {
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  const out = [];

  function inline(node, marks = {}) {
    if (node.nodeType === 3) {
      let t = esc(node.textContent.replace(/\s+/g, " "));
      if (!t) return "";
      if (marks.sup) t = `<sup>${t}</sup>`;
      if (marks.sub) t = `<sub>${t}</sub>`;
      if (marks.strike) t = `<s>${t}</s>`;
      if (marks.underline) t = `<u>${t}</u>`;
      if (marks.italic) t = `<em>${t}</em>`;
      if (marks.bold) t = `<strong>${t}</strong>`;
      return t;
    }
    if (node.nodeType !== 1 || DROP.has(node.tagName)) return "";
    const f = styleFlags(node);
    if (f.wordListMarker) return ""; // Word's own "1." / "·" marker in front of list items
    const next = { ...marks };
    const tag = KEEP_INLINE[node.tagName];
    // Google Docs wraps the whole paste in <b style="font-weight:normal" id="docs-internal-guid-…">
    if (tag === "strong" && !(f.notBold || /^docs-internal-guid/.test(node.id || ""))) next.bold = true;
    else if (tag && tag !== "strong") next[{ em: "italic", u: "underline", s: "strike", sup: "sup", sub: "sub" }[tag]] = true;
    if (f.bold) next.bold = true;
    if (f.notBold && node.tagName === "SPAN") next.bold = false;
    if (f.italic) next.italic = true;
    if (node.tagName === "A") next.inLink = true;
    if (f.underline && !next.inLink) next.underline = true;
    if (f.strike) next.strike = true;
    if (f.sup) next.sup = true;
    if (f.sub) next.sub = true;
    if (node.tagName === "BR") return "<br>";
    if (node.tagName === "IMG") {
      const src = node.getAttribute("src") || "";
      return /^(https?:|data:image\/)/i.test(src) ? `<img src="${esc(src)}" alt="${esc(node.getAttribute("alt") || "")}">` : "";
    }
    const inner = Array.from(node.childNodes).map((c) => inline(c, next)).join("");
    if (node.tagName === "A") {
      const href = node.getAttribute("href") || "";
      return /^(https?:|mailto:)/i.test(href) && inner.trim() ? `<a href="${esc(href)}">${inner}</a>` : inner;
    }
    return inner;
  }

  let openList = null;
  const closeList = () => { if (openList) { out.push(`</${openList}>`); openList = null; } };
  const pushBlock = (tag, inner, attrs = "") => {
    const clean = inner.replace(/^(\s|<br>)+|(\s|<br>)+$/g, "").trim();
    if (clean && clean.replace(/<[^>]+>/g, "").trim() || /<img /.test(clean)) out.push(`<${tag}${attrs}>${clean}</${tag}>`);
  };

  function block(node) {
    if (node.nodeType === 3) {
      if (node.textContent.trim()) { closeList(); pushBlock("p", inline(node)); }
      return;
    }
    if (node.nodeType !== 1 || DROP.has(node.tagName)) return;
    const tag = node.tagName;
    const f = styleFlags(node);

    // Word list paragraphs: <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
    if (tag === "P" && (f.wordList || /MsoList/i.test(node.className || ""))) {
      const marker = (node.textContent || "").trim();
      const kind = /^\d+[.)]|^[a-z][.)]/i.test(marker) ? "ol" : "ul";
      if (openList !== kind) { closeList(); out.push(`<${kind}>`); openList = kind; }
      pushBlock("li", inline(node));
      return;
    }
    if (tag === "UL" || tag === "OL") {
      closeList();
      const kind = tag.toLowerCase();
      const items = Array.from(node.children).filter((c) => c.tagName === "LI");
      out.push(`<${kind}>`);
      for (const li of items) {
        // nested lists are flattened into the same list
        const own = Array.from(li.childNodes).filter((c) => !(c.nodeType === 1 && /^(UL|OL)$/.test(c.tagName)));
        const text = own.map((c) => (c.nodeType === 1 && /^(P|DIV)$/.test(c.tagName) ? inline(c) : inline(c))).join(" ");
        if (text.replace(/<[^>]+>/g, "").trim()) out.push(`<li>${text.trim()}</li>`);
        for (const nested of Array.from(li.children).filter((c) => /^(UL|OL)$/.test(c.tagName))) {
          for (const nli of Array.from(nested.children).filter((c) => c.tagName === "LI")) {
            const t = inline(nli).trim();
            if (t) out.push(`<li>${t}</li>`);
          }
        }
      }
      out.push(`</${kind}>`);
      return;
    }
    closeList();
    if (/^H[1-6]$/.test(tag)) {
      const level = Math.min(4, Number(tag[1]) + (tag === "H1" ? 0 : 0));
      pushBlock(level === 1 ? "h1" : `h${Math.max(2, level)}`, inline(node));
      return;
    }
    if (tag === "BLOCKQUOTE") { pushBlock("blockquote", inline(node)); return; }
    if (tag === "P" && /MsoTitle/i.test(node.className || "")) { pushBlock("h1", inline(node)); return; }
    if (tag === "P" && /MsoSubtitle/i.test(node.className || "")) { pushBlock("p", inline(node), ' data-import-role="deck"'); return; }
    if (tag === "P" && /MsoQuote|MsoIntenseQuote/i.test(node.className || "")) { pushBlock("blockquote", inline(node)); return; }
    if (tag === "IMG") { const i = inline(node); if (i) out.push(`<p>${i}</p>`); return; }
    if (tag === "TABLE") {
      for (const cell of Array.from(node.querySelectorAll("td,th"))) pushBlock("p", inline(cell));
      return;
    }
    // block containers (div, section, article, google's wrappers): look inside if they hold blocks
    const hasBlockChildren = Array.from(node.children).some((c) =>
      /^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE|TABLE|SECTION|ARTICLE|FIGURE|LI)$/.test(c.tagName));
    if (hasBlockChildren && tag !== "P") { Array.from(node.childNodes).forEach(block); return; }
    pushBlock("p", inline(node));
  }

  Array.from(doc.body.childNodes).forEach(block);
  closeList();
  return out.join("\n");
}

/* =====================================================================================
   4. SIMPLE HTML -> editor blocks
   ===================================================================================== */

function newId() {
  return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `b${Date.now()}${Math.random()}`;
}

// inline HTML -> TipTap text nodes with marks
function inlineNodes(el, marks = []) {
  const nodes = [];
  for (const c of Array.from(el.childNodes)) {
    if (c.nodeType === 3) {
      const text = c.textContent.replace(/\s+/g, " ");
      if (text) nodes.push(marks.length ? { type: "text", text, marks } : { type: "text", text });
      continue;
    }
    if (c.nodeType !== 1) continue;
    const t = c.tagName;
    if (t === "BR") { nodes.push({ type: "hardBreak" }); continue; }
    if (t === "IMG") continue;
    const add = { STRONG: { type: "bold" }, EM: { type: "italic" }, U: { type: "underline" }, S: { type: "strike" } }[t];
    let next = marks;
    if (add) next = [...marks.filter((m) => m.type !== add.type), add];
    if (t === "A") next = [...marks, { type: "link", attrs: { href: c.getAttribute("href"), target: "_blank", rel: "noopener noreferrer nofollow" } }];
    nodes.push(...inlineNodes(c, next));
  }
  // trim the edges and merge neighbouring texts with the same marks
  const merged = [];
  for (const n of nodes) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === "text" && n.type === "text" && JSON.stringify(prev.marks || []) === JSON.stringify(n.marks || [])) prev.text += n.text;
    else merged.push({ ...n });
  }
  if (merged[0]?.type === "text") merged[0].text = merged[0].text.replace(/^\s+/, "");
  const last = merged[merged.length - 1];
  if (last?.type === "text") last.text = last.text.replace(/\s+$/, "");
  return merged.filter((n) => n.type !== "text" || n.text);
}

const paragraphNode = (el) => {
  const content = inlineNodes(el);
  return content.length ? { type: "paragraph", content } : null;
};

function listNode(el) {
  const items = Array.from(el.children)
    .filter((li) => li.tagName === "LI")
    .map((li) => paragraphNode(li))
    .filter(Boolean)
    .map((p) => ({ type: "listItem", content: [p] }));
  if (!items.length) return null;
  return { type: el.tagName === "OL" ? "orderedList" : "bulletList", content: items };
}

function textBlock(type, docContent, role) {
  const richText = { type: "doc", content: docContent };
  return {
    clientId: newId(),
    type,
    content: { text: textFromRichText(richText), richText, editorialLayout: role ? { role } : {} },
    mediaId: null,
  };
}

/**
 * @param html   simple HTML from readDocx() or cleanPastedHtml()
 * @param opts.titleFromFirstHeading  first H1 (or first heading) becomes the article title
 * @param opts.images  Map(name -> Blob) from readDocx()
 * @returns { title, deck, blocks, stats }  blocks are ready for the editor; IMAGE blocks carry
 *          `pendingImage` ({ blob } or { src }) until they are uploaded.
 */
export function htmlToArticle(html, { titleFromFirstHeading = true, images = new Map() } = {}) {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const blocks = [];
  let title = "";
  let deck = "";
  let body = []; // paragraphs/lists collected into the current text block
  let sawImage = false;
  const stats = { headings: 0, paragraphs: 0, lists: 0, quotes: 0, images: 0 };

  const flush = () => {
    if (body.length) blocks.push(textBlock("TEXT", body, "body-full"));
    body = [];
  };

  for (const el of Array.from(doc.body.children)) {
    const tag = el.tagName;

    // pictures inside a paragraph become their own image blocks, in place
    const imgs = Array.from(el.querySelectorAll("img"));
    if (imgs.length) {
      const rest = el.cloneNode(true);
      rest.querySelectorAll("img").forEach((i) => i.remove());
      const hadText = rest.textContent.trim();
      for (const img of imgs) {
        flush();
        const name = img.getAttribute("data-import-image");
        const pending = name && images.get(name) ? { blob: images.get(name), name } : img.getAttribute("src") ? { src: img.getAttribute("src") } : null;
        if (!pending) continue;
        blocks.push({
          clientId: newId(),
          type: "IMAGE",
          content: { layout: "full", alt: img.getAttribute("alt") || "", editorialLayout: { role: sawImage ? "inline-image" : "hero" } },
          mediaId: null,
          pendingImage: pending,
        });
        sawImage = true;
        stats.images++;
      }
      if (!hadText) continue;
      el.querySelectorAll("img").forEach((i) => i.remove());
    }

    if (/^H[1-4]$/.test(tag)) {
      const text = el.textContent.trim();
      if (!text) continue;
      if (titleFromFirstHeading && !title && (tag === "H1" || !blocks.length && !body.length)) { title = text; continue; }
      flush();
      const content = inlineNodes(el);
      blocks.push(textBlock("HEADING", [{ type: "heading", attrs: { level: 2 }, content }], "section-heading"));
      stats.headings++;
    } else if (tag === "P") {
      if (el.getAttribute("data-import-role") === "deck" && !deck) { deck = el.textContent.trim(); continue; }
      const p = paragraphNode(el);
      if (p) { body.push(p); stats.paragraphs++; }
    } else if (tag === "UL" || tag === "OL") {
      const l = listNode(el);
      if (l) { body.push(l); stats.lists++; }
    } else if (tag === "BLOCKQUOTE") {
      flush();
      const paras = Array.from(el.querySelectorAll("p")).map(paragraphNode).filter(Boolean);
      const content = paras.length ? paras : [paragraphNode(el)].filter(Boolean);
      if (content.length) { blocks.push(textBlock("QUOTE", content, "pull-quote")); stats.quotes++; }
    }
  }
  flush();
  return { title, deck, blocks, stats };
}

/** Blob for a pasted picture held inline (data:image/...). */
export function dataUrlToBlob(src) {
  const m = /^data:(image\/[a-z+.-]+);base64,(.*)$/i.exec(src || "");
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1] });
}

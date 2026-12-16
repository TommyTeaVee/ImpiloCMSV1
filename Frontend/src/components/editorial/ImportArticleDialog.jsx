// "Import article": bring a story in from a Word file (.docx) or by pasting it (from Word, Google
// Docs or a web page) WITH its formatting. Replaces the old "Feed Article" box, which only took
// plain text and lost bold, italics, links, lists, headings and pictures.
//
// Pictures inside a Word file (or pasted screenshots) are uploaded to the Media Library and placed
// as image blocks where they were in the document.

import React, { useMemo, useRef, useState } from "react";
import api from "../../services/api";
import { readDocx, cleanPastedHtml, htmlToArticle, dataUrlToBlob } from "../../lib/articleImport";

const box = {
  border: "1px solid #333", borderRadius: 10, background: "#090909", color: "#fff", padding: 16,
};

function plainTextToHtml(text) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return String(text || "")
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("\n");
}

async function uploadImage(blob, name) {
  const form = new FormData();
  form.append("file", new File([blob], name || "imported-image", { type: blob.type || "image/png" }));
  const { data } = await api.post("/media/upload", form, { headers: { "Content-Type": "multipart/form-data" } });
  return data?.media || null;
}

export default function ImportArticleDialog({ hasContent, hasTitle, onApply, onCancel }) {
  const [tab, setTab] = useState("word");
  const [source, setSource] = useState(null); // { html, images, label }
  const [useTitle, setUseTitle] = useState(!hasTitle);
  const [mode, setMode] = useState(hasContent ? "append" : "replace");
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const pasteRef = useRef(null);
  const fileRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const result = useMemo(
    () => (source ? htmlToArticle(source.html, { titleFromFirstHeading: useTitle, images: source.images }) : null),
    [source, useTitle]
  );

  async function takeFile(file) {
    setProblem("");
    if (!file) return;
    if (!/\.docx$/i.test(file.name)) {
      setProblem(/\.doc$/i.test(file.name)
        ? "This is an old Word file (.doc). In Word choose File → Save As → Word Document (.docx), then import that."
        : "Choose a Word document (.docx).");
      return;
    }
    try {
      setBusy("Reading the Word file…");
      const { html, images } = await readDocx(await file.arrayBuffer());
      if (!html.trim()) throw new Error("The document looks empty.");
      setSource({ html, images, label: file.name });
    } catch (err) {
      setProblem(err.message || "Could not read this Word file.");
    } finally {
      setBusy("");
    }
  }

  function onPaste(event) {
    event.preventDefault();
    setProblem("");
    const html = event.clipboardData.getData("text/html");
    const text = event.clipboardData.getData("text/plain");
    const clean = html ? cleanPastedHtml(html) : plainTextToHtml(text);
    if (!clean.trim()) { setProblem("Nothing to import was found in what you pasted."); return; }
    // a second paste adds to the first
    setSource((prev) => ({
      html: prev && prev.label === "Pasted text" ? `${prev.html}\n${clean}` : clean,
      images: new Map(),
      label: "Pasted text",
    }));
    if (pasteRef.current) pasteRef.current.textContent = "";
  }

  async function apply() {
    if (!result?.blocks.length && !result?.title) return;
    setProblem("");
    const blocks = [];
    let skipped = 0;
    let failed = 0;
    const pending = result.blocks.filter((b) => b.pendingImage).length;
    let done = 0;
    for (const block of result.blocks) {
      if (!block.pendingImage) { blocks.push(block); continue; }
      const { blob, name, src } = block.pendingImage;
      const file = blob || dataUrlToBlob(src);
      const { pendingImage, ...clean } = block;
      if (!file) { skipped++; continue; } // pictures linked from other websites cannot be copied
      try {
        setBusy(`Uploading pictures ${++done} of ${pending}…`);
        const media = await uploadImage(file, name);
        if (media?.id) blocks.push({ ...clean, mediaId: media.id, media });
        else failed++;
      } catch {
        failed++;
      }
    }
    setBusy("");
    onApply({
      blocks,
      title: useTitle ? result.title : "",
      deck: result.deck,
      mode,
      notes: [
        skipped && `${skipped} picture${skipped === 1 ? "" : "s"} from web pages could not be copied: add ${skipped === 1 ? "it" : "them"} with the Media Library.`,
        failed && `${failed} picture${failed === 1 ? "" : "s"} could not be uploaded.`,
      ].filter(Boolean),
    });
  }

  const s = result?.stats;
  const found = result && [
    result.title && "a title",
    result.deck && "a subtitle",
    s.headings && `${s.headings} heading${s.headings === 1 ? "" : "s"}`,
    s.paragraphs && `${s.paragraphs} paragraph${s.paragraphs === 1 ? "" : "s"}`,
    s.lists && `${s.lists} list${s.lists === 1 ? "" : "s"}`,
    s.quotes && `${s.quotes} quote${s.quotes === 1 ? "" : "s"}`,
    s.images && `${s.images} picture${s.images === 1 ? "" : "s"}`,
  ].filter(Boolean).join(", ");

  const tabBtn = (id, label) => (
    <button type="button" onClick={() => { setTab(id); setSource(null); setProblem(""); }}
      aria-pressed={tab === id}
      style={{ flex: 1, padding: "10px 12px", borderRadius: 8, cursor: "pointer", color: tab === id ? "#111" : "#fff",
        background: tab === id ? "#d4af37" : "transparent", border: `1px solid ${tab === id ? "#d4af37" : "#444"}`, fontWeight: 700 }}>
      {label}
    </button>
  );

  return (
    <div role="dialog" aria-modal="true" aria-label="Import article"
      style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center",
        padding: 24, background: "rgba(0,0,0,.78)" }}>
      <section style={{ width: "min(920px, 100%)", maxHeight: "92vh", overflowY: "auto", padding: 28, borderRadius: 16,
        border: "1px solid rgba(212,175,55,.35)", background: "#111", color: "#fff", boxShadow: "0 30px 90px rgba(0,0,0,.65)" }}>
        <header style={{ display: "flex", justifyContent: "space-between", gap: 16, marginBottom: 18 }}>
          <div>
            <span style={{ color: "#d4af37", fontSize: 12, fontWeight: 700, letterSpacing: 2 }}>IMPORT ARTICLE</span>
            <h2 style={{ margin: "6px 0" }}>Bring in your story with its formatting</h2>
            <p style={{ margin: 0, opacity: .7 }}>Headings, bold, italics, links, lists, quotes and pictures are kept.</p>
          </div>
          <button type="button" onClick={onCancel} aria-label="Close"
            style={{ border: 0, background: "transparent", color: "#fff", fontSize: 26, cursor: "pointer" }}>×</button>
        </header>

        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          {tabBtn("word", "Word file (.docx)")}
          {tabBtn("paste", "Paste from Word / Google Docs")}
        </div>

        {tab === "word" && (
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); takeFile(e.dataTransfer.files?.[0]); }}
            onClick={() => fileRef.current?.click()}
            style={{ ...box, textAlign: "center", padding: "34px 16px", cursor: "pointer",
              borderStyle: "dashed", borderColor: dragging ? "#d4af37" : "#444" }}>
            <input ref={fileRef} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              hidden onChange={(e) => takeFile(e.target.files?.[0])} />
            <strong style={{ display: "block", fontSize: 17 }}>{source?.label || "Drop a Word document here, or click to choose"}</strong>
            <small style={{ opacity: .65 }}>Use Word's Title, Subtitle, Heading 1–3, Quote and list styles and they come through as such.</small>
          </div>
        )}

        {tab === "paste" && (
          <div>
            <div ref={pasteRef} contentEditable suppressContentEditableWarning onPaste={onPaste}
              aria-label="Paste your article here"
              style={{ ...box, minHeight: 120, outline: "none", lineHeight: 1.6 }}
              data-placeholder="Click here and paste (Ctrl/Cmd + V)…" />
            <small style={{ opacity: .65, display: "block", marginTop: 6 }}>
              Copy the article in Word or Google Docs (Ctrl/Cmd + A, then Ctrl/Cmd + C) and paste it in the box. You can paste more than once.
            </small>
          </div>
        )}

        {busy && <p style={{ color: "#d4af37" }}>{busy}</p>}
        {problem && <p style={{ color: "#ff8d8d" }}>{problem}</p>}

        {result && (
          <>
            <p style={{ margin: "16px 0 8px" }}>Found {found || "no content"}.</p>
            <ol style={{ ...box, listStyle: "none", margin: 0, maxHeight: 260, overflowY: "auto", display: "grid", gap: 6 }}>
              {useTitle && result.title && <li><b style={{ color: "#d4af37" }}>TITLE</b> {result.title}</li>}
              {result.deck && <li><b style={{ color: "#d4af37" }}>SUBTITLE</b> {result.deck}</li>}
              {result.blocks.map((b) => (
                <li key={b.clientId} style={{ opacity: .9 }}>
                  <b style={{ color: "#d4af37" }}>{{ TEXT: "TEXT", HEADING: "HEADING", QUOTE: "QUOTE", IMAGE: "PICTURE" }[b.type]}</b>{" "}
                  {b.type === "IMAGE" ? (b.pendingImage?.blob ? "from the document" : "pasted picture") : (b.content.text || "").slice(0, 110)}
                  {(b.content.text || "").length > 110 ? "…" : ""}
                </li>
              ))}
            </ol>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 18, marginTop: 14 }}>
              <label><input type="checkbox" checked={useTitle} onChange={(e) => setUseTitle(e.target.checked)} /> Use the document's title as the article title</label>
              {hasContent && (
                <span>
                  <label style={{ marginRight: 12 }}><input type="radio" name="import-mode" checked={mode === "append"} onChange={() => setMode("append")} /> Add after the current content</label>
                  <label><input type="radio" name="import-mode" checked={mode === "replace"} onChange={() => setMode("replace")} /> Replace the current content</label>
                </span>
              )}
            </div>
          </>
        )}

        <footer style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 22 }}>
          <button type="button" onClick={onCancel}
            style={{ padding: "12px 18px", borderRadius: 8, border: "1px solid #444", background: "transparent", color: "#fff", cursor: "pointer" }}>
            Cancel
          </button>
          <button type="button" onClick={apply} disabled={!result || Boolean(busy) || (!result.blocks.length && !result.title)}
            style={{ padding: "12px 20px", borderRadius: 8, border: 0, background: "#d4af37", color: "#111", fontWeight: 800,
              cursor: result && !busy ? "pointer" : "not-allowed", opacity: result && !busy ? 1 : .45 }}>
            ✦ Import into the article
          </button>
        </footer>
      </section>
    </div>
  );
}

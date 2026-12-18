import React, { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { Mark, mergeAttributes } from "@tiptap/react";
import { legacyTextToRichText, textFromRichText, THEME_TONES, TEXT_COLOURS, safeColour } from "./RichTextRenderer";
import { makeThemeStyle } from "../../lib/editorialDesign";

// Text colour: a named colour (theme or bright, see TEXT_COLOURS) or a custom #rrggbb code.
const ToneMark = Mark.create({
  name: "tone",
  addAttributes() {
    return {
      tone: {
        default: null,
        parseHTML: (el) => (THEME_TONES.includes(el.getAttribute("data-tone")) ? el.getAttribute("data-tone") : null),
        renderHTML: (attrs) => (attrs.tone ? { "data-tone": attrs.tone, class: `impilo-tone impilo-tone-${attrs.tone}` } : {}),
      },
      color: {
        default: null,
        parseHTML: (el) => safeColour(el.getAttribute("data-color")),
        renderHTML: (attrs) => {
          const c = safeColour(attrs.color);
          return c ? { "data-color": c, style: `color: ${c}` } : {};
        },
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-tone]" }, { tag: "span[data-color]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  },
});
import { cleanPastedHtml } from "../../lib/articleImport";


export default function RichTextBlockEditor({
  blockType = "TEXT",
  richText,
  legacyText = "",
  onChange,
  placeholder = "Write your content...",
  disabled = false,
  theme = null, // the article's theme: the block is shown in its colours, as in the preview
  role = "",    // the block's place in the layout (title, deck, eyebrow, pull-quote...)
}) {
  const toEditorDocument = (json, text) => {
    if (json?.type === "doc") return json;
    const legacy = legacyTextToRichText(text);
    if (blockType !== "HEADING") return legacy;
    return {
      type: "doc",
      content: (legacy.content || []).map((node) => ({
        type: "heading",
        attrs: { level: 2 },
        content: node.content || []
      }))
    };
  };
  const initialDocument = toEditorDocument(richText, legacyText);
  const editor = useEditor({
    editable: !disabled,
    extensions: [
      // TipTap v3's StarterKit already contains Link and Underline: adding them again loaded them
      // twice. Its "trailing node" adds an empty paragraph by itself, which changed the text
      // without anyone typing (part of the stuck "unsaved" state), so it is off.
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: { openOnClick: false, autolink: true, linkOnPaste: true },
        trailingNode: false,
      }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      ToneMark,
    ],
    content: initialDocument,
    editorProps: {
      // Pasting from Word or Google Docs: keep bold, italics, links, lists and headings, drop
      // their clutter (and Google's habit of wrapping everything in bold).
      transformPastedHTML: (html) => {
        try {
          return cleanPastedHtml(html).replace(/<(\/?)h1>/g, "<$1h2>");
        } catch {
          return html;
        }
      },
      attributes: {
        class: `impilo-richtext-surface ${blockType === "HEADING" ? "is-heading-block" : ""}`,
        spellcheck: "true",
        "aria-label": placeholder,
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      const json = currentEditor.getJSON();
      onChange?.({ richText: json, text: textFromRichText(json) });
    },
  });

  // Update the editor only when the content changes from OUTSIDE (load, discard, template),
  // never on each keystroke (the caret would jump), and never report it back as an edit:
  // TipTap v3 takes { emitUpdate: false } (v2's plain `false` is ignored by v3, which made every
  // block rewrite itself on load and the article look "unsaved" before anything was typed).
  useEffect(() => {
    if (!editor) return;
    const nextDocument = toEditorDocument(richText, legacyText);
    let next;
    try {
      // compare in the editor's own normal form (it adds default attrs such as textAlign: null)
      next = JSON.stringify(editor.schema.nodeFromJSON(nextDocument).toJSON());
    } catch {
      next = JSON.stringify(nextDocument);
    }
    if (JSON.stringify(editor.getJSON()) !== next) {
      editor.commands.setContent(nextDocument, { emitUpdate: false });
    }
  }, [editor, richText, legacyText]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);

  const [paletteOpen, setPaletteOpen] = useState(false);

  if (!editor) return <div className="impilo-richtext-loading">Loading editor…</div>;

  // text colour of the selection (named colour or custom code) and how to apply one
  const currentTone = editor.getAttributes("tone") || {};
  const currentSwatch =
    TEXT_COLOURS.find((c) => c.id === currentTone.tone)?.swatch || safeColour(currentTone.color) || "transparent";
  const applyColour = (attrs) => {
    if (!attrs.tone && !attrs.color) return;
    editor.chain().focus().setMark("tone", attrs).run();
    if (attrs.tone) setPaletteOpen(false); // a custom colour keeps the palette open while dragging
  };

  const setLink = () => {
    const previous = editor.getAttributes("link").href || "";
    const url = window.prompt("Enter link URL (https://…)", previous);
    if (url === null) return;
    if (!url.trim()) editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else editor.chain().focus().extendMarkRange("link").setLink({ href: url.trim() }).run();
  };

  const tools = [
    { label: "B", title: "Bold", active: editor.isActive("bold"), run: () => editor.chain().focus().toggleBold().run() },
    { label: "I", title: "Italic", active: editor.isActive("italic"), run: () => editor.chain().focus().toggleItalic().run() },
    { label: "U", title: "Underline", active: editor.isActive("underline"), run: () => editor.chain().focus().toggleUnderline().run() },
    { label: "S̶", title: "Strike-through", active: editor.isActive("strike"), run: () => editor.chain().focus().toggleStrike().run() },
    { label: "H2", title: "Heading 2", active: editor.isActive("heading", { level: 2 }), run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: "H3", title: "Heading 3", active: editor.isActive("heading", { level: 3 }), run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    { label: "• List", title: "Bullet list", active: editor.isActive("bulletList"), run: () => editor.chain().focus().toggleBulletList().run() },
    { label: "1. List", title: "Numbered list", active: editor.isActive("orderedList"), run: () => editor.chain().focus().toggleOrderedList().run() },
    { label: "Quote", title: "Block quote", active: editor.isActive("blockquote"), run: () => editor.chain().focus().toggleBlockquote().run() },
    { label: "Link", title: "Insert/edit link", active: editor.isActive("link"), run: setLink },
  ];

  return (
    <div
      className={`impilo-richtext-editor${theme ? " is-themed" : ""}`}
      style={theme ? makeThemeStyle(theme) : undefined}
      data-role={role || undefined}
      data-block-type={blockType}
    >
      <div className="impilo-richtext-toolbar" role="toolbar" aria-label="Text formatting">
        {tools.map((tool) => (
          <button
            key={tool.title}
            type="button"
            title={tool.title}
            aria-label={tool.title}
            aria-pressed={tool.active}
            className={tool.active ? "is-active" : ""}
            onMouseDown={(event) => event.preventDefault()}
            onClick={tool.run}
            disabled={disabled}
          >{tool.label}</button>
        ))}
        <span className="impilo-richtext-toolbar-divider" />
        {[
          ["left", "Left"], ["center", "Center"], ["right", "Right"], ["justify", "Justify"]
        ].map(([align, label]) => (
          <button key={align} type="button" title={`Align ${label.toLowerCase()}`} disabled={disabled}
            className={editor.isActive({ textAlign: align }) ? "is-active" : ""}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().setTextAlign(align).run()}>{label}</button>
        ))}
        <span className="impilo-richtext-toolbar-divider" />
        <div className="impilo-richtext-colour">
          <button
            type="button"
            title="Text colour"
            aria-haspopup="true"
            aria-expanded={paletteOpen}
            disabled={disabled}
            className={`impilo-richtext-colour-button${editor.isActive("tone") ? " is-active" : ""}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setPaletteOpen((open) => !open)}
          >
            <span className="impilo-richtext-colour-letter" style={{ borderColor: currentSwatch }}>A</span> Colour ▾
          </button>
          {paletteOpen && (
            <div
              className="impilo-richtext-palette"
              role="group"
              aria-label="Text colours"
              onKeyDown={(event) => { if (event.key === "Escape") setPaletteOpen(false); }}
            >
              {[["theme", "Theme colours (follow the theme)"], ["bright", "Bright colours"]].map(([group, label]) => (
                <div key={group} className="impilo-richtext-palette-group">
                  <span className="impilo-richtext-palette-label">{label}</span>
                  <div className="impilo-richtext-palette-swatches">
                    {TEXT_COLOURS.filter((c) => c.group === group).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        title={c.name}
                        aria-label={c.name}
                        aria-pressed={currentTone.tone === c.id}
                        className={`impilo-richtext-palette-swatch${currentTone.tone === c.id ? " is-active" : ""}`}
                        style={{ background: c.swatch }}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => applyColour({ tone: c.id, color: null })}
                      />
                    ))}
                  </div>
                </div>
              ))}
              <div className="impilo-richtext-palette-row">
                <label className="impilo-richtext-palette-custom">
                  <input
                    type="color"
                    value={safeColour(currentTone.color) || "#ff2d87"}
                    onChange={(event) => applyColour({ tone: null, color: safeColour(event.target.value) })}
                  />
                  Custom…
                </label>
                <button
                  type="button"
                  className="impilo-richtext-palette-clear"
                  disabled={!editor.isActive("tone")}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => { editor.chain().focus().unsetMark("tone").run(); setPaletteOpen(false); }}
                >✕ Normal colour</button>
              </div>
            </div>
          )}
        </div>
        <span className="impilo-richtext-toolbar-spacer" />
        <button type="button" title="Undo" onMouseDown={(event) => event.preventDefault()} onClick={() => editor.chain().focus().undo().run()} disabled={disabled || !editor.can().undo()}>↶</button>
        <button type="button" title="Redo" onMouseDown={(event) => event.preventDefault()} onClick={() => editor.chain().focus().redo().run()} disabled={disabled || !editor.can().redo()}>↷</button>
      </div>
      <EditorContent editor={editor} />
      <div className="impilo-richtext-footer">
        <span>Formatting is saved in the article's JSON content.</span>
        <span>{editor.getText().trim() ? editor.getText().trim().split(/\s+/).length : 0} words</span>
      </div>
    </div>
  );
}

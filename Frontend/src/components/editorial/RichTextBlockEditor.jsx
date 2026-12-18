import React, { useEffect } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { Mark, mergeAttributes } from "@tiptap/react";
import { legacyTextToRichText, textFromRichText, THEME_TONES } from "./RichTextRenderer";
import { makeThemeStyle } from "../../lib/editorialDesign";

// Text colour from the article's theme: stored as a name ("accent"), shown with CSS.
const ToneMark = Mark.create({
  name: "tone",
  addAttributes() {
    return {
      tone: {
        default: "accent",
        parseHTML: (el) => el.getAttribute("data-tone"),
        renderHTML: (attrs) => ({ "data-tone": attrs.tone, class: `impilo-tone impilo-tone-${attrs.tone}` }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-tone]", getAttrs: (el) => (THEME_TONES.includes(el.getAttribute("data-tone")) ? {} : false) }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes), 0];
  },
});

const TONE_BUTTONS = [
  { tone: "accent", title: "Theme colour" },
  { tone: "gold", title: "IMPILO gold" },
  { tone: "muted", title: "Soft grey" },
];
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

  if (!editor) return <div className="impilo-richtext-loading">Loading editor…</div>;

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
        <span className="impilo-richtext-toolbar-label" aria-hidden="true">Colour</span>
        {TONE_BUTTONS.map(({ tone, title }) => (
          <button
            key={tone}
            type="button"
            title={`${title} (follows the article theme)`}
            aria-label={`Text colour: ${title}`}
            aria-pressed={editor.isActive("tone", { tone })}
            className={`impilo-richtext-swatch impilo-tone-swatch-${tone}${editor.isActive("tone", { tone }) ? " is-active" : ""}`}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => editor.chain().focus().setMark("tone", { tone }).run()}
          ><span aria-hidden="true">A</span></button>
        ))}
        <button
          type="button"
          title="Normal text colour"
          aria-label="Remove text colour"
          disabled={disabled || !editor.isActive("tone")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => editor.chain().focus().unsetMark("tone").run()}
        >✕</button>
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

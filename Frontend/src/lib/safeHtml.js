// Cleans article HTML before it is put on the public site. No dependencies: runs the same in the
// SSR server and the browser, so server and client render identical markup.
//
// How: every tag is rebuilt from scratch. Only tags on the list survive, and they keep NO attributes
// except a link's href (checked: http, https, mailto, tel, or a site-relative link). Scripts, styles,
// frames and comments are removed with their content; any other "<" is shown as text.
// So nothing a writer pastes can run code in a reader's browser.

const ALLOWED = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s", "blockquote", "ul", "ol", "li",
  "h2", "h3", "h4", "a", "span", "hr", "sup", "sub", "code", "pre", "figure", "figcaption",
]);
const VOID = new Set(["br", "hr"]);
const DROP_WITH_CONTENT =
  /<(script|style|iframe|object|embed|noscript|template|svg|math|textarea|title|xmp|noembed|noframes|head|select|button|form)\b[\s\S]*?<\/\1\s*>/gi;

const escapeText = (s) => s.replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16) || 32))
    .replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Number(d) || 32))
    .replace(/&colon;/gi, ":").replace(/&tab;/gi, "\t").replace(/&newline;/gi, "\n")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

/** A link target that is safe to put in href, or null. */
export function safeHref(raw) {
  if (typeof raw !== "string") return null;
  const value = decodeEntities(raw).trim();
  // remove everything a browser ignores inside a scheme ("java\tscript:")
  const compact = value.replace(/[\u0000- \u007f-\u009f]/g, "");
  if (!compact) return null;
  if (/^(https?:|mailto:|tel:)/i.test(compact)) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(compact)) return null; // any other scheme: javascript:, data:, vbscript:...
  if (compact.startsWith("//")) return null; // protocol-relative: could point anywhere
  if (/^[/#?]/.test(compact)) return value; // same-site link
  return null;
}

function hrefOf(attrs) {
  const m = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(attrs);
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : null;
}

export function sanitizeHtml(input) {
  let html = String(input ?? "");
  html = html.replace(/<!--[\s\S]*?(-->|$)/g, "");
  let prev;
  do { prev = html; html = html.replace(DROP_WITH_CONTENT, ""); } while (html !== prev);

  let out = "";
  let last = 0;
  const tagRe = /<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)\b([^<>]*)>/g;
  let m;
  while ((m = tagRe.exec(html))) {
    out += escapeText(html.slice(last, m.index));
    last = tagRe.lastIndex;
    const closing = m[1] === "/";
    const name = m[2].toLowerCase();
    if (!ALLOWED.has(name)) continue; // unknown tag: dropped, its text stays
    if (closing) {
      if (!VOID.has(name)) out += `</${name}>`;
      continue;
    }
    if (name === "a") {
      const href = safeHref(hrefOf(m[3]) ?? "");
      out += href
        ? `<a href="${escapeAttr(href)}" rel="noopener noreferrer nofollow" target="_blank">`
        : "<a>";
      continue;
    }
    out += `<${name}>`;
  }
  out += escapeText(html.slice(last));
  return out;
}

export default sanitizeHtml;

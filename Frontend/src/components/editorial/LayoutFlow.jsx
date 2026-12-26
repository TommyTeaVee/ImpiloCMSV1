import React from "react";
import RichTextRenderer, { textFromRichText } from "./RichTextRenderer.jsx";
import { EDITORIAL_TEMPLATES, textColumnsStyle } from "../../lib/editorialDesign";

/*
 * LayoutFlow draws the "flow" layouts (Model Editorial, Comp Card, Cover Story, Lookbook, Spread,
 * Interview, News Report, Timeline, List / Guide, Longread, Artist Feature). One component, used in three places,
 * so a story looks the same in the editor preview, the magazine and on the web:
 *   - EditorialArticlePreview (editor "See how it looks")
 *   - PageRenderer (magazine page; may get one part of a long article)
 *   - ArticlePage (/articles/:slug)
 *
 * It arranges blocks by their TYPE and ORDER, so editors don't set roles: the first picture is the
 * hero, headings become questions / dates / numbered items, pictures next to each other become a
 * grid. Roles saved by a layout's starter blocks are used where they help (stats, callout).
 * Styles: src/styles/37-layout-flow.css (colours come from the article's theme).
 */

const HEADER_ROLES = new Set(["title", "deck", "eyebrow"]);

const roleOf = (b) => b?.content?.editorialLayout?.role || "";
const typeOf = (b) => {
  const t = String(b?.type || "TEXT").toUpperCase();
  if (t === "PARAGRAPH") return "TEXT";
  if (t === "SUBHEADING") return "HEADING";
  return t;
};
const isFootnote = (b) => {
  const l = b?.content?.editorialLayout || {};
  return typeOf(b) === "TEXT" && (l.variant === "FOOTNOTE" || l.role === "footnote" || b?.content?.footnote === true);
};
const plain = (v) => String(v || "").replace(/<[^>]*>/g, " ").replace(/[ \t]+/g, " ").trim();
export function blockPlainText(b) {
  const rich = b?.content?.richText;
  if (rich?.type === "doc") return textFromRichText(rich);
  return plain(b?.content?.text);
}
const mediaUrl = (b) => b?.media?.url || b?.content?.url || "";
const isPlaceholderUrl = (u) => /YOUR_[A-Z_]+_URL/.test(u);
const keyOf = (b, i) => b?.id || b?.clientId || `lf-${i}`;

/** Blocks the body shows: no header blocks, no footnotes, no empty ones. */
function bodyBlocks(blocks) {
  return (blocks || []).filter((b) => {
    if (!b || HEADER_ROLES.has(roleOf(b)) || isFootnote(b)) return false;
    const t = typeOf(b);
    if (["IMAGE", "VIDEO", "AUDIO"].includes(t)) {
      const u = mediaUrl(b);
      return Boolean((u && !isPlaceholderUrl(u)) || b?.media?.externalId || b?.media?.providerId);
    }
    return Boolean(blockPlainText(b));
  });
}

/* ------------------------------------------------------------ single blocks */

function Rich({ block, className = "", columns = true }) {
  return (
    <RichTextRenderer
      richText={block?.content?.richText}
      legacyText={block?.content?.text || ""}
      className={`impilo-richtext-rendered ${className}`.trim()}
      style={columns ? textColumnsStyle(block) : undefined}
    />
  );
}

function Picture({ block, className = "", eager = false }) {
  const media = block?.media || {};
  const url = mediaUrl(block);
  const caption = media.caption || block?.content?.caption;
  return (
    <figure className={`lf-figure ${className}`.trim()}>
      <img src={url} alt={media.altText || block?.content?.alt || caption || ""} loading={eager ? "eager" : "lazy"} />
      {caption && <figcaption>{caption}</figcaption>}
      {media.credit && <small className="lf-credit">© {media.credit}</small>}
    </figure>
  );
}

function Video({ block, className = "" }) {
  const media = block?.media || {};
  const id = media.externalId || media.providerId;
  const youTube = String(media.provider || "").toUpperCase() === "YOUTUBE" && id;
  return (
    <figure className={`lf-figure lf-video ${className}`.trim()}>
      <div className="lf-video-frame">
        {youTube ? (
          <iframe
            src={`https://www.youtube.com/embed/${id}`}
            title={media.caption || "IMPILO video"}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <video src={mediaUrl(block)} controls playsInline preload="metadata" />
        )}
      </div>
      {media.caption && <figcaption>{media.caption}</figcaption>}
    </figure>
  );
}

function Audio({ block }) {
  const media = block?.media || {};
  return (
    <figure className="lf-audio">
      <span className="lf-audio-label">IMPILO AUDIO</span>
      <audio src={mediaUrl(block)} controls preload="metadata" />
      {media.caption && <figcaption>{media.caption}</figcaption>}
    </figure>
  );
}

function Quote({ block, className = "" }) {
  const author = block?.content?.author;
  return (
    <blockquote className={`lf-quote ${className}`.trim()}>
      <span className="lf-quote-mark" aria-hidden="true">“</span>
      <Rich block={block} columns={false} />
      {author && <cite>{author}</cite>}
    </blockquote>
  );
}

// "Label: value" on most lines -> a stats list (comp cards, fact boxes).
// A first line like "What we know:" (label, no value) becomes the box title.
function statsOf(block) {
  const lines = blockPlainText(block).split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return null;
  const pairs = lines.map((l) => l.match(/^([^:]{2,28}):\s*(.*)$/)).filter(Boolean);
  if (pairs.length < Math.ceil(lines.length * 0.6)) return null;
  const title = pairs[0] && !pairs[0][2].trim() && pairs[0].index === 0 && lines[0] === pairs[0][0] ? pairs[0][1].trim() : "";
  const filled = pairs.filter((m) => m[2].trim()).map((m) => [m[1].trim(), m[2].trim()]);
  return filled.length ? { title, pairs: filled } : null;
}

function Stats({ stats, className = "" }) {
  return (
    <div className={`lf-stats-box ${className}`.trim()}>
      {stats.title && <span className="lf-kicker lf-stats-title">{stats.title}</span>}
      <dl className="lf-stats">
        {stats.pairs.map(([k, v], i) => (
          <div key={i}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Block({ block, className = "", eager = false }) {
  const type = typeOf(block);
  const role = roleOf(block);
  if (type === "IMAGE") return <Picture block={block} className={className} eager={eager} />;
  if (type === "VIDEO") return <Video block={block} className={className} />;
  if (type === "AUDIO") return <Audio block={block} />;
  if (type === "QUOTE") return <Quote block={block} className={className} />;
  if (type === "HEADING") return <h2 className={`lf-heading ${className}`.trim()}>{blockPlainText(block)}</h2>;
  const stats = role === "stats" || role === "callout" ? statsOf(block) : null;
  if (stats) return <Stats stats={stats} className={`${role === "callout" ? "is-callout " : ""}${className}`} />;
  if (role === "callout") {
    return (
      <aside className={`lf-callout ${className}`.trim()}>
        <Rich block={block} columns={false} />
      </aside>
    );
  }
  return <Rich block={block} className={`lf-text ${className}`.trim()} />;
}

/** Blocks in order; two or more pictures in a row become one gallery. */
function Run({ blocks, gallery = "grid", dropcap = null }) {
  const out = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (typeOf(b) === "IMAGE") {
      let j = i;
      while (j + 1 < blocks.length && typeOf(blocks[j + 1]) === "IMAGE") j++;
      if (j > i) {
        const group = blocks.slice(i, j + 1);
        out.push(
          <div key={keyOf(b, i)} className={`lf-gallery lf-gallery--${gallery} lf-count-${Math.min(group.length, 9)}`}>
            {group.map((g, k) => <Picture key={keyOf(g, k)} block={g} />)}
          </div>
        );
        i = j;
        continue;
      }
    }
    out.push(<Block key={keyOf(b, i)} block={b} className={b === dropcap ? "lf-dropcap" : ""} />);
  }
  return out;
}

/** [{ heading, blocks }]; the first group has no heading (what comes before the first heading). */
function byHeadings(blocks) {
  const groups = [{ heading: null, blocks: [] }];
  for (const b of blocks) {
    if (typeOf(b) === "HEADING") groups.push({ heading: b, blocks: [] });
    else groups[groups.length - 1].blocks.push(b);
  }
  return groups;
}

/** Take the first block matching test out of list (returns it, or null). */
function takeFirst(list, test) {
  const i = list.findIndex(test);
  return i >= 0 ? list.splice(i, 1)[0] : null;
}
const isImage = (b) => typeOf(b) === "IMAGE";
const isText = (b) => typeOf(b) === "TEXT" && roleOf(b) !== "callout" && roleOf(b) !== "stats";

/* ------------------------------------------------------------ layouts */

function Sections({ groups, kicker, numberFrom = 1, className = "lf-section", dropcap = null }) {
  let n = numberFrom - 1;
  return groups.map((g, i) => {
    if (!g.heading) return g.blocks.length ? <Run key={`g${i}`} blocks={g.blocks} dropcap={dropcap} /> : null;
    n += 1;
    return (
      <section key={keyOf(g.heading, i)} className={className}>
        {kicker && <span className="lf-kicker">{kicker(n)}</span>}
        <h2 className="lf-heading">{blockPlainText(g.heading)}</h2>
        <Run blocks={g.blocks} dropcap={dropcap} />
      </section>
    );
  });
}

function ModelEditorial({ blocks, lead }) {
  const rest = [...blocks];
  const hero = lead ? takeFirst(rest, isImage) : null;
  const statement = lead ? takeFirst(rest, (b) => typeOf(b) === "QUOTE") : null;
  const portrait = lead ? takeFirst(rest, isImage) : null;
  const groups = byHeadings(rest);
  const intro = groups[0].blocks;
  return (
    <>
      {hero && <Picture block={hero} className="lf-model-hero" eager />}
      {statement && <Quote block={statement} className="lf-statement" />}
      {(portrait || intro.length > 0) && (
        <div className={`lf-model-intro${portrait ? "" : " no-portrait"}`}>
          {portrait && <Picture block={portrait} className="lf-portrait-round" />}
          <div className="lf-model-bio">
            {lead && <span className="lf-kicker">EDITORIAL BIO</span>}
            <Run blocks={intro} />
          </div>
        </div>
      )}
      <Sections groups={groups.slice(1)} />
    </>
  );
}

function CompCard({ blocks, lead }) {
  const rest = [...blocks];
  const main = lead ? takeFirst(rest, isImage) : null;
  const statsBlock = takeFirst(rest, (b) => typeOf(b) === "TEXT" && statsOf(b));
  const texts = rest.filter((b) => !isImage(b));
  const looks = rest.filter(isImage);
  return (
    <>
      <div className={`lf-comp${main ? "" : " no-main"}`}>
        {main && <Picture block={main} className="lf-comp-main" eager />}
        <div className="lf-comp-side">
          {statsBlock && <Stats stats={statsOf(statsBlock)} className="lf-comp-stats" />}
          <Run blocks={texts} />
        </div>
      </div>
      {looks.length > 0 && (
        <div className={`lf-gallery lf-gallery--strip lf-count-${Math.min(looks.length, 9)}`}>
          {looks.map((b, i) => <Picture key={keyOf(b, i)} block={b} />)}
        </div>
      )}
    </>
  );
}

function CoverStory({ blocks, lead, header }) {
  const rest = [...blocks];
  const cover = lead ? takeFirst(rest, isImage) : null;
  const dropcap = lead ? rest.find(isText) || null : null;
  return (
    <>
      {lead && (
        <header
          className={`lf-cover${cover ? "" : " no-image"}`}
          style={cover ? { backgroundImage: `url("${String(mediaUrl(cover)).replace(/"/g, "%22")}")` } : undefined}
        >
          <div className="lf-cover-copy">
            {header?.eyebrow && <span className="lf-cover-eyebrow">{header.eyebrow}</span>}
            {header?.title && <h1>{header.title}</h1>}
            {header?.deck && <p>{header.deck}</p>}
          </div>
          {cover?.media?.credit && <small className="lf-credit">© {cover.media.credit}</small>}
        </header>
      )}
      <Sections groups={byHeadings(rest)} dropcap={dropcap} />
    </>
  );
}

function Lookbook({ blocks }) {
  return <div className="lf-lookbook"><Run blocks={blocks} gallery="mosaic" /></div>;
}

function Spread({ blocks, lead }) {
  const rest = [...blocks];
  const picture = lead ? takeFirst(rest, (b) => isImage(b) || typeOf(b) === "VIDEO") : null;
  return (
    <div className={`lf-spread${picture ? "" : " no-picture"}`}>
      {picture && (
        <div className="lf-spread-left">
          <Block block={picture} className="lf-spread-picture" eager />
        </div>
      )}
      <div className="lf-spread-right">
        <Sections groups={byHeadings(rest)} />
      </div>
    </div>
  );
}

function Interview({ blocks, lead }) {
  const rest = [...blocks];
  const groups = byHeadings(rest);
  const intro = [...groups[0].blocks];
  const portrait = lead ? takeFirst(intro, isImage) : null;
  return (
    <>
      {(portrait || intro.length > 0) && (
        <div className={`lf-interview-intro${portrait ? "" : " no-portrait"}`}>
          {portrait && <Picture block={portrait} className="lf-interview-portrait" eager />}
          <div><Run blocks={intro} /></div>
        </div>
      )}
      {groups.slice(1).map((g, i) => (
        <section key={keyOf(g.heading, i)} className="lf-qa">
          <h2 className="lf-question"><span aria-hidden="true">Q</span>{blockPlainText(g.heading)}</h2>
          {g.blocks.length > 0 && (
            <div className="lf-answer"><span aria-hidden="true">A</span><div><Run blocks={g.blocks} /></div></div>
          )}
        </section>
      ))}
    </>
  );
}

function NewsReport({ blocks, lead, header }) {
  const rest = [...blocks];
  const hero = lead ? takeFirst(rest, (b) => isImage(b) || typeOf(b) === "VIDEO") : null;
  const standfirst = lead ? takeFirst(rest, isText) : null;
  return (
    <>
      {lead && (
        <div className="lf-news-band">
          <span>{header?.eyebrow || "IMPILO NEWS"}</span>
          <i aria-hidden="true" />
        </div>
      )}
      {standfirst && <Rich block={standfirst} className="lf-standfirst" columns={false} />}
      {hero && <Block block={hero} className="lf-news-hero" eager />}
      <div className="lf-news-body">
        <Sections groups={byHeadings(rest)} />
      </div>
    </>
  );
}

function Timeline({ blocks }) {
  const groups = byHeadings(blocks);
  return (
    <>
      {groups[0].blocks.length > 0 && <div className="lf-timeline-intro"><Run blocks={groups[0].blocks} /></div>}
      {groups.length > 1 && (
        <ol className="lf-timeline">
          {groups.slice(1).map((g, i) => (
            <li key={keyOf(g.heading, i)} className="lf-moment">
              <h2 className="lf-moment-date">{blockPlainText(g.heading)}</h2>
              <div className="lf-moment-body"><Run blocks={g.blocks} /></div>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function ListGuide({ blocks, numberFrom }) {
  return (
    <Sections
      groups={byHeadings(blocks)}
      numberFrom={numberFrom}
      className="lf-list-item"
      kicker={(n) => String(n).padStart(2, "0")}
    />
  );
}

function Longread({ blocks, lead, numberFrom }) {
  const rest = [...blocks];
  const hero = lead ? takeFirst(rest, (b) => isImage(b) || typeOf(b) === "VIDEO") : null;
  const dropcap = lead ? rest.find(isText) || null : null;
  return (
    <>
      {hero && <Block block={hero} className="lf-longread-hero" eager />}
      <div className="lf-longread-body">
        <Sections groups={byHeadings(rest)} numberFrom={numberFrom} className="lf-chapter" kicker={(n) => `CHAPTER ${n}`} dropcap={dropcap} />
      </div>
    </>
  );
}

/* ---------- ARTIST FEATURE ----------
 * Cover (first picture, headline on it) -> intro with drop cap -> the story.
 * Headings ending in "?" (or starter "question" headings) become Q&A; other headings are sections.
 * Pictures are hung as framed artworks; their caption is the label, their credit the line under it.
 * A text block with the role "artist-card" becomes the About the artist card at the end, and
 * "disclosure" a small note (for example how the work was made). */

const isQuestion = (h) => roleOf(h) === "question" || /\?\s*$/.test(blockPlainText(h));

function Artwork({ block, eager = false }) {
  const media = block?.media || {};
  const caption = media.caption || block?.content?.caption || "";
  const [title, ...more] = String(caption).split(/(?<=[.])\s+/);
  return (
    <figure className="lf-artwork">
      <div className="lf-artwork-frame">
        <img src={mediaUrl(block)} alt={media.altText || block?.content?.alt || caption || ""} loading={eager ? "eager" : "lazy"} />
      </div>
      {(caption || media.credit) && (
        <figcaption className="lf-artwork-label">
          {title && <strong>{title}</strong>}
          {more.length > 0 && <span>{more.join(" ")}</span>}
          {media.credit && <small>© {media.credit}</small>}
        </figcaption>
      )}
    </figure>
  );
}

function ArtRun({ blocks, dropcap = null }) {
  const out = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (isImage(b)) {
      let j = i;
      while (j + 1 < blocks.length && isImage(blocks[j + 1])) j++;
      const group = blocks.slice(i, j + 1);
      out.push(
        <div key={keyOf(b, i)} className={`lf-salon lf-count-${Math.min(group.length, 9)}`}>
          {group.map((g, k) => <Artwork key={keyOf(g, k)} block={g} />)}
        </div>
      );
      i = j;
      continue;
    }
    const role = roleOf(b);
    if (role === "disclosure") {
      out.push(<div key={keyOf(b, i)} className="lf-disclosure"><Rich block={b} columns={false} /></div>);
      continue;
    }
    if (typeOf(b) === "QUOTE") {
      out.push(<Quote key={keyOf(b, i)} block={b} className="lf-art-statement" />);
      continue;
    }
    out.push(<Block key={keyOf(b, i)} block={b} className={b === dropcap ? "lf-dropcap" : ""} />);
  }
  return out;
}

function ArtistCard({ block, portrait }) {
  const lines = blockPlainText(block).split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const titled = lines.length > 1 && /^about\b/i.test(lines[0]);
  return (
    <aside className={`lf-artist-card${portrait ? "" : " no-portrait"}`}>
      {portrait && <Picture block={portrait} className="lf-artist-card-portrait" />}
      <div>
        <span className="lf-kicker">{titled ? lines[0].replace(/:\s*$/, "") : "About the artist"}</span>
        {titled ? (
          lines.slice(1).map((l, i) => <p key={i}>{linkify(l)}</p>)
        ) : (
          <Rich block={block} columns={false} />
        )}
      </div>
    </aside>
  );
}

// "@handle" and web addresses in the artist card become links
function linkify(line) {
  const parts = String(line).split(/(https?:\/\/\S+|www\.\S+|@[A-Za-z0-9_.]{2,30})/g);
  return parts.map((p, i) => {
    if (/^@/.test(p)) return <a key={i} href={`https://instagram.com/${p.slice(1).replace(/\.$/, "")}`} target="_blank" rel="noopener noreferrer">{p}</a>;
    if (/^(https?:\/\/|www\.)/.test(p)) {
      const href = p.replace(/[.,)]+$/, "");
      return <a key={i} href={href.startsWith("http") ? href : `https://${href}`} target="_blank" rel="noopener noreferrer">{p}</a>;
    }
    return p;
  });
}

function ArtistFeature({ blocks, lead, header }) {
  const rest = [...blocks];
  const cover = lead ? takeFirst(rest, isImage) : null;
  // the About card: a block with the starter role, or any text that starts "About the artist"
  const card = takeFirst(rest, (b) => roleOf(b) === "artist-card")
    || takeFirst(rest, (b) => typeOf(b) === "TEXT" && /^about the artist\b/i.test(blockPlainText(b)));
  const cardPortrait = card ? takeFirst(rest, (b) => isImage(b) && roleOf(b) === "artist-portrait") : null;
  const dropcap = lead ? rest.find(isText) || null : null;
  const groups = byHeadings(rest);
  return (
    <>
      {lead && (
        <header
          className={`lf-cover lf-artist-cover${cover ? "" : " no-image"}`}
          style={cover ? { backgroundImage: `url("${String(mediaUrl(cover)).replace(/"/g, "%22")}")` } : undefined}
        >
          <div className="lf-cover-copy">
            <span className="lf-cover-eyebrow">{header?.eyebrow || "ARTIST FEATURE"}</span>
            {header?.title && <h1>{header.title}</h1>}
            {header?.deck && <p>{header.deck}</p>}
          </div>
          {(cover?.media?.caption || cover?.media?.credit) && (
            <small className="lf-credit">
              {cover.media.caption}{cover.media.caption && cover.media.credit ? " · " : ""}{cover.media.credit && `© ${cover.media.credit}`}
            </small>
          )}
        </header>
      )}
      {groups.map((g, i) => {
        if (!g.heading) return g.blocks.length ? <div key={`g${i}`} className="lf-art-intro"><ArtRun blocks={g.blocks} dropcap={dropcap} /></div> : null;
        if (isQuestion(g.heading)) {
          return (
            <section key={keyOf(g.heading, i)} className="lf-qa lf-art-qa">
              <h2 className="lf-question"><span aria-hidden="true">Q</span>{blockPlainText(g.heading)}</h2>
              {g.blocks.length > 0 && (
                <div className="lf-answer"><span aria-hidden="true">A</span><div><ArtRun blocks={g.blocks} /></div></div>
              )}
            </section>
          );
        }
        return (
          <section key={keyOf(g.heading, i)} className="lf-section lf-art-section">
            <h2 className="lf-heading lf-art-heading">{blockPlainText(g.heading)}</h2>
            <ArtRun blocks={g.blocks} />
          </section>
        );
      })}
      {card && <ArtistCard block={card} portrait={cardPortrait} />}
    </>
  );
}

const LAYOUTS = {
  MODEL_EDITORIAL: ModelEditorial,
  COMP_CARD: CompCard,
  COVER_STORY: CoverStory,
  LOOKBOOK: Lookbook,
  SPREAD: Spread,
  INTERVIEW: Interview,
  NEWS_REPORT: NewsReport,
  TIMELINE: Timeline,
  LIST_GUIDE: ListGuide,
  LONGREAD: Longread,
  ARTIST_FEATURE: ArtistFeature,
};

/** Does this layout draw the headline itself (so the page should not show its own)? */
export const layoutDrawsHeadline = (templateId, isContinuation = false) =>
  (templateId === "COVER_STORY" || templateId === "ARTIST_FEATURE") && !isContinuation;

/**
 * @param templateId  a flow layout id (see EDITORIAL_TEMPLATES[id].flow)
 * @param blocks      the article's blocks (or one magazine part of them)
 * @param isContinuation  true for magazine parts after the first: no hero/cover/standfirst again
 * @param headingOffset   headings in earlier magazine parts, so chapters and list numbers carry on
 * @param header      { eyebrow, title, deck } for layouts that draw the headline (Cover Story)
 */
export default function LayoutFlow({ templateId, blocks, isContinuation = false, headingOffset = 0, header, className = "" }) {
  const Layout = LAYOUTS[templateId];
  if (!Layout) return null;
  const body = bodyBlocks(blocks);
  const template = EDITORIAL_TEMPLATES[templateId];
  return (
    <div className={`lf lf--${templateId.toLowerCase()} ${className}`.trim()} data-layout={templateId}>
      <Layout
        blocks={body}
        lead={!isContinuation}
        numberFrom={headingOffset + 1}
        header={{ eyebrow: header?.eyebrow || template?.eyebrow, title: header?.title, deck: header?.deck }}
      />
    </div>
  );
}

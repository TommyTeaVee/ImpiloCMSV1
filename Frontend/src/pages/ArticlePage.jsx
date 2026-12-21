import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import api from "../services/api";
import NotFound from "./NotFound";
import { useInitialData } from "../initialData";
import {
  articleHeadline,
  blockContent,
  blockRole,
  blockText,
  isHeaderRole,
  sortedBlocks,
} from "../lib/articleBlocks";
import { sanitizeHtml } from "../lib/safeHtml";
import RichTextRenderer from "../components/editorial/RichTextRenderer";
import { readEditorialSettings, makeThemeStyle, isFlowTemplate } from "../lib/editorialDesign";
import LayoutFlow, { layoutDrawsHeadline } from "../components/editorial/LayoutFlow";
import CommentThread from "../components/comments/CommentThread.jsx";

const unwrap = (j) => j?.article ?? j?.data ?? j;

// Same date on the server (UTC) and in the browser (South Africa), so hydration never disagrees.
const formatDate = (d) =>
  new Date(d).toLocaleDateString("en-ZA", { dateStyle: "long", timeZone: "Africa/Johannesburg" });

// Paragraphs: HTML from the editor is kept; plain text is split on blank lines / new lines.
function Text({ text, className }) {
  if (!text || !text.trim()) return null;
  if (text.trim().startsWith("<")) {
    // cleaned first: nothing in an article can run code in a reader's browser
    return <div className={className} dangerouslySetInnerHTML={{ __html: sanitizeHtml(text) }} />;
  }
  return text
    .split(/\n+/)
    .filter((p) => p.trim())
    .map((p, i) => (
      <p key={i} className={className}>
        {p}
      </p>
    ));
}

function Media({ media, children }) {
  return (
    <figure>
      {children}
      {media?.caption && <figcaption>{media.caption}</figcaption>}
      {media?.credit && <small>© {media.credit}</small>}
    </figure>
  );
}

// Text with its formatting (bold, italics, links, lists) when the editor saved it, else plain text.
function BodyText({ block, className }) {
  const rich = blockContent(block).richText;
  if (rich?.type === "doc") return <RichTextRenderer richText={rich} className={className} />;
  return <Text text={blockText(block)} className={className} />;
}

// Every block type the magazine reader shows is shown here too.
function Block({ block }) {
  const content = blockContent(block);
  const type = String(block.type || "TEXT").toUpperCase();
  const role = blockRole(block);

  if (isHeaderRole(role) || role === "footnote") return null;

  switch (type) {
    case "TEXT":
    case "PARAGRAPH":
      if (role === "callout") {
        return (
          <aside className="uk-card uk-card-default uk-card-body uk-margin">
            <BodyText block={block} />
          </aside>
        );
      }
      return <BodyText block={block} />;

    case "HEADING":
    case "SUBHEADING": {
      const t = blockText(block).trim();
      return t ? <h2>{t}</h2> : null;
    }

    case "QUOTE":
      return (
        <blockquote>
          <BodyText block={block} />
          {content.author && <footer>{content.author}</footer>}
        </blockquote>
      );

    case "IMAGE": {
      const media = block.media || {};
      const url = media.url || content.url;
      if (!url || /YOUR_[A-Z_]+_URL/.test(url)) return null; // placeholder URLs from templates
      return (
        <Media media={{ caption: media.caption || content.caption, credit: media.credit }}>
          <img
            src={url}
            alt={content.alt ?? media.altText ?? media.alt ?? media.caption ?? ""}
            loading="lazy"
            style={{ maxWidth: "100%", height: "auto" }}
          />
        </Media>
      );
    }

    case "VIDEO": {
      const media = block.media;
      if (!media) return null;
      const id = media.externalId || media.providerId;
      if (String(media.provider || "").toUpperCase() === "YOUTUBE" && id) {
        return (
          <Media media={media}>
            <div style={{ position: "relative", paddingTop: "56.25%" }}>
              <iframe
                src={`https://www.youtube.com/embed/${id}`}
                title={media.caption || "IMPILO Magazine video"}
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
              />
            </div>
          </Media>
        );
      }
      if (!media.url) return null;
      return (
        <Media media={media}>
          <video src={media.url} controls playsInline preload="metadata" style={{ maxWidth: "100%" }} />
        </Media>
      );
    }

    case "AUDIO":
      if (!block.media?.url) return null;
      return (
        <Media media={block.media}>
          <audio src={block.media.url} controls preload="metadata" />
        </Media>
      );

    default:
      return null;
  }
}

export default function ArticlePage() {
  const { slug } = useParams();
  const initial = useInitialData(`article:${slug}`);
  const [article, setArticle] = useState(initial ?? null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (article && (article.slug === slug || initial)) return;
    setMissing(false);
    api
      .get(`/articles/public/${slug}`)
      .then((r) => setArticle(unwrap(r.data)))
      .catch(() => setMissing(true));
  }, [slug]);

  const headline = article ? articleHeadline(article) : null;

  // Keep the browser title (and Matomo's page title) in step when moving between pages in the app.
  useEffect(() => {
    if (headline) document.title = `${headline.title} | Impilo Magazine`;
  }, [headline?.title]);

  if (missing) return <NotFound />;
  if (!article) return null;

  const blocks = sortedBlocks(article);
  const footnotes = blocks.filter((b) => blockRole(b) === "footnote");
  const author = article.author?.displayName ?? article.author?.username;
  // the same theme the article has in the editor and the magazine
  const design = readEditorialSettings(blocks);

  // newer layouts: drawn by LayoutFlow, exactly like the magazine and the editor preview
  const flow = design.hasMetadata && isFlowTemplate(design.templateId);
  const ownHeadline = flow && layoutDrawsHeadline(design.templateId);

  return (
    <article
      className={`uk-container${flow ? "" : " uk-container-small"} uk-margin-top impilo-public-article${design.hasMetadata ? " is-themed" : ""}${flow ? ` is-flow impilo-template-${design.templateId.toLowerCase()}` : ""}`}
      style={design.hasMetadata ? makeThemeStyle(design.theme) : undefined}
      data-theme={design.themeId}
    >
      {!ownHeadline && <h1>{headline.title}</h1>}
      {!ownHeadline && headline.subtitle && <p className="uk-text-lead">{headline.subtitle}</p>}
      <p className="uk-text-meta">
        {author && <>By {author} · </>}
        {article.publishedAt && formatDate(article.publishedAt)}
      </p>

      {flow ? (
        <LayoutFlow
          templateId={design.templateId}
          blocks={blocks}
          header={{ eyebrow: design.template?.eyebrow, title: headline.title, deck: headline.subtitle }}
        />
      ) : (
        blocks.map((block, i) => <Block key={block.id ?? i} block={block} />)
      )}

      {footnotes.length > 0 && (
        <section className="uk-margin-medium-top">
          <h2 className="uk-h4">References</h2>
          <ol>
            {footnotes.map((b, i) => (
              <li key={b.id ?? i}>
                <Text text={blockText(b)} />
              </li>
            ))}
          </ol>
        </section>
      )}

      {article.id && <CommentThread articleId={article.id} />}

      <p>
        <Link to="/">← More from Impilo</Link>
      </p>
    </article>
  );
}

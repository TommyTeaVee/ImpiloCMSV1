import { useEffect, useMemo, useRef, useState } from "react";

import api from "../services/api";

// ==================================================
// R2 MEDIA LIBRARY
// --------------------------------------------------
// Browse a Cloudflare R2 folder and pick a photo, video or sound.
// Photos load as small previews (made once on the server and kept in
// R2), laid out by shape: landscape tiles are wide, portrait tiles are
// tall. Two views: Tiles (a mosaic) and Filmstrip (a big preview with
// a strip underneath).
// ==================================================

const VIEW_KEY = "impilo.r2Library.view";
const FOLDER_KEY = "impilo.r2Library.folder";

const readPref = (k, fallback) => {
  try {
    return localStorage.getItem(k) || fallback;
  } catch {
    return fallback;
  }
};
const savePref = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* private mode */
  }
};

// a preview address from the API ("/cloudfront-media/thumb?...") needs the API's own address in front
function absolute(url) {
  if (!url) return url;
  if (/^https?:\/\//i.test(url)) return url;
  const base = String(api.defaults.baseURL || "").replace(/\/+$/, "");
  return `${base}${url.startsWith("/") ? "" : "/"}${url}`;
}

const shapeOf = (w, h) => {
  if (!w || !h) return null;
  const r = w / h;
  if (r > 1.15) return "landscape";
  if (r < 0.87) return "portrait";
  return "square";
};

const SHAPE_LABEL = { landscape: "Landscape", portrait: "Portrait", square: "Square" };

const prettySize = (bytes) => {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

export default function R2MediaLibrary({ type = "IMAGE", onSelect, onClose }) {
  const [folder, setFolder] = useState(() => readPref(FOLDER_KEY, "assets/models_land"));
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [opened, setOpened] = useState(false);
  const [view, setView] = useState(() => readPref(VIEW_KEY, "tiles")); // tiles | filmstrip
  const [shapes, setShapes] = useState({}); // key -> landscape | portrait | square
  const [dims, setDims] = useState({}); // key -> "1080 × 1350" (from the full photo, filmstrip only)
  const [filter, setFilter] = useState("all"); // all | landscape | portrait
  const [search, setSearch] = useState("");
  const [current, setCurrent] = useState(0); // filmstrip: which one is shown large
  const stripRef = useRef(null);

  const isImage = type === "IMAGE";

  // ---------- load a folder ----------
  async function loadFolder(event) {
    event?.preventDefault?.();
    const name = folder.trim().replace(/^\/+|\/+$/g, "");
    if (!name) {
      setError("Type the name of a folder first, for example assets/models_land.");
      return;
    }
    try {
      setLoading(true);
      setError(null);
      // the route is still called /cloudfront-media for compatibility; the storage behind it is R2
      const response = await api.get("/cloudfront-media/folder", { params: { folder: name } });
      const objects = (response.data.objects || []).filter((item) => isSupportedMedia(item, type));
      objects.sort((a, b) => new Date(b.lastModified || 0) - new Date(a.lastModified || 0)); // newest first
      setItems(objects);
      setShapes({});
      setDims({});
      setCurrent(0);
      setFilter("all");
      setSearch("");
      setOpened(true);
      savePref(FOLDER_KEY, name);
    } catch (err) {
      console.error("R2 media library error:", err);
      setItems([]);
      const status = err?.response?.status;
      setError(
        status === 401 || status === 403
          ? "Your login has expired. Please sign in again."
          : !err?.response
            ? "We couldn't reach the media server. Check your connection and try again."
            : "That folder couldn't be opened. Check the name and try again."
      );
    } finally {
      setLoading(false);
    }
  }

  // ---------- pick ----------
  function handleSelect(item) {
    if (!item?.url) return;
    onSelect?.({
      type,
      provider: "R2",
      url: item.url,
      filename: item.filename,
      key: item.key,
      mimeType: item.mimeType || getMimeType(item.filename),
    });
  }

  const noteShape = (key, img) => {
    const s = shapeOf(img.naturalWidth, img.naturalHeight);
    if (s) setShapes((p) => (p[key] === s ? p : { ...p, [key]: s }));
  };

  // ---------- what is shown ----------
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (q && !it.filename.toLowerCase().includes(q)) return false;
      if (filter === "all") return true;
      const s = shapes[it.key];
      return filter === "portrait" ? s === "portrait" : s === "landscape" || s === "square";
    });
  }, [items, search, filter, shapes]);

  const counts = useMemo(() => {
    const c = { landscape: 0, portrait: 0 };
    for (const it of items) {
      const s = shapes[it.key];
      if (s === "portrait") c.portrait += 1;
      else if (s) c.landscape += 1;
    }
    return c;
  }, [items, shapes]);

  const safeCurrent = Math.min(current, Math.max(0, visible.length - 1));
  const shown = visible[safeCurrent];

  // filmstrip: keep the chosen one in view, arrow keys move
  useEffect(() => {
    if (view !== "filmstrip") return;
    stripRef.current?.querySelector(`[data-index="${safeCurrent}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [safeCurrent, view]);

  useEffect(() => {
    if (view !== "filmstrip" || !opened) return undefined;
    const onKey = (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName)) return;
      if (e.key === "ArrowRight") setCurrent((i) => Math.min(i + 1, visible.length - 1));
      else if (e.key === "ArrowLeft") setCurrent((i) => Math.max(i - 1, 0));
      else if (e.key === "Enter" && shown) handleSelect(shown);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, opened, visible.length, shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeView = (v) => {
    setView(v);
    savePref(VIEW_KEY, v);
  };

  // ---------- pieces ----------
  const previewSrc = (item) => absolute(item.thumbUrl) || item.url;

  // a plain function (not a component), so previews are never re-created while the page updates
  const thumb = (item) =>
    isImage ? (
      <img
        src={previewSrc(item)}
        alt={item.filename}
        loading="lazy"
        decoding="async"
        draggable={false}
        onLoad={(e) => noteShape(item.key, e.currentTarget)}
        onError={(e) => {
          // the preview couldn't be made: fall back to the full photo once
          if (e.currentTarget.dataset.fallback) return;
          e.currentTarget.dataset.fallback = "1";
          e.currentTarget.src = item.url;
        }}
      />
    ) : type === "VIDEO" ? (
      <video src={`${item.url}#t=0.5`} muted playsInline preload="metadata" />
    ) : (
      <span className="r2ml-audio" aria-hidden="true">♪</span>
    );

  // ---------- render ----------
  return (
    <section className="r2ml">
      <header className="r2ml-head">
        <div>
          <span className="r2ml-eyebrow">R2 storage</span>
          <h2>Media library</h2>
          <p>Open a folder, then click a {isImage ? "photo" : type === "VIDEO" ? "video" : "sound"} to use it.</p>
        </div>
        {onClose && (
          <button type="button" className="r2ml-ghost" onClick={onClose}>
            Close
          </button>
        )}
      </header>

      <form className="r2ml-folder" onSubmit={loadFolder}>
        <label htmlFor="r2-folder">Folder</label>
        <input
          id="r2-folder"
          type="text"
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
          placeholder="assets/models_land"
          spellCheck={false}
          autoComplete="off"
        />
        <button type="submit" className="r2ml-primary" disabled={loading}>
          {loading ? "Opening…" : "Open folder"}
        </button>
      </form>

      {error && (
        <p className="r2ml-error" role="alert">
          {error}
        </p>
      )}

      {loading && (
        <div className="r2ml-skeleton" aria-hidden="true">
          {Array.from({ length: 10 }).map((_, i) => (
            <i key={i} className={i % 3 === 0 ? "is-wide" : i % 4 === 1 ? "is-tall" : ""} />
          ))}
        </div>
      )}

      {opened && !loading && (
        <div className="r2ml-results">
          <div className="r2ml-bar">
            <div className="r2ml-count">
              <strong>{folder.trim()}</strong>
              <span>
                {visible.length === items.length ? `${items.length}` : `${visible.length} of ${items.length}`}{" "}
                {isImage ? "photos" : type === "VIDEO" ? "videos" : "sounds"}
              </span>
            </div>

            {items.length > 0 && (
              <div className="r2ml-tools">
                <input
                  type="search"
                  className="r2ml-search"
                  placeholder="Search by name"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCurrent(0);
                  }}
                />
                {isImage && (
                  <div className="r2ml-chips" role="group" aria-label="Shape">
                    {[
                      ["all", "All"],
                      ["landscape", `Landscape${counts.landscape ? ` ${counts.landscape}` : ""}`],
                      ["portrait", `Portrait${counts.portrait ? ` ${counts.portrait}` : ""}`],
                    ].map(([v, label]) => (
                      <button
                        key={v}
                        type="button"
                        className={filter === v ? "is-on" : ""}
                        aria-pressed={filter === v}
                        onClick={() => {
                          setFilter(v);
                          setCurrent(0);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                <div className="r2ml-chips" role="group" aria-label="View">
                  {[
                    ["tiles", "Tiles"],
                    ["filmstrip", "Filmstrip"],
                  ].map(([v, label]) => (
                    <button key={v} type="button" className={view === v ? "is-on" : ""} aria-pressed={view === v} onClick={() => changeView(v)}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {items.length === 0 ? (
            <p className="r2ml-empty">
              No {isImage ? "photos" : type === "VIDEO" ? "videos" : "sounds"} in this folder. Check the folder name, or try its parent folder.
            </p>
          ) : visible.length === 0 ? (
            <p className="r2ml-empty">Nothing matches. Clear the search or choose All.</p>
          ) : view === "filmstrip" ? (
            <div className="r2ml-film">
              <figure className="r2ml-stage">
                {isImage ? (
                  <img
                    key={shown.key}
                    src={shown.url}
                    alt={shown.filename}
                    decoding="async"
                    onLoad={(e) => {
                      const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                      setDims((p) => ({ ...p, [shown.key]: `${w} × ${h}` }));
                    }}
                    style={{ backgroundImage: `url("${previewSrc(shown)}")` }}
                  />
                ) : type === "VIDEO" ? (
                  <video key={shown.key} src={shown.url} controls playsInline preload="metadata" />
                ) : (
                  <audio key={shown.key} src={shown.url} controls preload="metadata" />
                )}
                <figcaption>
                  <div>
                    <strong title={shown.filename}>{shown.filename}</strong>
                    <span>
                      {[SHAPE_LABEL[shapes[shown.key]], dims[shown.key], prettySize(shown.size)].filter(Boolean).join(" · ")}
                    </span>
                  </div>
                  <div className="r2ml-stage-actions">
                    <button type="button" className="r2ml-ghost" onClick={() => setCurrent((i) => Math.max(i - 1, 0))} disabled={safeCurrent === 0} aria-label="Previous">
                      ‹
                    </button>
                    <span className="r2ml-pos">
                      {safeCurrent + 1} / {visible.length}
                    </span>
                    <button
                      type="button"
                      className="r2ml-ghost"
                      onClick={() => setCurrent((i) => Math.min(i + 1, visible.length - 1))}
                      disabled={safeCurrent >= visible.length - 1}
                      aria-label="Next"
                    >
                      ›
                    </button>
                    <button type="button" className="r2ml-primary" onClick={() => handleSelect(shown)}>
                      Use this {isImage ? "photo" : type === "VIDEO" ? "video" : "sound"}
                    </button>
                  </div>
                </figcaption>
              </figure>

              <div className="r2ml-strip" ref={stripRef}>
                {visible.map((item, index) => (
                  <button
                    key={item.key}
                    type="button"
                    data-index={index}
                    className={`r2ml-frame ${shapes[item.key] ? `is-${shapes[item.key]}` : ""} ${index === safeCurrent ? "is-current" : ""}`}
                    onClick={() => setCurrent(index)}
                    onDoubleClick={() => handleSelect(item)}
                    title={item.filename}
                  >
                    {thumb(item)}
                  </button>
                ))}
              </div>
              <p className="r2ml-hint">Click to look, double-click or press Enter to use it. ← → to move.</p>
            </div>
          ) : (
            <div className={`r2ml-tiles ${isImage ? "" : "is-plain"}`}>
              {visible.map((item) => {
                const s = shapes[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`r2ml-tile ${s ? `is-${s}` : "is-loading"}`}
                    onClick={() => handleSelect(item)}
                    title={`Use ${item.filename}`}
                  >
                    {thumb(item)}
                    <span className="r2ml-tile-info">
                      <strong>{item.filename}</strong>
                      {s && <em>{SHAPE_LABEL[s]}</em>}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// ==================================================
// MEDIA FILTER
// ==================================================

function isSupportedMedia(item, type) {
  const filename = String(item?.filename || "").toLowerCase();
  const extension = filename.includes(".") ? filename.split(".").pop() : "";
  if (type === "IMAGE") return ["jpg", "jpeg", "png", "webp", "gif", "avif"].includes(extension);
  if (type === "VIDEO") return ["mp4", "webm", "mov", "m4v"].includes(extension);
  if (type === "AUDIO") return ["mp3", "wav", "ogg", "m4a", "aac", "flac"].includes(extension);
  return false;
}

// ==================================================
// MIME TYPE
// ==================================================

function getMimeType(filename) {
  const extension = String(filename || "").toLowerCase().split(".").pop();
  const mimeTypes = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    avif: "image/avif",
    mp4: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
    m4v: "video/x-m4v",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    ogg: "audio/ogg",
    m4a: "audio/mp4",
    aac: "audio/aac",
    flac: "audio/flac",
  };
  return mimeTypes[extension] || null;
}

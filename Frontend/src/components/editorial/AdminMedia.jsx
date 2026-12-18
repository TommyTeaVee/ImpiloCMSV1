import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../../services/api";

// CMS → Media: the editorial media library.
// Upload (button or drag and drop, several files at once), search, filter, edit the details readers
// and Google see (alt text, caption, credit), copy a file's address, and delete files no article uses.

// Must match the backend allow-list (Backend/src/middleware/editorialUpload.js).
const ALLOWED = {
  "image/jpeg": "IMAGE", "image/png": "IMAGE", "image/webp": "IMAGE", "image/gif": "IMAGE", "image/avif": "IMAGE",
  "video/mp4": "VIDEO", "video/webm": "VIDEO",
  "audio/mpeg": "AUDIO", "audio/mp4": "AUDIO", "audio/ogg": "AUDIO", "audio/wav": "AUDIO",
};
const MAX_MB = { IMAGE: 25, VIDEO: 300, AUDIO: 50 };
const ACCEPT = Object.keys(ALLOWED).join(",");

const FILTERS = [
  ["ALL", "All"],
  ["IMAGE", "Images"],
  ["VIDEO", "Videos"],
  ["AUDIO", "Audio"],
  ["UNUSED", "Not used"],
  ["NO_ALT", "Missing alt text"],
];

const nameOf = (item) => item.filename || decodeURIComponent(String(item.url || "").split("/").pop() || "file");
const dateOf = (v) => (v ? new Date(v).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" }) : "");
const sizeOf = (bytes) => (bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

function checkFile(file) {
  const type = ALLOWED[file.type];
  if (!type) return "This file type isn't allowed. Use JPEG, PNG, WebP, GIF, AVIF, MP4, WebM, MP3, M4A, OGG or WAV.";
  if (file.size > MAX_MB[type] * 1048576) return `Too large: ${type.toLowerCase()} files can be up to ${MAX_MB[type]} MB.`;
  return null;
}

function Thumb({ item }) {
  const type = String(item.type || "").toUpperCase();
  if (type === "IMAGE") return <img src={item.url} alt={item.altText || ""} loading="lazy" />;
  if (type === "VIDEO") return <video src={`${item.url}#t=0.5`} preload="metadata" muted playsInline />;
  return <span className="impilo-ml-audio" aria-hidden="true">♪</span>;
}

export default function AdminMedia() {
  const [media, setMedia] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [query, setQuery] = useState("");
  const [uploads, setUploads] = useState([]); // { id, name, size, progress, status: queued|uploading|done|error, message }
  const [dragging, setDragging] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState({ altText: "", caption: "", credit: "" });
  const [saving, setSaving] = useState(false);
  const [panelMessage, setPanelMessage] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [usedIn, setUsedIn] = useState(null); // articles blocking a delete
  const inputRef = useRef(null);
  const dragDepth = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/media");
      setMedia(Array.isArray(data?.media) ? data.media : []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load the media library.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selected = media.find((m) => m.id === selectedId) || null;

  useEffect(() => {
    if (!selected) return;
    setDraft({ altText: selected.altText || "", caption: selected.caption || "", credit: selected.credit || "" });
    setPanelMessage("");
    setConfirmDelete(false);
    setUsedIn(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const counts = useMemo(() => {
    const c = { ALL: media.length, IMAGE: 0, VIDEO: 0, AUDIO: 0, UNUSED: 0, NO_ALT: 0 };
    for (const m of media) {
      const t = String(m.type || "").toUpperCase();
      if (c[t] !== undefined) c[t] += 1;
      if (!m.usedIn) c.UNUSED += 1;
      if (t === "IMAGE" && !m.altText) c.NO_ALT += 1;
    }
    return c;
  }, [media]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return media.filter((m) => {
      const t = String(m.type || "").toUpperCase();
      if (filter === "UNUSED" && m.usedIn) return false;
      if (filter === "NO_ALT" && !(t === "IMAGE" && !m.altText)) return false;
      if (["IMAGE", "VIDEO", "AUDIO"].includes(filter) && t !== filter) return false;
      if (!q) return true;
      return [nameOf(m), m.altText, m.caption, m.credit].some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [media, filter, query]);

  // ---------------- upload ----------------

  async function uploadFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const batch = files.map((file, i) => ({
      id: `${Date.now()}-${i}-${file.name}`,
      file,
      name: file.name,
      size: file.size,
      progress: 0,
      status: checkFile(file) ? "error" : "queued",
      message: checkFile(file) || "",
    }));
    setUploads((prev) => [...batch.map(({ file, ...rest }) => rest), ...prev].slice(0, 30));

    const update = (id, patch) => setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));
    const added = [];
    // one at a time: kind to slow connections and to the server
    for (const item of batch) {
      if (item.status === "error") continue;
      update(item.id, { status: "uploading" });
      try {
        const form = new FormData();
        form.append("file", item.file);
        const { data } = await api.post("/media/upload", form, {
          headers: { "Content-Type": "multipart/form-data" },
          onUploadProgress: (e) => e.total && update(item.id, { progress: Math.round((e.loaded / e.total) * 100) }),
        });
        update(item.id, { status: "done", progress: 100 });
        if (data?.media) added.push({ ...data.media, usedIn: 0 });
      } catch (err) {
        update(item.id, {
          status: "error",
          message:
            err.response?.status === 413
              ? "Too large for the server."
              : err.response?.data?.message || "Upload failed. Check your connection and try again.",
        });
      }
    }
    if (added.length) {
      setMedia((prev) => [...added.reverse(), ...prev]);
      setFilter("ALL");
      setQuery("");
      if (added.length === 1) setSelectedId(added[0].id); // straight to adding alt text
    }
  }

  function onDrop(event) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    uploadFiles(event.dataTransfer?.files);
  }

  // ---------------- details ----------------

  async function saveDetails() {
    if (!selected) return;
    setSaving(true);
    setPanelMessage("");
    try {
      const { data } = await api.put(`/media/${selected.id}`, {
        altText: draft.altText.trim(),
        caption: draft.caption.trim(),
        credit: draft.credit.trim(),
      });
      const saved = data?.media || { ...selected, ...draft };
      setMedia((prev) => prev.map((m) => (m.id === selected.id ? { ...m, ...saved, url: m.url, usedIn: m.usedIn } : m)));
      setPanelMessage("Saved.");
    } catch (err) {
      setPanelMessage(err.response?.data?.message || "Unable to save.");
    } finally {
      setSaving(false);
    }
  }

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(selected.url);
      setPanelMessage("Address copied.");
    } catch {
      setPanelMessage(selected.url);
    }
  }

  async function deleteSelected() {
    if (!selected) return;
    setSaving(true);
    try {
      await api.delete(`/media/${selected.id}`);
      setMedia((prev) => prev.filter((m) => m.id !== selected.id));
      setSelectedId(null);
    } catch (err) {
      if (err.response?.status === 409) {
        setUsedIn(err.response.data?.articles || []);
        setConfirmDelete(false);
      } else {
        setPanelMessage(err.response?.data?.message || "Unable to delete.");
      }
    } finally {
      setSaving(false);
    }
  }

  const dirty =
    selected &&
    (draft.altText !== (selected.altText || "") ||
      draft.caption !== (selected.caption || "") ||
      draft.credit !== (selected.credit || ""));

  const activeUploads = uploads.filter((u) => u.status === "uploading" || u.status === "queued").length;

  return (
    <section
      className={`impilo-ml ${dragging ? "is-dragging" : ""}`}
      onDragEnter={(e) => {
        if (!Array.from(e.dataTransfer?.types || []).includes("Files")) return;
        e.preventDefault();
        dragDepth.current += 1;
        setDragging(true);
      }}
      onDragOver={(e) => {
        if (dragging) e.preventDefault();
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (!dragDepth.current) setDragging(false);
      }}
      onDrop={onDrop}
    >
      {/* upload area */}
      <div className="impilo-ml-drop">
        <div>
          <strong>Add photos, videos or audio</strong>
          <span>Drag files anywhere on this page, or choose them. Images up to 25 MB, video 300 MB, audio 50 MB.</span>
        </div>
        <button type="button" className="impilo-ml-upload-btn" onClick={() => inputRef.current?.click()}>
          ⬆ Upload files
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            uploadFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {uploads.length > 0 && (
        <div className="impilo-ml-uploads" aria-live="polite">
          <div className="impilo-ml-uploads-head">
            <strong>{activeUploads ? `Uploading ${activeUploads} file${activeUploads > 1 ? "s" : ""}…` : "Uploads"}</strong>
            {!activeUploads && (
              <button type="button" onClick={() => setUploads([])}>
                Clear
              </button>
            )}
          </div>
          {uploads.map((u) => (
            <div key={u.id} className={`impilo-ml-upload is-${u.status}`}>
              <span className="name">{u.name}</span>
              <span className="size">{sizeOf(u.size)}</span>
              {u.status === "error" ? (
                <span className="msg">{u.message}</span>
              ) : u.status === "done" ? (
                <span className="msg">✓ Added</span>
              ) : (
                <span className="bar">
                  <i style={{ width: `${u.progress}%` }} />
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* toolbar */}
      <div className="impilo-ml-toolbar">
        <label className="impilo-cms-search">
          <span className="impilo-visually-hidden">Search media</span>
          <input type="search" placeholder="Search by name, alt text, caption or credit…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="impilo-cms-filters">
          {FILTERS.map(([id, label]) => (
            <button key={id} type="button" className={filter === id ? "is-active" : ""} onClick={() => setFilter(id)}>
              {label} <small>{counts[id]}</small>
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p className="impilo-lb-error">
          {error}{" "}
          <button type="button" className="impilo-ml-link" onClick={load}>
            Try again
          </button>
        </p>
      )}

      <div className={`impilo-ml-body ${selected ? "has-panel" : ""}`}>
        {loading ? (
          <p className="impilo-lb-empty">Loading the media library…</p>
        ) : visible.length === 0 ? (
          <div className="impilo-ml-empty">
            {media.length === 0 ? (
              <>
                <strong>No media yet.</strong>
                <span>Upload your first photo to get started.</span>
              </>
            ) : (
              <>
                <strong>Nothing matches.</strong>
                <button type="button" className="impilo-ml-link" onClick={() => { setFilter("ALL"); setQuery(""); }}>
                  Show everything
                </button>
              </>
            )}
          </div>
        ) : (
          <ul className="impilo-ml-grid">
            {visible.map((item) => {
              const t = String(item.type || "").toUpperCase();
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`impilo-ml-card ${selectedId === item.id ? "is-selected" : ""}`}
                    onClick={() => setSelectedId(item.id)}
                    aria-label={`${nameOf(item)}, ${t.toLowerCase()}`}
                  >
                    <span className="impilo-ml-thumb">
                      <Thumb item={item} />
                      <em className={`impilo-ml-type t-${t.toLowerCase()}`}>{t === "IMAGE" ? "IMG" : t}</em>
                    </span>
                    <span className="impilo-ml-meta">
                      <strong>{nameOf(item)}</strong>
                      <small>
                        {item.usedIn ? `In ${item.usedIn} block${item.usedIn > 1 ? "s" : ""}` : "Not used"}
                        {t === "IMAGE" && !item.altText ? <b> · no alt text</b> : null}
                      </small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {selected && (
          <aside className="impilo-ml-panel" aria-label="File details">
            <div className="impilo-ml-panel-head">
              <strong>Details</strong>
              <button type="button" aria-label="Close" onClick={() => setSelectedId(null)}>
                ×
              </button>
            </div>

            <div className="impilo-ml-preview">
              {String(selected.type).toUpperCase() === "IMAGE" && <img src={selected.url} alt={selected.altText || ""} />}
              {String(selected.type).toUpperCase() === "VIDEO" && <video src={selected.url} controls preload="metadata" />}
              {String(selected.type).toUpperCase() === "AUDIO" && <audio src={selected.url} controls preload="metadata" />}
            </div>

            <dl className="impilo-ml-facts">
              <dt>File</dt>
              <dd>{nameOf(selected)}</dd>
              <dt>Added</dt>
              <dd>{dateOf(selected.createdAt)}</dd>
              <dt>Used</dt>
              <dd>{selected.usedIn ? `In ${selected.usedIn} article block${selected.usedIn > 1 ? "s" : ""}` : "Not used in any article"}</dd>
            </dl>

            <label className="impilo-ml-field">
              <span>
                Alt text <small>describes the picture for blind readers and Google</small>
              </span>
              <textarea rows={2} maxLength={300} value={draft.altText} placeholder="e.g. Model Alex in a red gown on the runway" onChange={(e) => setDraft((d) => ({ ...d, altText: e.target.value }))} />
            </label>
            <label className="impilo-ml-field">
              <span>Caption</span>
              <textarea rows={2} maxLength={500} value={draft.caption} onChange={(e) => setDraft((d) => ({ ...d, caption: e.target.value }))} />
            </label>
            <label className="impilo-ml-field">
              <span>Credit</span>
              <input type="text" maxLength={200} value={draft.credit} placeholder="e.g. Photo: Thabo Mokoena" onChange={(e) => setDraft((d) => ({ ...d, credit: e.target.value }))} />
            </label>

            <div className="impilo-ml-actions">
              <button type="button" className="primary" disabled={!dirty || saving} onClick={saveDetails}>
                {saving ? "Saving…" : "Save details"}
              </button>
              <button type="button" onClick={copyAddress}>
                Copy address
              </button>
              <a href={selected.url} target="_blank" rel="noreferrer">
                Open ↗
              </a>
            </div>
            {panelMessage && <p className="impilo-ml-panel-msg">{panelMessage}</p>}

            <div className="impilo-ml-danger">
              {usedIn ? (
                <div className="impilo-ml-inuse">
                  <strong>This file is used in an article, so it can't be deleted.</strong>
                  <span>Replace it in these articles first:</span>
                  <ul>
                    {usedIn.map((a) => (
                      <li key={a.id}>
                        <a href={`/editorial/new?articleId=${a.id}`}>{a.title || a.slug || "Untitled article"}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : confirmDelete ? (
                <div className="impilo-ml-confirm">
                  <span>Delete this file from the library? This can't be undone.</span>
                  <button type="button" onClick={() => setConfirmDelete(false)} disabled={saving}>
                    Cancel
                  </button>
                  <button type="button" className="danger" onClick={deleteSelected} disabled={saving}>
                    {saving ? "Deleting…" : "Delete"}
                  </button>
                </div>
              ) : (
                <button type="button" className="impilo-ml-delete" onClick={() => setConfirmDelete(true)}>
                  Delete file
                </button>
              )}
            </div>
          </aside>
        )}
      </div>

      {dragging && (
        <div className="impilo-ml-dropzone" aria-hidden="true">
          <div>Drop to upload</div>
        </div>
      )}
    </section>
  );
}

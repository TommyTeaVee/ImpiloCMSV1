import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api from "../services/api";
import { applyDraft } from "../services/models";
import { ModelView } from "./ModelPage.jsx";

// /editorial/model-preview/:articleId — the model page as it will look, drafts included, with the unsaved
// changes from CMS → Models → Edit model (sent by the editor; also kept in this browser for a refresh).
const draftKey = (id) => `impilo-model-draft:${id}`;

export default function ModelPreview() {
  const { articleId } = useParams();
  const [model, setModel] = useState(null);
  const [draft, setDraft] = useState(() => {
    try { return JSON.parse(localStorage.getItem(draftKey(articleId)) || "null"); } catch { return null; }
  });
  const [error, setError] = useState("");

  useEffect(() => {
    api.get(`/models/admin/${articleId}/preview`)
      .then((r) => setModel(r.data.model))
      .catch((e) => setError(e.response?.status === 401 || e.response?.status === 403
        ? "Log in to the CMS to see the preview."
        : e.response?.data?.message || "Unable to load the preview."));
  }, [articleId]);

  useEffect(() => {
    const onMessage = (e) => {
      if (e.origin !== window.location.origin || e.data?.type !== "impilo-model-draft" || e.data.articleId !== articleId) return;
      setDraft(e.data.draft);
    };
    window.addEventListener("message", onMessage);
    document.title = "Preview: Impilo Models";
    return () => window.removeEventListener("message", onMessage);
  }, [articleId]);

  if (error) return <main className="imd imd-loading"><p>{error}</p></main>;
  if (!model) return <main className="imd imd-loading"><p>Loading the preview…</p></main>;
  return (
    <>
      <div className="imd-preview-flag">PREVIEW{model.status !== "PUBLISHED" ? " · NOT LIVE YET" : ""}{draft ? " · INCLUDES UNSAVED CHANGES" : ""}</div>
      <ModelView model={applyDraft(model, draft)} />
    </>
  );
}

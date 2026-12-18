import React, {
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import {
  useNavigate,
  useSearchParams
} from "react-router-dom";
import MediaControls from "../../components/magazine/MediaControls.jsx";
import api from "../../services/api";
import MediaPicker from "./MediaPicker.jsx";
import EditorialArticlePreview from "./EditorialArticlePreview.jsx";
import RichTextBlockEditor from "../../components/editorial/RichTextBlockEditor.jsx";
import LayoutBuilder from "../../components/editorial/LayoutBuilder.jsx";
import ImportArticleDialog from "./ImportArticleDialog.jsx";
import {
  EDITORIAL_TEMPLATES,
  EDITORIAL_THEMES,
  EDITORIAL_BLUEPRINTS,
  readEditorialSettings,
  stampEditorialSettings
} from "../../lib/editorialDesign";


/* Themes, layouts and their block blueprints: the ONE shared list in lib/editorialDesign.js,
   also used by the preview, the magazine pages and game pages, so they always agree. */

const BLOCK_TYPE_OPTIONS = [
  { value: "TEXT", label: "Paragraph" },
  { value: "HEADING", label: "Heading" },
  { value: "QUOTE", label: "Quote" },
  { value: "IMAGE", label: "Image" },
  { value: "VIDEO", label: "Video" },
  { value: "AUDIO", label: "Audio" },
  { value: "FOOTNOTE", label: "Footnote / Reference" }
];

function getBlockVariant(block) {
  return block?.content?.editorialLayout?.variant ||
    block?.content?.editorialLayout?.role ||
    "";
}

function isFootnoteBlock(block) {
  return (
    block?.type === "TEXT" &&
    (getBlockVariant(block) === "FOOTNOTE" ||
      getBlockVariant(block) === "footnote" ||
      block?.content?.footnote === true)
  );
}

function makeEditorialBlock(type, role, text = "", extra = {}) {
  return {
    clientId: crypto.randomUUID(),
    type,
    content: {
      text,
      editorialLayout: {
        role,
        ...extra
      }
    },
    mediaId: null
  };
}

function buildTemplateBlocks(templateId, articleTitle = "") {
  const blueprint =
    EDITORIAL_BLUEPRINTS[templateId] ||
    EDITORIAL_BLUEPRINTS.EDITORIAL_FEATURE;

  return blueprint.map(([type, role, seed]) =>
    makeEditorialBlock(
      type,
      role,
      role === "title" ? articleTitle : seed,
      { template: templateId }
    )
  );
}

function applyEditorialMetadata(blockList, templateId, themeId) {
  return blockList.map((item) => ({
    ...item,
    content: {
      ...(item.content || {}),
      editorialLayout: {
        ...(item.content?.editorialLayout || {}),
        template: templateId,
        theme: themeId
      }
    }
  }));
}

function applyTemplateToBlocks(blockList, templateId, themeId) {
  const blueprint =
    EDITORIAL_BLUEPRINTS[templateId] ||
    EDITORIAL_BLUEPRINTS.EDITORIAL_FEATURE;

  const usedRoles = new Set();
  const roleEntries = blueprint.map(([type, role]) => ({ type, role }));

  return blockList.map((item, index) => {
    if (isFootnoteBlock(item)) {
      return {
        ...item,
        type: "TEXT",
        content: {
          ...(item.content || {}),
          footnote: true,
          editorialLayout: {
            ...(item.content?.editorialLayout || {}),
            template: templateId,
            theme: themeId,
            role: "footnote",
            variant: "FOOTNOTE"
          }
        }
      };
    }

    const exactIndex = roleEntries.findIndex(
      (entry) =>
        !usedRoles.has(entry.role) &&
        entry.type === item.type
    );

    let role =
      exactIndex >= 0
        ? roleEntries[exactIndex].role
        : null;

    if (!role) {
      if (item.type === "HEADING") {
        role = index === 0 ? "title" : "section-heading";
      } else if (item.type === "QUOTE") {
        role = "pull-quote";
      } else if (
        item.type === "IMAGE" ||
        item.type === "VIDEO"
      ) {
        role = index === 0 ? "hero" : "inline-image";
      } else {
        role = "body-full";
      }
    }

    usedRoles.add(role);

    return {
      ...item,
      content: {
        ...(item.content || {}),
        editorialLayout: {
          ...(item.content?.editorialLayout || {}),
          template: templateId,
          theme: themeId,
          role
        }
      }
    };
  });
}

function detectEditorialMetadata(blockList = []) {
  const { templateId, themeId } = readEditorialSettings(blockList);
  return { templateId, themeId };
}

export default function EditorialWorkspace() {
  const navigate = useNavigate();

  const [
    searchParams
  ] = useSearchParams();

  const articleId =
    searchParams.get("articleId");

  const isEditing =
    Boolean(articleId);

  const [title, setTitle] =
    useState("");

  const [slug, setSlug] =
    useState("");

  const [excerpt, setExcerpt] =
    useState("");

  const [blocks, setBlocks] =
    useState([]);

  const [layoutTemplate, setLayoutTemplate] =
    useState("EDITORIAL_FEATURE");

  const [themeId, setThemeId] =
    useState("NEUTRAL");

  const [showFeeder, setShowFeeder] =
    useState(false);
  const [previewOpen, setPreviewOpen] =
    useState(false);
  const [layoutBuilderOpen, setLayoutBuilderOpen] =
    useState(false);
  const [columnLayout, setColumnLayout] =
    useState("two");
  const [loadingArticle, setLoadingArticle] =
    useState(isEditing);

  const [saving, setSaving] =
    useState(false);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  const [originalSnapshot, setOriginalSnapshot] =
    useState(null);

  const [
    draggedIndex,
    setDraggedIndex
  ] = useState(null);

  const [
    dragOverIndex,
    setDragOverIndex
  ] = useState(null);
  // ==================================================
// MEDIA PICKER
// ==================================================

const [
  mediaPickerIndex,
  setMediaPickerIndex
] = useState(null);

  function cloneValue(value) {
    return JSON.parse(JSON.stringify(value));
  }

  // Only what is actually saved goes into the comparison (same shape as the save payload):
  // database ids, timestamps, the attached `media` object, clientId and key order are ignored,
  // and text is compared trimmed because saving trims it. Otherwise an untouched article could
  // still count as "unsaved".
  function stableValue(value) {
    if (Array.isArray(value)) return value.map(stableValue);
    if (value && typeof value === "object") {
      return Object.keys(value)
        .sort()
        .reduce((out, key) => {
          if (value[key] !== undefined) out[key] = stableValue(value[key]);
          return out;
        }, {});
    }
    return value;
  }

  function makeSnapshot(values = {}) {
    return stableValue({
      title: String(values.title ?? "").trim(),
      slug: String(values.slug ?? "").trim(),
      excerpt: String(values.excerpt ?? "").trim(),
      blocks: (values.blocks ?? []).map((block) => ({
        type: block.type,
        content: block.content || {},
        mediaId: block.mediaId || null
      })),
      layoutTemplate: values.layoutTemplate ?? "EDITORIAL_FEATURE",
      themeId: values.themeId ?? "NEUTRAL"
    });
  }

  // The last saved/loaded state: `originalSnapshot` to compare, `savedValuesRef` (full blocks with
  // ids and attached media) to restore on "Discard changes".
  const savedValuesRef = useRef(null);

  function markSaved(values) {
    savedValuesRef.current = cloneValue(values);
    setOriginalSnapshot(makeSnapshot(values));
  }

  function getCurrentSnapshot() {
    return makeSnapshot({
      title,
      slug,
      excerpt,
      blocks,
      layoutTemplate,
      themeId
    });
  }

  const hasUnsavedChanges = useMemo(() => {
    if (!originalSnapshot) return false;
    return JSON.stringify(getCurrentSnapshot()) !== JSON.stringify(originalSnapshot);
  }, [title, slug, excerpt, blocks, layoutTemplate, themeId, originalSnapshot]);

  useEffect(() => {
    const handleBeforeUnload = (event) => {
      if (!hasUnsavedChanges) return;
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // ==================================================
  // LOAD EXISTING ARTICLE
  // ==================================================

  useEffect(() => {
    if (!articleId) {
      markSaved({
          title: "",
          slug: "",
          excerpt: "",
          blocks: [],
          layoutTemplate: "EDITORIAL_FEATURE",
          themeId: "NEUTRAL"
        });
      setLoadingArticle(false);
      return;
    }

    async function loadArticle() {
      try {
        setLoadingArticle(true);
        setError("");

        const response =
          await api.get(
            `/articles/manage/${articleId}`
          );

        /*
         * Backend may return:
         *
         * {
         *   article: {...}
         * }
         *
         * or the article directly.
         */

        const article =
          response.data?.article ||
          response.data;

        if (!article) {
          throw new Error(
            "Article was not returned by the server."
          );
        }

        setTitle(
          article.title || ""
        );

        setSlug(
          article.slug || ""
        );

        setExcerpt(
          article.excerpt || ""
        );

        const databaseBlocks =
          Array.isArray(
            article.blocks
          )
            ? [...article.blocks]
                .sort(
                  (a, b) =>
                    (a.position ?? 0) -
                    (b.position ?? 0)
                )
            : [];

        /*
         * Keep the database ID separate
         * from the temporary frontend ID.
         */

        const hydratedBlocks = databaseBlocks.map(
          (block) => ({
            ...block,

            clientId:
              block.id ||
              crypto.randomUUID(),

            content:
              block.content || {},

            mediaId:
              block.mediaId ||
              null
          })
        );

        const detected =
          detectEditorialMetadata(hydratedBlocks);

        setLayoutTemplate(
          detected.templateId
        );

        setThemeId(
          detected.themeId
        );

        setBlocks(
          hydratedBlocks
        );

        markSaved({
            title: article.title || "",
            slug: article.slug || "",
            excerpt: article.excerpt || "",
            blocks: hydratedBlocks,
            layoutTemplate: detected.templateId,
            themeId: detected.themeId
          });

      } catch (err) {
        console.error(
          "Load article error:",
          err
        );

        setError(
          err.response?.data?.message ||
          err.message ||
          "Unable to load article."
        );
      } finally {
        setLoadingArticle(false);
      }
    }

    loadArticle();
  }, [articleId]);

  // ==================================================
  // CREATE SLUG
  // ==================================================

  function createSlug(value) {
    return value
      .toLowerCase()
      .trim()
      .replace(
        /[^a-z0-9\s-]/g,
        ""
      )
      .replace(
        /\s+/g,
        "-"
      )
      .replace(
        /-+/g,
        "-"
      );
  }

  // ==================================================
  // TITLE
  // ==================================================

  function handleTitleChange(event) {
    const value =
      event.target.value;

    setTitle(value);

    if (!isEditing && !slug) {
      setSlug(
        createSlug(value)
      );
    }
  }

  // ==================================================
  // ADD BLOCK
  // ==================================================

  function addBlock(type) {
    let block = null;

    switch (type) {
      case "TEXT":
        block = {
          clientId:
            crypto.randomUUID(),
          type: "TEXT",
          content: {
            text: ""
          },
          mediaId: null
        };
        break;

      case "HEADING":
        block = {
          clientId:
            crypto.randomUUID(),
          type: "HEADING",
          content: {
            text: ""
          },
          mediaId: null
        };
        break;

      case "QUOTE":
        block = {
          clientId:
            crypto.randomUUID(),
          type: "QUOTE",
          content: {
            text: ""
          },
          mediaId: null
        };
        break;

      case "FOOTNOTE":
        block = {
          clientId: crypto.randomUUID(),
          type: "TEXT",
          content: {
            text: "",
            source: "",
            url: "",
            footnote: true,
            editorialLayout: {
              role: "footnote",
              variant: "FOOTNOTE"
            }
          },
          mediaId: null
        };
        break;

      case "IMAGE":
        block = {
          clientId:
            crypto.randomUUID(),
          type: "IMAGE",
          content: {
            layout: "full"
          },
          mediaId: null
        };
        break;

      case "VIDEO":
        block = {
          clientId:
            crypto.randomUUID(),
          type: "VIDEO",
          content: {
            layout: "full"
          },
          mediaId: null
        };
        break;

      case "AUDIO":
        block = {
          clientId:
            crypto.randomUUID(),
          type: "AUDIO",
          content: {
            layout: "full"
          },
          mediaId: null
        };
        break;

      default:
        return;
    }

    setBlocks(
      (current) => [
        ...current,
        block
      ]
    );

    setMessage("");
    setError("");
  }

  // ==================================================
  // CHANGE BLOCK TYPE
  // ==================================================

  function changeBlockType(index, nextType) {
    setBlocks((current) => {
      const next = [...current];
      const block = next[index];
      if (!block) return current;

      const currentIsFootnote = isFootnoteBlock(block);
      const existingText = block.content?.text || "";
      const existingSource = block.content?.source || "";
      const existingUrl = block.content?.url || "";
      const currentLayout = block.content?.editorialLayout || {};

      if (nextType === "FOOTNOTE") {
        next[index] = {
          ...block,
          type: "TEXT",
          mediaId: null,
          media: null,
          content: {
            text: existingText,
            source: existingSource,
            url: existingUrl,
            footnote: true,
            editorialLayout: {
              ...currentLayout,
              role: "footnote",
              variant: "FOOTNOTE"
            }
          }
        };
        return next;
      }

      const textType = ["TEXT", "HEADING", "QUOTE"].includes(nextType);
      const mediaType = ["IMAGE", "VIDEO", "AUDIO"].includes(nextType);

      const nextRole =
        nextType === "HEADING"
          ? "section-heading"
          : nextType === "QUOTE"
            ? "pull-quote"
            : nextType === "TEXT"
              ? "body-full"
              : currentLayout.role || "inline-image";

      next[index] = {
        ...block,
        type: nextType,
        mediaId: mediaType && block.type === nextType ? block.mediaId || null : null,
        media: mediaType && block.type === nextType ? block.media || null : null,
        content: textType
          ? {
              text: existingText,
              editorialLayout: {
                ...currentLayout,
                role: nextRole,
                variant: nextType === "TEXT" ? "PARAGRAPH" : nextType
              }
            }
          : {
              layout: "full",
              editorialLayout: {
                ...currentLayout,
                role: nextRole,
                variant: nextType
              }
            }
      };

      if (currentIsFootnote && textType) {
        delete next[index].content.footnote;
      }

      return next;
    });

    setMediaPickerIndex(null);
    setMessage("");
    setError("");
  }

  // ==================================================
  // UPDATE TEXT
  // ==================================================

  function updateText(index, value, richText = null) {
    setBlocks((current) => {
      const next = [...current];
      const previous = next[index];
      if (!previous) return current;
      next[index] = {
        ...previous,
        content: {
          ...(previous.content || {}),
          text: value,
          ...(richText ? { richText } : {})
        }
      };
      return next;
    });
  }

  // ==================================================
  // PER-BLOCK TEXT LAYOUT
  // Stores presentation metadata inside the existing JSON content field.
  // ==================================================

  function updateBlockColumns(index, value) {
    const columns = Math.max(1, Math.min(3, Number(value) || 1));
    setBlocks((current) => current.map((block, blockIndex) => {
      if (blockIndex !== index) return block;
      const content = block.content || {};
      const editorialLayout = { ...(content.editorialLayout || {}) };
      if (columns === 1) delete editorialLayout.columns;
      else editorialLayout.columns = columns;
      return {
        ...block,
        content: {
          ...content,
          editorialLayout
        }
      };
    }));
  }

  // ==================================================
  // UPDATE MEDIA ID
  // ==================================================

  function updateMediaId(
    index,
    value
  ) {
    setBlocks(
      (current) => {
        const next =
          [...current];

        next[index] = {
          ...next[index],

          mediaId:
            value.trim() ||
            null
        };

        return next;
      }
    );
  }
  // ==================================================
// REMOVE MEDIA FROM BLOCK
// ==================================================

function removeMedia(index) {

  setBlocks((current) => {

    const next = [...current];

    next[index] = {
      ...next[index],

      mediaId: null,

      media: null
    };

    return next;

  });

  setMessage("");
  setError("");
}
  // ==================================================
// SELECT MEDIA FROM MEDIA PICKER
// ==================================================

async function handleMediaSelected(
  index,
  media
) {
  try {
    setError("");
    setMessage("");

    if (!media) {
      return;
    }

    // ------------------------------------------------
    // Existing database media
    // ------------------------------------------------

    if (media.id) {
      setBlocks((current) => {
        const next = [...current];

        next[index] = {
          ...next[index],

          mediaId: media.id,

          media: media
        };

        return next;
      });

      setMediaPickerIndex(null);

      return;
    }

    // ------------------------------------------------
    // R2 storage media
    //
    // The R2 browser gives us a URL/key,
    // but not yet a mediaAsset ID.
    //
    // Register it in mediaAsset first.
    // ------------------------------------------------

    const response =
  await api.post(
    "/media",
    {
      type:
        media.type ||
        "IMAGE",

      provider:
        media.provider === "YOUTUBE"
          ? "YOUTUBE"
          : "R2",

      url:
        media.url,

      externalId:
        media.externalId ||
        null,

      filename:
        media.filename ||
        null,

      mimeType:
        media.mimeType ||
        null,

      altText:
        media.altText ||
        null,

      caption:
        media.caption ||
        null,

      credit:
        media.credit ||
        null,

      width:
        media.width ??
        null,

      height:
        media.height ??
        null,

      duration:
        media.duration ??
        null
    }
  );

    const createdMedia =
      response.data?.media;

    if (!createdMedia?.id) {
      throw new Error(
        "Media asset was not created."
      );
    }

    // ------------------------------------------------
    // Attach mediaAsset to block
    // ------------------------------------------------

    setBlocks((current) => {
      const next = [...current];

      next[index] = {
        ...next[index],

        mediaId:
          createdMedia.id,

        media:
          createdMedia
      };

      return next;
    });

    setMediaPickerIndex(null);

    setMessage(
      "Media added to article."
    );

  } catch (err) {
    console.error(
      "Select media error:",
      err
    );

    setError(
      err.response?.data?.message ||
      err.message ||
      "Unable to add media."
    );
  }
}

  // ==================================================
  // DELETE BLOCK
  // ==================================================

  function deleteBlock(index) {
    setBlocks(
      (current) =>
        current.filter(
          (_, blockIndex) =>
            blockIndex !== index
        )
    );
  }

  // ==================================================
  // MOVE BLOCK
  // ==================================================

  function moveBlock(
    index,
    direction
  ) {
    setBlocks(
      (current) => {
        const next =
          [...current];

        const newIndex =
          index + direction;

        if (
          newIndex < 0 ||
          newIndex >=
            next.length
        ) {
          return current;
        }

        [
          next[index],
          next[newIndex]
        ] = [
          next[newIndex],
          next[index]
        ];

        return next;
      }
    );
  }

  // ==================================================
  // DRAG START
  // ==================================================

  function handleDragStart(
    index,
    event
  ) {
    setDraggedIndex(index);

    event.dataTransfer.effectAllowed =
      "move";

    event.dataTransfer.setData(
      "text/plain",
      String(index)
    );
  }

  // ==================================================
  // DRAG OVER
  // ==================================================

  function handleDragOver(
    index,
    event
  ) {
    event.preventDefault();

    event.dataTransfer.dropEffect =
      "move";

    setDragOverIndex(index);
  }

  // ==================================================
  // DROP
  // ==================================================

  function handleDrop(
    index,
    event
  ) {
    event.preventDefault();

    if (
      draggedIndex === null ||
      draggedIndex === index
    ) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }

    setBlocks(
      (current) => {
        const next =
          [...current];

        const [
          movedBlock
        ] =
          next.splice(
            draggedIndex,
            1
          );

        next.splice(
          index,
          0,
          movedBlock
        );

        return next;
      }
    );

    setDraggedIndex(null);
    setDragOverIndex(null);
  }

  // ==================================================
  // DRAG END
  // ==================================================

  function handleDragEnd() {
    setDraggedIndex(null);
    setDragOverIndex(null);
  }

  // ==================================================
  // WORD COUNT
  // ==================================================

  const wordCount =
    useMemo(() => {
      return blocks.reduce(
        (
          total,
          block
        ) => {
          if (
            (block.type !== "TEXT" &&
              block.type !== "HEADING" &&
              block.type !== "QUOTE") ||
            isFootnoteBlock(block)
          ) {
            return total;
          }

          const text =
            block.content
              ?.text || "";

          const words =
            String(text)
              .replace(
                /<[^>]*>/g,
                " "
              )
              .trim()
              .split(/\s+/)
              .filter(Boolean);

          return (
            total +
            words.length
          );
        },
        0
      );
    }, [blocks]);

  // ==================================================
  // SAVE NEW ARTICLE
  // ==================================================

  async function createDraft() {
    const payload = {
      title:
        title.trim(),

      slug:
        slug.trim(),

      excerpt:
        excerpt.trim(),

      blocks:
        blocks.map(
          (
            block,
            index
          ) => ({
            type:
              block.type,

            position:
              index,

            content:
              block.content ||
              {},

            mediaId:
              block.mediaId ||
              null
          })
        )
    };

    return api.post(
      "/articles",
      payload
    );
  }

  // ==================================================
  // SAVE
  // ==================================================

 // ==================================================
// SAVE ARTICLE
// ==================================================
// ==================================================
// NAVIGATION / DISCARD CHANGES
// ==================================================

function resetToOriginal() {
  if (!originalSnapshot || !savedValuesRef.current) return;

  const snapshot = cloneValue(savedValuesRef.current);
  setTitle(snapshot.title);
  setSlug(snapshot.slug);
  setExcerpt(snapshot.excerpt);
  setBlocks(snapshot.blocks);
  setLayoutTemplate(snapshot.layoutTemplate);
  setThemeId(snapshot.themeId);
  setMediaPickerIndex(null);
  setPreviewOpen(false);
  setShowFeeder(false);
  setMessage("Changes discarded.");
  setError("");
}

function handleDiscardChanges() {
  if (!hasUnsavedChanges) return;

  const confirmed = window.confirm(
    "Discard all unsaved changes to this article? This cannot be undone."
  );

  if (confirmed) {
    resetToOriginal();
  }
}

function handleBack() {
  if (hasUnsavedChanges) {
    const confirmed = window.confirm(
      "You have unsaved changes. Leave without saving?"
    );
    if (!confirmed) return;
  }

  navigate(-1);
}

// ==================================================
// INSERT LAYOUT TEMPLATE
// ==================================================

function applyTemplateSelection(templateId) {
  setLayoutTemplate(templateId);

  if (blocks.length === 0) {
    setBlocks(
      buildTemplateBlocks(
        templateId,
        title
      ).map((block) => ({
        ...block,
        content: {
          ...(block.content || {}),
          editorialLayout: {
            ...(block.content?.editorialLayout || {}),
            template: templateId,
            theme: themeId
          }
        }
      }))
    );
  } else {
    setBlocks((current) =>
      applyTemplateToBlocks(
        current,
        templateId,
        themeId
      )
    );
  }

  setMessage(
    `${EDITORIAL_TEMPLATES[templateId]?.name || "Editorial template"} selected.`
  );
  setError("");
}

function handleThemeChange(nextThemeId) {
  setThemeId(nextThemeId);

  setBlocks((current) =>
    applyEditorialMetadata(
      current,
      layoutTemplate,
      nextThemeId
    )
  );

  setMessage(
    `${EDITORIAL_THEMES[nextThemeId]?.name || "Editorial theme"} selected.`
  );
  setError("");
}

async function saveDraft() {
  setMessage("");
  setError("");

  if (!title.trim()) {
    setError(
      "Article title is required."
    );
    return;
  }

  if (!slug.trim()) {
    setError(
      "Article slug is required."
    );
    return;
  }

  if (blocks.length === 0) {
    setError(
      "Add at least one content block."
    );
    return;
  }

  try {
    setSaving(true);

    // ==================================================
    // PREPARE BLOCKS
    // ==================================================

    // Every block carries the article's layout + theme, so the editor, the preview and the
    // magazine all read the same design (a block added after a theme change used to have none).
    const preparedBlocks =
      stampEditorialSettings(blocks, layoutTemplate, themeId).map(
        (block, index) => ({
          type: block.type,

          position: index,

          content:
            block.content || {},

          mediaId:
            block.mediaId || null
        })
      );

    // ==================================================
    // UPDATE EXISTING ARTICLE
    // ==================================================

    if (isEditing) {
      const response =
        await api.put(
          `/articles/manage/${articleId}`,
          {
            title:
              title.trim(),

            slug:
              slug.trim(),

            excerpt:
              excerpt.trim(),

            blocks:
              preparedBlocks
          }
        );

      const updatedArticle =
        response.data?.article;

      // Update the local block IDs returned
      // by the database.

      if (
        updatedArticle &&
        Array.isArray(
          updatedArticle.blocks
        )
      ) {
        const nextBlocks = [...updatedArticle.blocks]
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
          .map(
          (block) => ({
            ...block,
            clientId: block.id,
            content: block.content || {},
            mediaId: block.mediaId || null
          })
        );

        setBlocks(nextBlocks);

        markSaved({
            title: title.trim(),
            slug: slug.trim(),
            excerpt: excerpt.trim(),
            blocks: nextBlocks,
            layoutTemplate,
            themeId
          });
      } else {
        markSaved({
          title: title.trim(),
          slug: slug.trim(),
          excerpt: excerpt.trim(),
          blocks,
          layoutTemplate,
          themeId
        });
      }

      setMessage(
        response.data?.message ||
        "Article updated successfully."
      );

      return;
    }

    // ==================================================
    // CREATE NEW ARTICLE
    // ==================================================

    const response =
      await api.post(
        "/articles",
        {
          title:
            title.trim(),

          slug:
            slug.trim(),

          excerpt:
            excerpt.trim(),

          blocks:
            preparedBlocks
        }
      );

    const createdArticle =
      response.data?.article;

    setMessage(
      response.data?.message ||
      "Draft saved successfully."
    );

    // Move the newly created article
    // into edit mode.

    if (
      createdArticle?.id
    ) {
      navigate(
        `/editorial/new?articleId=${createdArticle.id}`,
        {
          replace: true
        }
      );
    }

  } catch (err) {
    console.error(
      "Save article error:",
      err
    );

    setError(
      err.response?.data?.message ||
      "Unable to save article."
    );
  } finally {
    setSaving(false);
  }
}

  // ==================================================
  // BLOCK LABEL
  // ==================================================

  function getBlockLabel(
    type,
    block = null
  ) {
    if (isFootnoteBlock(block)) {
      return "FOOTNOTE";
    }

    switch (type) {
      case "TEXT":
        return "PARAGRAPH";

      case "HEADING":
        return "HEADING";

      case "QUOTE":
        return "QUOTE";

      case "IMAGE":
        return "IMAGE";

      case "VIDEO":
        return "VIDEO";

      case "AUDIO":
        return "AUDIO";

      default:
        return type;
    }
  }

  // ==================================================
  // LOADING
  // ==================================================

  if (loadingArticle) {
    return (
      <main className="impilo-editorial-workspace">

        <section className="impilo-empty-editorial">

          <h2>
            Loading article...
          </h2>

          <p>
            Retrieving the draft
            from the editorial system.
          </p>

        </section>

      </main>
    );
  }

  // ==================================================
  // RENDER
  // ==================================================

  return (
    <main className="impilo-editorial-workspace">

      {/* HEADER */}

      <header className="impilo-editorial-header">

        <div>

          <span className="impilo-editorial-kicker">
            IMPILO EDITORIAL CMS
          </span>

          <h1>
            {isEditing
              ? "Edit Article"
              : "New Article"}
          </h1>

          <p>
            Build and arrange the
            visual story before
            sending it for editorial
            review.
          </p>

        </div>

        <div className="impilo-editorial-actions">

          <button
            type="button"
            onClick={handleBack}
            className="impilo-editorial-secondary-action"
          >
            ← Back
          </button>

          <button
            type="button"
            onClick={handleDiscardChanges}
            disabled={!hasUnsavedChanges || saving}
            className="impilo-editorial-discard-action"
          >
            Discard Changes
          </button>

          <div className="impilo-word-count">
            {wordCount} / 700 words
          </div>

          {hasUnsavedChanges && (
            <span className="impilo-unsaved-indicator">UNSAVED</span>
          )}

          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="impilo-preview-article-header-button"
          >
            Preview Article
          </button>

          <button
            type="button"
            onClick={
              saveDraft
            }
            disabled={saving}
            className="impilo-save-draft"
          >
            {saving
              ? "Saving..."
              : isEditing
                ? "Save Changes"
                : "Save Draft"}
          </button>

        </div>

      </header>

      {/* STATUS */}

      {message && (
        <div className="impilo-editorial-success">
          {message}
        </div>
      )}

      {error && (
        <div className="impilo-editorial-error">
          {error}
        </div>
      )}

      {/* ARTICLE DETAILS */}

      <section className="impilo-article-details">

        <div className="impilo-form-field">

          <label>
            Article Title
          </label>

          <input
            type="text"
            value={title}
            onChange={
              handleTitleChange
            }
            placeholder="Enter article title"
          />

        </div>

        <div className="impilo-form-field">

          <label>
            Slug
          </label>

          <input
            type="text"
            value={slug}
            onChange={(event) =>
              setSlug(
                event.target.value
              )
            }
            placeholder="article-slug"
          />

        </div>

        <div className="impilo-form-field impilo-form-full">

          <label>
            Excerpt
          </label>

          <textarea
            value={excerpt}
            onChange={(event) =>
              setExcerpt(
                event.target.value
              )
            }
            placeholder="Short description of the article"
            rows={3}
          />

        </div>

      </section>

      {showFeeder && (
        <ImportArticleDialog
          hasContent={blocks.some((b) => (b.content?.text || "").trim() || b.mediaId)}
          hasTitle={Boolean(title.trim())}
          onCancel={() => setShowFeeder(false)}
          onApply={({ blocks: imported, title: importedTitle, deck, mode, notes }) => {
            if (importedTitle) {
              setTitle(importedTitle);
              if (!isEditing) setSlug(createSlug(importedTitle));
            }
            if (deck && !excerpt.trim()) setExcerpt(deck);
            // roles come from the document (heading, quote, picture...); layout + theme from this article
            const styled = applyEditorialMetadata(imported, layoutTemplate, themeId);
            setBlocks((current) => {
              // an untouched starter layout (empty blocks) is replaced, real content is kept
              const realContent = current.filter((b) => (b.content?.text || "").trim() || b.mediaId);
              return mode === "replace" || !realContent.length ? styled : [...current, ...styled];
            });
            setShowFeeder(false);
            setMessage(
              ["Article imported. Check it, then save.", ...(notes || [])].join(" ")
            );
            setError("");
          }}
        />
      )}

      {/* BUILDER */}

      <section className="impilo-builder">

        {/* TOOLS */}

        <aside className="impilo-builder-tools">

          <h2>
            Add Content
          </h2>

          <button
            type="button"
            onClick={() => setShowFeeder(true)}
            style={{
              width: "100%",
              marginBottom: "12px",
              padding: "14px",
              textAlign: "left",
              borderRadius: "10px",
              border: "1px solid rgba(212,175,55,.45)",
              background: "rgba(212,175,55,.08)",
              color: "#fff",
              cursor: "pointer"
            }}
          >
            <strong style={{ display: "block", color: "#d4af37" }}>
              ✦ Import article
            </strong>
            <small style={{ opacity: 0.7 }}>
              From a Word file (.docx) or paste from Word / Google Docs, with formatting.
            </small>
          </button>

          <button
            type="button"
            onClick={() =>
              addBlock("TEXT")
            }
          >
            ＋ Paragraph
          </button>

          <button
            type="button"
            onClick={() =>
              addBlock("HEADING")
            }
          >
            ＋ Heading
          </button>

          <button
            type="button"
            onClick={() =>
              addBlock("QUOTE")
            }
          >
            ＋ Quote
          </button>

          <button
            type="button"
            onClick={() =>
              addBlock("IMAGE")
            }
          >
            ＋ Image
          </button>

          <button
            type="button"
            onClick={() =>
              addBlock("VIDEO")
            }
          >
            ＋ Video
          </button>

          <button
            type="button"
            onClick={() =>
              addBlock("AUDIO")
            }
          >
            ＋ Audio
          </button>

          <button
            type="button"
            onClick={() =>
              addBlock("FOOTNOTE")
            }
            className="impilo-footnote-tool-button"
          >
            ＋ Footnote / Reference
          </button>

          <p className="impilo-footnote-tool-note">
            Footnotes are stored as editorial reference text, so no database enum or migration is required.
          </p>

          <div className="impilo-tool-divider" />

          <div className="impilo-design-panel">
            <div className="impilo-design-panel-heading">
              <span>EDITORIAL DESIGN</span>
              <h2>Magazine Layout</h2>
            </div>

            <p className="impilo-design-panel-copy">
              Choose a structured IMPILO composition. The content blocks remain editable,
              while the template controls the magazine rhythm, columns and visual hierarchy.
            </p>

            <div className="impilo-template-list impilo-template-grid">
              {Object.values(EDITORIAL_TEMPLATES).map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className={
                    layoutTemplate === template.id
                      ? "is-selected"
                      : ""
                  }
                  onClick={() =>
                    applyTemplateSelection(template.id)
                  }
                >
                  <span className="impilo-template-number">
                    {String(
                      Object.keys(EDITORIAL_TEMPLATES).indexOf(template.id) + 1
                    ).padStart(2, "0")}
                  </span>
                  <strong>{template.name}</strong>
                  <small>{template.description}</small>
                </button>
              ))}
            </div>

            <div className="impilo-theme-panel">
              <div className="impilo-theme-panel-heading">
                <span>PAGE THEME</span>
                <strong>{EDITORIAL_THEMES[themeId]?.name || "Neutral"}</strong>
              </div>

              <div className="impilo-theme-grid">
                {Object.values(EDITORIAL_THEMES).map((theme) => (
                  <button
                    key={theme.id}
                    type="button"
                    title={theme.description}
                    aria-label={`Use ${theme.name} theme`}
                    className={
                      themeId === theme.id
                        ? "is-selected"
                        : ""
                    }
                    onClick={() => handleThemeChange(theme.id)}
                  >
                    <span
                      className="impilo-theme-swatch"
                      style={{
                        background: `linear-gradient(135deg, ${theme.surface}, ${theme.accentStrong})`
                      }}
                    />
                    <span>{theme.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

        </aside>

        {/* CANVAS */}

        <section className="impilo-editorial-canvas">

          <div className="impilo-canvas-top">

            <div>

              <span>
                ARTICLE CANVAS
              </span>

              <h2>
                {title ||
                  "Untitled Article"}
              </h2>

            </div>

            <span>
              {blocks.length} blocks
            </span>

          </div>

          <div className="impilo-layout-launcher-row">
            <div>
              <span className="impilo-editorial-preview-launcher-kicker">VISUAL PAGE DESIGN</span>
              <strong>Arrange your story in magazine columns</strong>
              <small>Preview one, two, or three columns and feature spreads before applying a layout.</small>
            </div>
            <button type="button" className="impilo-layout-open-button" onClick={() => setLayoutBuilderOpen(true)}>Open Layout Builder</button>
          </div>

          <div className="impilo-editorial-preview-launcher">

            <div>
              <span className="impilo-editorial-preview-launcher-kicker">LIVE ARTICLE PREVIEW</span>
              <strong>Review the article as an IMPILO editorial story</strong>
              <small>Opens the selected layout in a focused preview without taking space from the block editor.</small>
            </div>

            <button
              type="button"
              className="impilo-editorial-preview-button"
              onClick={() => setPreviewOpen(true)}
            >
              Preview Article
            </button>

          </div>

          {blocks.length === 0 ? (

            <div className="impilo-empty-editorial">

              <div className="impilo-empty-icon">
                ✦
              </div>

              <h2>
                Start your story
              </h2>

              <p>
                Choose a magazine layout or add content from
                the panel on the left.
              </p>

            </div>

          ) : (

            <div className="impilo-block-stack">

              {blocks.map(
                (
                  block,
                  index
                ) => {

                  const dragging =
                    draggedIndex ===
                    index;

                  const dropTarget =
                    dragOverIndex ===
                    index;

                  return (
                    <article
                      key={
                        block.clientId ||
                        block.id
                      }
                      draggable={true}
                      onDragStart={(event) =>
                        handleDragStart(
                          index,
                          event
                        )
                      }
                      onDragOver={(event) =>
                        handleDragOver(
                          index,
                          event
                        )
                      }
                      onDrop={(event) =>
                        handleDrop(
                          index,
                          event
                        )
                      }
                      onDragEnd={handleDragEnd}
                      className={[
                        "impilo-content-block",
                        dragging
                          ? "is-dragging"
                          : "",
                        dropTarget
                          ? "is-drop-target"
                          : ""
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >

                      <div className="impilo-block-number">
                        {index + 1}
                      </div>

                      <div className="impilo-drag-handle">
                        ⋮⋮
                      </div>

                      <div className="impilo-block-content">

                        <div className="impilo-block-header">

                          <strong>
                            {getBlockLabel(block.type, block)}
                          </strong>

                          <div className="impilo-block-header-actions">
                            <label className="impilo-block-type-control">
                              <span>Type</span>
                              <select
                                value={isFootnoteBlock(block) ? "FOOTNOTE" : block.type}
                                onChange={(event) => changeBlockType(index, event.target.value)}
                                aria-label="Change block type"
                              >
                                {BLOCK_TYPE_OPTIONS.map((option) => (
                                  <option key={option.value} value={option.value}>
                                    {option.label}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <button
                              type="button"
                              onClick={() => moveBlock(index, -1)}
                              disabled={index === 0}
                            >
                              ↑
                            </button>

                            <button
                              type="button"
                              onClick={() => moveBlock(index, 1)}
                              disabled={index === blocks.length - 1}
                            >
                              ↓
                            </button>

                            <button
                              type="button"
                              onClick={() => deleteBlock(index)}
                              title="Delete block"
                            >
                              Delete
                            </button>
                          </div>

                        </div>


                        {(block.type ===
                          "TEXT" ||
                          block.type ===
                            "HEADING" ||
                          block.type ===
                            "QUOTE") && (

                          <>
                            <RichTextBlockEditor
                              blockType={block.type}
                              theme={EDITORIAL_THEMES[themeId] || EDITORIAL_THEMES.NEUTRAL}
                              role={block.content?.editorialLayout?.role || ""}
                              richText={block.content?.richText}
                              legacyText={block.content?.text || ""}
                              onChange={({ text, richText }) =>
                                updateText(index, text, richText)
                              }
                              placeholder={
                                isFootnoteBlock(block)
                                  ? "Enter reference or footnote..."
                                  : block.type === "HEADING"
                                    ? "Enter heading..."
                                    : block.type === "QUOTE"
                                      ? "Enter editorial quote..."
                                      : "Write your content..."
                              }
                            />

                            {!isFootnoteBlock(block) && block.type !== "HEADING" && (
                              <label className="impilo-editorial-block-layout-control">
                                <span>Text columns</span>
                                <select
                                  value={block.content?.editorialLayout?.columns || 1}
                                  onChange={(event) => updateBlockColumns(index, event.target.value)}
                                  aria-label="Text columns"
                                >
                                  <option value={1}>Single column</option>
                                  <option value={2}>Two columns</option>
                                  <option value={3}>Three columns</option>
                                </select>
                              </label>
                            )}

                            {isFootnoteBlock(block) && (
                              <div className="impilo-footnote-fields">
                                <label>
                                  Source / Reference
                                  <input
                                    type="text"
                                    value={block.content?.source || ""}
                                    onChange={(event) =>
                                      setBlocks((current) => {
                                        const next = [...current];
                                        next[index] = {
                                          ...next[index],
                                          content: {
                                            ...(next[index].content || {}),
                                            source: event.target.value
                                          }
                                        };
                                        return next;
                                      })
                                    }
                                    placeholder="Author, publication, document or reference"
                                  />
                                </label>

                                <label>
                                  Reference URL (optional)
                                  <input
                                    type="url"
                                    value={block.content?.url || ""}
                                    onChange={(event) =>
                                      setBlocks((current) => {
                                        const next = [...current];
                                        next[index] = {
                                          ...next[index],
                                          content: {
                                            ...(next[index].content || {}),
                                            url: event.target.value
                                          }
                                        };
                                        return next;
                                      })
                                    }
                                    placeholder="https://..."
                                  />
                                </label>
                              </div>
                            )}
                          </>

                        )}
{(block.type ===
  "IMAGE" ||
  block.type ===
    "VIDEO" ||
  block.type ===
    "AUDIO") && (

  <div className="impilo-media-block">

    {/* ==============================================
        SELECTED MEDIA
    ============================================== */}

    {block.media ? (

      <div className="impilo-selected-media">

        {block.type === "IMAGE" && (
          <img
            src={block.media.url}
            alt={
              block.media.altText ||
              block.media.caption ||
              "Selected IMPILO media"
            }
            className="impilo-selected-media-image"
          />
        )}

        {block.type === "VIDEO" && (
          <video
            src={block.media.url}
            controls
            className="impilo-selected-media-video"
          />
        )}

        {block.type === "AUDIO" && (
          <audio
            src={block.media.url}
            controls
            className="impilo-selected-media-audio"
          />
        )}

        <div className="impilo-selected-media-info">

          <strong>
            {block.media.caption ||
              block.media.filename ||
              "Selected media"}
          </strong>

          <small>
            {block.media.provider}
          </small>

        </div>

      </div>

    ) : (

      /* ==============================================
         EMPTY MEDIA BLOCK
      ============================================== */

      <div className="impilo-media-placeholder">

        <strong>
          {getBlockLabel(
            block.type
          )}
        </strong>

        <p>
          No media selected.
        </p>

      </div>

    )}


    {/* ==============================================
        MEDIA PICKER BUTTON
    ============================================== */}

   {block.media ? (

  <MediaControls
    media={block.media}

    onChangeMedia={() =>
      setMediaPickerIndex(index)
    }

    onEditDetails={() =>
      setMediaPickerIndex(index)
    }

    onRemove={() =>
      removeMedia(index)
    }
  />

) : (

  <button
    type="button"
    className="impilo-select-media-button"
    onClick={() =>
      setMediaPickerIndex(index)
    }
  >
    {`Select ${getBlockLabel(
      block.type
    )}`}
  </button>

)}


    {/* ==============================================
        MEDIA ID — TEMPORARILY VISIBLE FOR DEBUGGING
    ============================================== */}

    {block.mediaId && (
      <small className="impilo-media-id">
        Media ID: {block.mediaId}
      </small>
    )}


    {/* ==============================================
        MEDIA PICKER
    ============================================== */}

    {mediaPickerIndex === index && (

      <div className="impilo-media-picker-container">

        <MediaPicker
          type={block.type}
          selectedMediaId={
            block.mediaId || null
          }

          onSelect={(media) =>
            handleMediaSelected(
              index,
              media
            )
          }

          onClose={() =>
            setMediaPickerIndex(null)
          }
        />

      </div>

    )}

  </div>
)}

                      </div>

                    </article>
                  );
                }
              )}

            </div>

          )}

        </section>

      </section>

      <LayoutBuilder
        open={layoutBuilderOpen}
        title={title}
        excerpt={excerpt}
        blocks={blocks}
        initialLayout={columnLayout}
        onClose={() => setLayoutBuilderOpen(false)}
        onApply={(layout) => {
          setColumnLayout(layout.id);
          setBlocks((current) => current.map((block) => ({
            ...block,
            content: {
              ...(block.content || {}),
              editorialLayout: {
                ...(block.content?.editorialLayout || {}),
                template: layoutTemplate,
                theme: themeId,
                columnLayout: layout.id,
                columns: layout.columns
              }
            }
          })));
          setLayoutBuilderOpen(false);
          setMessage(`Magazine layout applied: ${layout.id}. Save the article to keep the changes.`);
          setError("");
        }}
      />

      <EditorialArticlePreview
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={title}
        excerpt={excerpt}
        blocks={blocks}
        templateId={layoutTemplate}
        themeId={themeId}
      />

    </main>
  );
}
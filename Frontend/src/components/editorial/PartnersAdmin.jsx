import React, { useEffect, useMemo, useState } from "react";
import api from "../../services/api";

// CMS → Partners: relationships kept after a lead is won.
// Each partner keeps both sides' promises (what we owe them, what they owe us),
// the stories they appear in, and a follow-up date.

const TYPES = [
  ["ADVERTISER", "Advertiser"],
  ["COLLABORATOR", "Editorial collaborator"],
  ["CONTRIBUTOR", "Contributor"],
  ["VENUE", "Venue / location"],
  ["AGENCY", "Agency"],
  ["AFFILIATE", "Affiliate"],
  ["OTHER", "Other"],
];
const DEALS = [
  ["FREE", "Free (editorial)"],
  ["PAID", "Paid"],
  ["EXCHANGE", "Exchange"],
];
const STATUSES = [
  ["ACTIVE", "Active"],
  ["PAUSED", "Paused"],
  ["ENDED", "Ended"],
];
const WE_GIVE_IDEAS = [
  "@mention them on Instagram",
  "Link to their website in the article",
  "Share the story on Facebook",
  "Send them the published link",
  'Label the story "Partner feature"',
];
const THEY_GIVE_IDEAS = ["Share the article", "Introductions", "Link back to Impilo", "Payment received", "Photos / logo sent"];

const label = (list, id) => list.find(([k]) => k === id)?.[1] || id;
const dayInput = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "");
const day = (v) => (v ? new Date(v).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" }) : "");
const isDue = (v) => v && new Date(v).getTime() <= Date.now() + 7 * 24 * 3600 * 1000;
const tmpId = () => Math.random().toString(36).slice(2, 10);
const handleUrl = (v, base) => {
  const s = String(v || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  return `${base}${s.replace(/^@/, "")}`;
};

const EMPTY = {
  name: "",
  type: "COLLABORATOR",
  status: "ACTIVE",
  deal: "FREE",
  amount: "",
  contactName: "",
  email: "",
  phone: "",
  website: "",
  instagram: "",
  facebook: "",
  tiktok: "",
  notes: "",
  weGive: [],
  theyGive: [],
  stories: [],
  startedAt: "",
  endsAt: "",
  followUpAt: "",
};

const toDraft = (p) => ({
  ...EMPTY,
  ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v === null ? (Array.isArray(EMPTY[k]) ? [] : "") : v])),
  startedAt: dayInput(p.startedAt),
  endsAt: dayInput(p.endsAt),
  followUpAt: dayInput(p.followUpAt),
});

export default function PartnersAdmin({ focusId = null }) {
  const [status, setStatus] = useState(""); // "" = Active + Paused
  const [type, setType] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [dueOnly, setDueOnly] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(focusId);
  const [draft, setDraft] = useState(null); // the partner being edited (no id = new)
  const [saved, setSaved] = useState(null); // last saved copy, to know if anything changed
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reload, setReload] = useState(0);
  const [newPromise, setNewPromise] = useState({ weGive: "", theyGive: "" });
  const [newStory, setNewStory] = useState({ title: "", url: "" });

  useEffect(() => {
    const t = setTimeout(() => setSearch(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    api
      .get("/partners", { params: { status: status || undefined, type: type || undefined, q: search || undefined, due: dueOnly ? 1 : undefined } })
      .then((r) => alive && setData(r.data))
      .catch((err) => {
        if (!alive) return;
        const s = err.response?.status;
        setError(
          s === 404
            ? "Partners aren't on the server yet. Deploy the backend update (prisma migrate deploy, then restart)."
            : s === 401 || s === 403
              ? "Your login has expired. Please sign in again."
              : err.response?.data?.message || "Partners couldn't be loaded. Please refresh the page."
        );
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [status, type, search, dueOnly, reload]);

  const rows = data?.partners || [];

  // open the selected partner (or the one we were sent to from Leads)
  useEffect(() => {
    if (!selectedId || !data) return;
    const p = rows.find((r) => r.id === selectedId);
    if (p && (!draft || draft.id !== p.id)) {
      const d = toDraft(p);
      setDraft(d);
      setSaved(d);
      setMsg("");
      setConfirmDelete(false);
    }
    if (!p && focusId && selectedId === focusId && status !== "ALL") setStatus("ALL"); // it may be ended
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, data]);

  const dirty = useMemo(() => draft && JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved]);

  const open = (id) => {
    if (dirty && !window.confirm("You have unsaved changes. Leave them?")) return;
    setDraft(null);
    setSelectedId(id);
  };

  const startNew = () => {
    if (dirty && !window.confirm("You have unsaved changes. Leave them?")) return;
    setSelectedId(null);
    setDraft({ ...EMPTY, startedAt: dayInput(new Date()) });
    setSaved(null);
    setMsg("");
    setConfirmDelete(false);
  };

  const close = () => {
    if (dirty && !window.confirm("You have unsaved changes. Leave them?")) return;
    setSelectedId(null);
    setDraft(null);
    setSaved(null);
  };

  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

  const payload = (d) => ({
    ...d,
    startedAt: d.startedAt || null,
    endsAt: d.endsAt || null,
    followUpAt: d.followUpAt || null,
  });

  async function save(d = draft, note = "Saved.") {
    if (!d.name.trim()) {
      setMsg("Please give the partner a name.");
      return;
    }
    setSaving(true);
    setMsg("");
    try {
      const body = payload(d);
      delete body.id;
      delete body.createdAt;
      delete body.updatedAt;
      delete body.enquiryId;
      delete body.openWeGive;
      delete body.openTheyGive;
      const { data: res } = d.id ? await api.patch(`/partners/${d.id}`, body) : await api.post("/partners", body);
      const fresh = toDraft(res.partner);
      setDraft(fresh);
      setSaved(fresh);
      setSelectedId(res.partner.id);
      setMsg(note);
      setReload((n) => n + 1);
    } catch (err) {
      setMsg(err.response?.data?.message || "Your changes couldn't be saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  // ticking a promise saves straight away (only if nothing else is unsaved)
  function togglePromise(list, id) {
    const next = { ...draft, [list]: draft[list].map((p) => (p.id === id ? { ...p, done: !p.done, doneAt: !p.done ? new Date().toISOString() : null } : p)) };
    setDraft(next);
    if (draft.id && !dirty) save(next, "Ticked off and saved.");
  }

  function addPromise(list, textValue) {
    const t = String(textValue || "").trim();
    if (!t) return;
    if (draft[list].some((p) => p.text.toLowerCase() === t.toLowerCase())) return;
    set(list, [...draft[list], { id: tmpId(), text: t, done: false, doneAt: null }]);
    setNewPromise((n) => ({ ...n, [list]: "" }));
  }

  const removePromise = (list, id) => set(list, draft[list].filter((p) => p.id !== id));

  function addStory() {
    if (!newStory.title.trim() && !newStory.url.trim()) return;
    set("stories", [...draft.stories, { id: tmpId(), title: newStory.title.trim(), url: newStory.url.trim() }]);
    setNewStory({ title: "", url: "" });
  }

  async function remove() {
    try {
      await api.delete(`/partners/${draft.id}`);
      setSelectedId(null);
      setDraft(null);
      setSaved(null);
      setReload((n) => n + 1);
    } catch (err) {
      setMsg(err.response?.data?.message || "The partner couldn't be deleted.");
    }
  }

  const counts = data?.counts || {};

  const promiseList = (list, title, ideas) => {
    const items = draft[list];
    const open = items.filter((p) => !p.done).length;
    return (
      <fieldset className="impilo-partner-promises">
        <legend>
          {title} {items.length > 0 && <small>{open ? `${open} still to do` : "all done"}</small>}
        </legend>
        {items.length === 0 && <p className="impilo-partner-hint">Nothing yet. Add what was agreed below.</p>}
        <ul>
          {items.map((p) => (
            <li key={p.id} className={p.done ? "is-done" : ""}>
              <label>
                <input type="checkbox" checked={p.done} disabled={saving} onChange={() => togglePromise(list, p.id)} />
                <span>{p.text}</span>
              </label>
              {p.done && p.doneAt && <em>{day(p.doneAt)}</em>}
              <button type="button" aria-label={`Remove "${p.text}"`} onClick={() => removePromise(list, p.id)}>
                ×
              </button>
            </li>
          ))}
        </ul>
        <div className="impilo-partner-add">
          <input
            type="text"
            value={newPromise[list]}
            placeholder="Add a promise…"
            onChange={(e) => setNewPromise((n) => ({ ...n, [list]: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addPromise(list, newPromise[list]);
              }
            }}
          />
          <button type="button" onClick={() => addPromise(list, newPromise[list])}>
            Add
          </button>
        </div>
        <div className="impilo-partner-ideas">
          {ideas
            .filter((i) => !items.some((p) => p.text.toLowerCase() === i.toLowerCase()))
            .map((i) => (
              <button key={i} type="button" onClick={() => addPromise(list, i)}>
                + {i}
              </button>
            ))}
        </div>
      </fieldset>
    );
  };

  const field = (k, title, props = {}) => (
    <label className="impilo-ml-field">
      <span>{title}</span>
      <input value={draft[k] || ""} onChange={(e) => set(k, e.target.value)} {...props} />
    </label>
  );

  return (
    <div className="impilo-leads impilo-partners">
      <div className="impilo-cms-toolbar">
        <label className="impilo-cms-search">
          <span className="impilo-visually-hidden">Search partners</span>
          <input type="search" placeholder="Search name, contact, email or notes…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <select className="impilo-leads-topic" value={type} onChange={(e) => setType(e.target.value)} aria-label="Type">
          <option value="">All types</option>
          {TYPES.map(([id, l]) => (
            <option key={id} value={id}>
              {l}
            </option>
          ))}
        </select>
        <button type="button" className="impilo-partners-new" onClick={startNew}>
          + New partner
        </button>
      </div>

      <div className="impilo-cms-filters" aria-label="Show">
        <button type="button" className={status === "" && !dueOnly ? "is-active" : ""} onClick={() => { setStatus(""); setDueOnly(false); }}>
          Current <small>{(counts.ACTIVE || 0) + (counts.PAUSED || 0)}</small>
        </button>
        <button type="button" className={dueOnly ? "is-active" : ""} onClick={() => { setStatus(""); setDueOnly(true); }}>
          Follow up this week <small>{data?.dueSoon ?? 0}</small>
        </button>
        {STATUSES.map(([id, l]) => (
          <button key={id} type="button" className={status === id && !dueOnly ? "is-active" : ""} onClick={() => { setStatus(id); setDueOnly(false); }}>
            {l} <small>{counts[id] || 0}</small>
          </button>
        ))}
        <button type="button" className={status === "ALL" && !dueOnly ? "is-active" : ""} onClick={() => { setStatus("ALL"); setDueOnly(false); }}>
          All
        </button>
      </div>

      {data?.openPromises > 0 && (
        <p className="impilo-partners-owed">
          We still owe current partners <strong>{data.openPromises}</strong> promise{data.openPromises === 1 ? "" : "s"} (mentions, links, shares…).
        </p>
      )}

      {error && <p className="impilo-lb-error">{error}</p>}

      <div className={`impilo-ml-body ${draft ? "has-panel" : ""}`}>
        {loading && !data ? (
          <p className="impilo-lb-empty">Loading partners…</p>
        ) : rows.length === 0 ? (
          <p className="impilo-lb-empty">
            No partners here yet. Press <strong>+ New partner</strong>, or open a lead and press <strong>Make partner</strong>.
          </p>
        ) : (
          <ul className="impilo-leads-list">
            {rows.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className={`impilo-leads-row ${selectedId === r.id ? "is-selected" : ""} status-${r.status === "ACTIVE" ? "won" : r.status === "PAUSED" ? "contacted" : "lost"}`}
                  onClick={() => open(r.id)}
                >
                  <span className="top">
                    <strong>
                      {r.name}
                      {r.contactName ? ` · ${r.contactName}` : ""}
                    </strong>
                    <em>{label(STATUSES, r.status)}</em>
                  </span>
                  <span className="meta">
                    <b className="tag">{label(TYPES, r.type)}</b>
                    <b className="state">{label(DEALS, r.deal)}{r.deal === "PAID" && r.amount ? ` · ${r.amount}` : ""}</b>
                    {r.openWeGive > 0 && <b className="follow">We owe {r.openWeGive}</b>}
                    {r.followUpAt && <b className={`follow ${isDue(r.followUpAt) ? "is-due" : ""}`}>Follow up {day(r.followUpAt)}</b>}
                  </span>
                  {r.notes && <span className="preview">{r.notes.slice(0, 120)}{r.notes.length > 120 ? "…" : ""}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}

        {draft && (
          <aside className="impilo-ml-panel impilo-leads-panel impilo-partner-panel" aria-label="Partner">
            <div className="impilo-ml-panel-head">
              <strong>{draft.id ? draft.name || "Partner" : "New partner"}</strong>
              <button type="button" aria-label="Close" onClick={close}>
                ×
              </button>
            </div>

            {field("name", "Name (business or person)", { placeholder: "e.g. Aqua Terra Guesthouse", required: true })}

            <div className="impilo-partner-grid">
              <label className="impilo-ml-field">
                <span>Type</span>
                <select value={draft.type} onChange={(e) => set("type", e.target.value)}>
                  {TYPES.map(([id, l]) => (
                    <option key={id} value={id}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="impilo-ml-field">
                <span>Status</span>
                <select value={draft.status} onChange={(e) => set("status", e.target.value)}>
                  {STATUSES.map(([id, l]) => (
                    <option key={id} value={id}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="impilo-ml-field">
                <span>Deal</span>
                <select value={draft.deal} onChange={(e) => set("deal", e.target.value)}>
                  {DEALS.map(([id, l]) => (
                    <option key={id} value={id}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              {draft.deal !== "FREE" && field("amount", draft.deal === "PAID" ? "Amount" : "What's exchanged", { placeholder: draft.deal === "PAID" ? "e.g. R4 500" : "e.g. link for link" })}
            </div>

            {draft.deal === "PAID" && (
              <p className="impilo-partner-hint">Paid stories must be labelled “Partner feature” for readers and for Google.</p>
            )}

            {promiseList("weGive", "What we promised them", WE_GIVE_IDEAS)}
            {promiseList("theyGive", "What they promised us", THEY_GIVE_IDEAS)}

            <fieldset className="impilo-partner-promises">
              <legend>Stories they appear in</legend>
              <ul>
                {draft.stories.map((s) => (
                  <li key={s.id}>
                    {s.url ? (
                      <a href={s.url} target="_blank" rel="noopener noreferrer">
                        {s.title || s.url}
                      </a>
                    ) : (
                      <span>{s.title}</span>
                    )}
                    <button type="button" aria-label="Remove story" onClick={() => set("stories", draft.stories.filter((x) => x.id !== s.id))}>
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <div className="impilo-partner-add">
                <input type="text" placeholder="Story title" value={newStory.title} onChange={(e) => setNewStory((n) => ({ ...n, title: e.target.value }))} />
                <input type="url" placeholder="Link (optional)" value={newStory.url} onChange={(e) => setNewStory((n) => ({ ...n, url: e.target.value }))} />
                <button type="button" onClick={addStory}>
                  Add
                </button>
              </div>
            </fieldset>

            <div className="impilo-partner-grid">
              {field("contactName", "Contact person")}
              {field("email", "Email", { type: "email", inputMode: "email" })}
              {field("phone", "Phone", { type: "tel", inputMode: "tel" })}
              {field("website", "Website", { placeholder: "aquaterra.co.za", inputMode: "url" })}
              {field("instagram", "Instagram", { placeholder: "@handle" })}
              {field("facebook", "Facebook")}
              {field("tiktok", "TikTok", { placeholder: "@handle" })}
            </div>

            <div className="impilo-partner-links">
              {draft.email && <a href={`mailto:${draft.email}`}>Email</a>}
              {draft.phone && (
                <a href={`https://wa.me/${draft.phone.replace(/\D/g, "").replace(/^0/, "27")}`} target="_blank" rel="noopener noreferrer">
                  WhatsApp
                </a>
              )}
              {draft.website && (
                <a href={handleUrl(draft.website, "https://")} target="_blank" rel="noopener noreferrer">
                  Website
                </a>
              )}
              {draft.instagram && (
                <a href={handleUrl(draft.instagram, "https://instagram.com/")} target="_blank" rel="noopener noreferrer">
                  Instagram
                </a>
              )}
            </div>

            <div className="impilo-partner-grid">
              {field("startedAt", "Started", { type: "date" })}
              {field("endsAt", "Ends (optional)", { type: "date" })}
              {field("followUpAt", "Follow up on", { type: "date" })}
            </div>

            <label className="impilo-ml-field">
              <span>
                Notes <small>only staff see these</small>
              </span>
              <textarea rows={4} value={draft.notes || ""} onChange={(e) => set("notes", e.target.value)} placeholder="What was agreed, who introduced whom…" />
            </label>

            <div className="impilo-ml-actions impilo-partner-save">
              <button type="button" className="primary" disabled={saving || (draft.id && !dirty)} onClick={() => save()}>
                {saving ? "Saving…" : draft.id ? "Save changes" : "Add partner"}
              </button>
              {dirty && draft.id && <span className="impilo-partner-unsaved">Unsaved changes</span>}
            </div>
            {msg && <p className="impilo-ml-panel-msg">{msg}</p>}

            {draft.id && (
              <div className="impilo-ml-danger">
                {confirmDelete ? (
                  <div className="impilo-ml-confirm">
                    <span>Delete this partner for good? Use Ended to keep the history instead.</span>
                    <button type="button" onClick={() => setConfirmDelete(false)}>
                      Cancel
                    </button>
                    <button type="button" className="danger" onClick={remove}>
                      Delete
                    </button>
                  </div>
                ) : (
                  <button type="button" className="impilo-ml-delete" onClick={() => setConfirmDelete(true)}>
                    Delete partner
                  </button>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

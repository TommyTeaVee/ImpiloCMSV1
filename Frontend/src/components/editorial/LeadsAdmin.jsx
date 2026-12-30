import React, { useEffect, useState } from "react";
import api from "../../services/api";

// CMS → Leads: messages from the contact form. Each has a status (New, Contacted, Won, Lost, Spam),
// private notes and an optional follow-up date.

const STATUSES = [
  ["NEW", "New"],
  ["CONTACTED", "Contacted"],
  ["WON", "Won"],
  ["LOST", "Lost"],
  ["SPAM", "Spam"],
];
const when = (v) => (v ? new Date(v).toLocaleString("en-ZA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const dayInput = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "");

export default function LeadsAdmin({ onOpenPartner } = {}) {
  const [status, setStatus] = useState("");
  const [topic, setTopic] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [panelMsg, setPanelMsg] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    api
      .get("/enquiries", { params: { status: status || undefined, topic: topic || undefined, q: search || undefined, page, limit: 50 } })
      .then((r) => alive && setData(r.data))
      .catch((err) =>
        alive &&
        setError(
          err.response?.status === 404
            ? "Leads aren't on the server yet: deploy the backend (git pull, prisma migrate deploy, pm2 restart)."
            : err.response?.data?.message || "Unable to load leads."
        )
      )
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [status, topic, search, page, reload]);

  const rows = data?.enquiries || [];
  const topics = data?.topics || {};
  const counts = data?.counts || {};
  const selected = rows.find((r) => r.id === selectedId) || null;

  useEffect(() => {
    setNotes(selected?.notes || "");
    setPanelMsg("");
    setConfirmDelete(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  async function update(patch, note) {
    if (!selected) return;
    setSaving(true);
    try {
      const { data: res } = await api.patch(`/enquiries/${selected.id}`, patch);
      setData((d) => ({ ...d, enquiries: d.enquiries.map((e) => (e.id === selected.id ? { ...e, ...res.enquiry } : e)) }));
      setPanelMsg(note || "Saved.");
      if (patch.status) setReload((n) => n + 1); // counts change
    } catch (err) {
      setPanelMsg(err.response?.data?.message || "Unable to save.");
    } finally {
      setSaving(false);
    }
  }

  // keep the relationship after the deal: copy the lead into Partners (and mark it Won)
  async function makePartner() {
    if (!selected) return;
    setSaving(true);
    setPanelMsg("");
    try {
      const { data: res } = await api.post("/partners", { fromEnquiryId: selected.id });
      setData((d) => ({ ...d, enquiries: d.enquiries.map((e) => (e.id === selected.id ? { ...e, status: "WON" } : e)) }));
      setReload((n) => n + 1);
      if (onOpenPartner) onOpenPartner(res.partner.id);
      else setPanelMsg(res.existed ? "Already in Partners." : "Added to Partners.");
    } catch (err) {
      setPanelMsg(
        err.response?.status === 404 && !err.response?.data?.message
          ? "Partners aren't on the server yet. Deploy the backend update first."
          : err.response?.data?.message || "Couldn't add to Partners. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    try {
      await api.delete(`/enquiries/${selected.id}`);
      setSelectedId(null);
      setReload((n) => n + 1);
    } catch (err) {
      setPanelMsg(err.response?.data?.message || "Unable to delete.");
    }
  }

  return (
    <div className="impilo-leads">
      <div className="impilo-cms-toolbar">
        <label className="impilo-cms-search">
          <span className="impilo-visually-hidden">Search leads</span>
          <input type="search" placeholder="Search name, email, company or message…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <select className="impilo-leads-topic" value={topic} onChange={(e) => { setTopic(e.target.value); setPage(1); }} aria-label="Topic">
          <option value="">All topics</option>
          {Object.entries(topics).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      <div className="impilo-cms-filters" aria-label="Status">
        <button type="button" className={status === "" ? "is-active" : ""} onClick={() => { setStatus(""); setPage(1); }}>
          All open
        </button>
        {STATUSES.map(([id, label]) => (
          <button key={id} type="button" className={status === id ? "is-active" : ""} onClick={() => { setStatus(id); setPage(1); }}>
            {label} <small>{counts[id] || 0}</small>
          </button>
        ))}
      </div>

      {error && <p className="impilo-lb-error">{error}</p>}

      <div className={`impilo-ml-body ${selected ? "has-panel" : ""}`}>
        {loading && !data ? (
          <p className="impilo-lb-empty">Loading leads…</p>
        ) : rows.length === 0 ? (
          <p className="impilo-lb-empty">No messages here yet. They arrive from the Contact page.</p>
        ) : (
          <ul className="impilo-leads-list">
            {rows.map((r) => (
              <li key={r.id}>
                <button type="button" className={`impilo-leads-row ${selectedId === r.id ? "is-selected" : ""} status-${r.status.toLowerCase()}`} onClick={() => setSelectedId(r.id)}>
                  <span className="top">
                    <strong>{r.name}{r.company ? ` · ${r.company}` : ""}</strong>
                    <em>{when(r.createdAt)}</em>
                  </span>
                  <span className="meta">
                    <b className="tag">{topics[r.topic] || r.topic}</b>
                    <b className={`state state-${r.status.toLowerCase()}`}>{STATUSES.find(([id]) => id === r.status)?.[1] || r.status}</b>
                    {r.followUpAt && <b className="follow">Follow up {dayInput(r.followUpAt)}</b>}
                  </span>
                  <span className="preview">{r.message.slice(0, 140)}{r.message.length > 140 ? "…" : ""}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {selected && (
          <aside className="impilo-ml-panel impilo-leads-panel" aria-label="Message">
            <div className="impilo-ml-panel-head">
              <strong>{selected.name}</strong>
              <button type="button" aria-label="Close" onClick={() => setSelectedId(null)}>×</button>
            </div>
            <dl className="impilo-ml-facts">
              <dt>Topic</dt><dd>{topics[selected.topic] || selected.topic}</dd>
              {selected.company && (<><dt>Company</dt><dd>{selected.company}</dd></>)}
              {selected.email && (<><dt>Email</dt><dd><a href={`mailto:${selected.email}?subject=${encodeURIComponent("Re: your message to Impilo")}`}>{selected.email}</a></dd></>)}
              {selected.phone && (<><dt>Phone</dt><dd><a href={`tel:${selected.phone.replace(/\s/g, "")}`}>{selected.phone}</a> · <a href={`https://wa.me/${selected.phone.replace(/\D/g, "").replace(/^0/, "27")}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></dd></>)}
              {selected.eventDate && (<><dt>Event</dt><dd>{selected.eventDate}</dd></>)}
              <dt>Received</dt><dd>{when(selected.createdAt)}{selected.emailed ? " · emailed to the team" : " · email not sent"}</dd>
              {selected.sourcePage && (<><dt>From page</dt><dd>{selected.sourcePage}</dd></>)}
            </dl>
            <div className="impilo-leads-message">{selected.message}</div>

            <div className="impilo-leads-status" role="radiogroup" aria-label="Status">
              {STATUSES.map(([id, label]) => (
                <button key={id} type="button" role="radio" aria-checked={selected.status === id} className={selected.status === id ? "is-active" : ""} disabled={saving} onClick={() => update({ status: id }, `Marked as ${label.toLowerCase()}.`)}>
                  {label}
                </button>
              ))}
            </div>

            <label className="impilo-ml-field">
              <span>Follow up on</span>
              <input type="date" value={dayInput(selected.followUpAt)} onChange={(e) => update({ followUpAt: e.target.value || null }, e.target.value ? "Follow-up date saved." : "Follow-up date cleared.")} />
            </label>
            <label className="impilo-ml-field">
              <span>Notes <small>only staff see these</small></span>
              <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Quote sent, call booked for Tuesday…" />
            </label>
            <div className="impilo-ml-actions">
              <button type="button" className="primary" disabled={saving || notes === (selected.notes || "")} onClick={() => update({ notes })}>Save notes</button>
              {selected.email && <a href={`mailto:${selected.email}?subject=${encodeURIComponent("Re: your message to Impilo")}`}>Reply by email</a>}
            </div>
            {selected.status !== "SPAM" && (
              <div className="impilo-ml-actions">
                <button type="button" disabled={saving} onClick={makePartner} title="Keep this relationship in Partners, with what each side promised">
                  {selected.status === "WON" ? "Open in Partners" : "Won: make partner"}
                </button>
              </div>
            )}
            {panelMsg && <p className="impilo-ml-panel-msg">{panelMsg}</p>}

            <div className="impilo-ml-danger">
              {confirmDelete ? (
                <div className="impilo-ml-confirm">
                  <span>Delete this message for good? Use Spam for junk instead.</span>
                  <button type="button" onClick={() => setConfirmDelete(false)}>Cancel</button>
                  <button type="button" className="danger" onClick={remove}>Delete</button>
                </div>
              ) : (
                <button type="button" className="impilo-ml-delete" onClick={() => setConfirmDelete(true)}>Delete message</button>
              )}
            </div>
          </aside>
        )}
      </div>

      {data && data.pages > 1 && (
        <nav className="impilo-readers-pages" aria-label="Pages">
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>← Previous</button>
          <span>Page {data.page} of {data.pages}</span>
          <button type="button" disabled={page >= data.pages || loading} onClick={() => setPage((p) => p + 1)}>Next →</button>
        </nav>
      )}
    </div>
  );
}

import React, { useCallback, useEffect, useState } from "react";
import api from "../../services/api";

// CMS → Prizes: airtime competitions per magazine issue.
//   Competitions: create one per issue, open/close it, review standings (with cheat flags), confirm winners.
//   Payouts: claimed prizes with the winner's number; send the airtime, then mark it sent (the number is erased).

const R = (n) => `R${n}`;
const when = (v) => (v ? new Date(v).toLocaleString("en-ZA", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const toLocalInput = (d) => {
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 16);
};
const mins = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.round(s / 60)} min`);
const errText = (err, fb) => err?.response?.data?.message || fb;

function NewCompetition({ issues, defaults, onCreated }) {
  const [issueId, setIssueId] = useState("");
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState(toLocalInput(new Date()));
  const [endsAt, setEndsAt] = useState(toLocalInput(Date.now() + 30 * 86400000));
  const [amounts, setAmounts] = useState((defaults?.prizes || []).map((p) => p.amount));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function pickIssue(id) {
    setIssueId(id);
    const issue = issues.find((i) => i.id === id);
    if (issue && !title) setTitle(`${issue.title}: airtime prizes`);
  }

  async function create(open) {
    setBusy(true);
    setError("");
    try {
      await api.post("/prizes/admin/competitions", {
        issueId: issueId || null, title,
        startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString(),
        prizes: amounts.map((amount, i) => ({ rank: i + 1, amount })),
        status: open ? "OPEN" : "DRAFT",
      });
      onCreated();
    } catch (err) {
      setError(errText(err, "Couldn't create the competition."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ipa-new">
      <h3>New competition</h3>
      <div className="ipa-grid">
        <label><span>Issue</span>
          <select value={issueId} onChange={(e) => pickIssue(e.target.value)}>
            <option value="">All issues (reading time from any issue)</option>
            {issues.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
          </select>
        </label>
        <label><span>Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="IMPILO 102: airtime prizes" /></label>
        <label><span>Starts</span><input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></label>
        <label><span>Ends</span><input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} /></label>
      </div>
      <div className="ipa-amounts">
        <span>Prize per category (rands)</span>
        {amounts.map((a, i) => (
          <label key={i}>{i + 1 === 1 ? "1st" : i + 1 === 2 ? "2nd" : "3rd"}
            <input type="number" min="1" max="2000" value={a} onChange={(e) => setAmounts((x) => x.map((v, k) => (k === i ? Number(e.target.value) : v)))} />
          </label>
        ))}
        <small>Same amounts for each game and for top readers: {amounts.reduce((s, a) => s + (Number(a) || 0), 0) * 4} rands in total.</small>
      </div>
      {error && <p className="ipa-error">{error}</p>}
      <div className="ipa-actions">
        <button type="button" disabled={busy || !title} onClick={() => create(true)} className="is-go">Create and open</button>
        <button type="button" disabled={busy || !title} onClick={() => create(false)}>Save as draft</button>
      </div>
    </div>
  );
}

function Standings({ comp, onBack }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [picks, setPicks] = useState({});
  const [busy, setBusy] = useState(null);

  const load = useCallback(() => {
    api.get(`/prizes/admin/competitions/${comp.id}/standings`)
      .then((r) => {
        setData(r.data);
        const p = {};
        r.data.categories.forEach((c) => {
          // pre-tick the top players without red notes
          p[c.id] = c.winners.length ? c.winners.map((w) => w.userId) : c.standings.filter((s) => !s.flags.length).slice(0, r.data.competition.prizes.length).map((s) => s.userId);
        });
        setPicks(p);
      })
      .catch((err) => setError(errText(err, "Couldn't load standings.")));
  }, [comp.id]);
  useEffect(() => { load(); }, [load]);

  function toggle(cat, userId) {
    const max = data.competition.prizes.length;
    setPicks((p) => {
      const cur = p[cat] || [];
      const next = cur.includes(userId) ? cur.filter((x) => x !== userId) : cur.length < max ? [...cur, userId] : cur;
      return { ...p, [cat]: next };
    });
  }

  async function confirm(cat) {
    // winners in standings order
    const order = data.categories.find((c) => c.id === cat).standings.map((s) => s.userId);
    const userIds = [...(picks[cat] || [])].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    setBusy(cat);
    setError("");
    try {
      await api.post(`/prizes/admin/competitions/${comp.id}/winners`, { category: cat, userIds });
      load();
    } catch (err) {
      setError(errText(err, "Couldn't confirm the winners."));
    } finally {
      setBusy(null);
    }
  }

  if (!data) return <div className="ipa">{error ? <p className="ipa-error">{error}</p> : <p className="ipa-empty">Loading standings…</p>}</div>;
  const prizes = data.competition.prizes;
  return (
    <div className="ipa-standings">
      <button type="button" className="ipa-back" onClick={onBack}>← All competitions</button>
      <h3>{data.competition.title}</h3>
      <p className="ipa-help">
        Tick the winners in each category (the top {prizes.length} without red notes are ticked for you) and click <strong>Confirm winners</strong>.
        Red notes are things worth a second look before you pay: very fast runs, huge leads, reading with hardly any page turns.
        Staff accounts are left out automatically.
      </p>
      {error && <p className="ipa-error">{error}</p>}
      {data.categories.map((c) => {
        const confirmed = c.winners.length > 0;
        return (
          <section key={c.id} className="ipa-cat">
            <header>
              <h4>{c.label}</h4>
              {confirmed && <span className="ipa-chip is-gold">Winners confirmed</span>}
            </header>
            {c.standings.length === 0 ? (
              <p className="ipa-empty">No scores yet in this period.</p>
            ) : (
              <table>
                <thead><tr><th /><th>#</th><th>Reader</th><th>{c.id === "reading" ? "Reading time" : "Best score"}</th><th>{c.id === "reading" ? "Page turns" : "Runs"}</th><th>Check</th></tr></thead>
                <tbody>
                  {c.standings.map((s, i) => {
                    const picked = (picks[c.id] || []).includes(s.userId);
                    const w = c.winners.find((x) => x.userId === s.userId);
                    return (
                      <tr key={s.userId} className={picked ? "is-picked" : ""}>
                        <td><input type="checkbox" checked={picked} onChange={() => toggle(c.id, s.userId)} aria-label={`Pick @${s.tag}`} /></td>
                        <td>{i + 1}</td>
                        <td>@{s.tag}{w && <span className="ipa-chip">{R(w.amount)} · {w.status.toLowerCase().replace("_", " ")}</span>}</td>
                        <td>{c.id === "reading" ? mins(s.score) : s.score.toLocaleString("en-ZA")}</td>
                        <td>{c.id === "reading" ? s.pages : s.runs}</td>
                        <td>{s.flags.length ? s.flags.map((f) => <span key={f} className="ipa-flag">{f}</span>) : <span className="ipa-ok">looks fine</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {c.standings.length > 0 && (
              <div className="ipa-actions">
                <button type="button" className="is-go" disabled={busy === c.id || !(picks[c.id] || []).length} onClick={() => confirm(c.id)}>
                  {busy === c.id ? "Saving…" : confirmed ? "Update winners" : "Confirm winners"}
                </button>
                <small>{(picks[c.id] || []).length} of {prizes.length} picked · {prizes.map((p) => R(p.amount)).join(" / ")}</small>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Payouts() {
  const [status, setStatus] = useState("CLAIMED");
  const [rows, setRows] = useState(null);
  const [refs, setRefs] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);

  const load = useCallback(() => {
    api.get("/prizes/admin/winners", { params: { status } })
      .then((r) => setRows(r.data.winners))
      .catch((err) => setError(errText(err, "Couldn't load winners.")));
  }, [status]);
  useEffect(() => { setRows(null); load(); }, [load]);

  async function act(w, body) {
    setBusy(w.id);
    try { await api.patch(`/prizes/admin/winners/${w.id}`, body); load(); }
    catch (err) { setError(errText(err, "That didn't work.")); }
    finally { setBusy(null); }
  }

  return (
    <div className="ipa-payouts">
      <div className="ipa-tabs">
        {[["CLAIMED", "To send"], ["AWAITING_CLAIM", "Waiting for claim"], ["SENT", "Sent"], ["FORFEITED", "Forfeited"]].map(([id, label]) => (
          <button key={id} type="button" className={status === id ? "is-on" : ""} onClick={() => setStatus(id)}>{label}</button>
        ))}
      </div>
      {status === "CLAIMED" && (
        <p className="ipa-help">Send the airtime (banking app or airtime shop), type the reference, then <strong>Mark sent</strong>. The number is deleted when you do.</p>
      )}
      {error && <p className="ipa-error">{error}</p>}
      {!rows && <p className="ipa-empty">Loading…</p>}
      {rows && rows.length === 0 && <p className="ipa-empty">Nothing here.</p>}
      <ul className="ipa-list">
        {(rows || []).map((w) => (
          <li key={w.id}>
            <strong className="ipa-amount">{R(w.amount)}</strong>
            <div className="ipa-who">
              <span>@{w.tag} · {w.rank === 1 ? "1st" : w.rank === 2 ? "2nd" : "3rd"} · {w.label}</span>
              <small>{w.competition}</small>
              {w.status === "CLAIMED" && (
                <span className="ipa-phone">
                  {w.phone} · {w.network}
                  <button type="button" onClick={() => navigator.clipboard?.writeText(w.phone)}>Copy</button>
                </span>
              )}
              {w.status === "AWAITING_CLAIM" && <small>Claim by {when(w.claimBy)}</small>}
              {w.status === "SENT" && <small>Sent {when(w.sentAt)} by @{w.sentBy} to …{w.phoneLast3} ({w.network}){w.reference ? ` · ref ${w.reference}` : ""}</small>}
              {w.status === "FORFEITED" && <small>{w.note || "Not claimed in time"}</small>}
            </div>
            {w.status === "CLAIMED" && (
              <div className="ipa-send">
                <input placeholder="Reference (optional)" value={refs[w.id] || ""} onChange={(e) => setRefs((r) => ({ ...r, [w.id]: e.target.value }))} />
                <button type="button" className="is-go" disabled={busy === w.id} onClick={() => act(w, { action: "sent", reference: refs[w.id] })}>Mark sent</button>
              </div>
            )}
            {["CLAIMED", "AWAITING_CLAIM"].includes(w.status) && (
              <button type="button" className="is-danger" disabled={busy === w.id} onClick={() => {
                const note = window.prompt("Why is this prize forfeited? (kept in the record)");
                if (note !== null) act(w, { action: "forfeit", note });
              }}>Forfeit</button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PrizesAdmin() {
  const [tab, setTab] = useState("competitions");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [viewing, setViewing] = useState(null);

  const load = useCallback(() => {
    api.get("/prizes/admin/competitions")
      .then((r) => setData(r.data))
      .catch((err) => setError(err?.response?.status === 404
        ? "Prizes aren't on the server yet: deploy the backend (git pull, prisma migrate deploy, pm2 restart)."
        : errText(err, "Couldn't load competitions.")));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function setStatus(c, status) {
    try { await api.patch(`/prizes/admin/competitions/${c.id}`, { status }); load(); }
    catch (err) { setError(errText(err, "Couldn't change the status.")); }
  }

  async function exportCsv(c) {
    try {
      const r = await api.get(`/prizes/admin/competitions/${c.id}/export.csv`, { responseType: "blob" });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `impilo-prizes-${c.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(errText(err, "Couldn't export."));
    }
  }

  if (viewing) return <div className="ipa"><Standings comp={viewing} onBack={() => { setViewing(null); load(); }} /></div>;

  return (
    <div className="ipa">
      <div className="ipa-tabs">
        <button type="button" className={tab === "competitions" ? "is-on" : ""} onClick={() => setTab("competitions")}>Competitions</button>
        <button type="button" className={tab === "payouts" ? "is-on" : ""} onClick={() => setTab("payouts")}>Payouts</button>
      </div>

      {error && <p className="ipa-error">{error}</p>}
      {tab === "payouts" ? <Payouts /> : (
        <>
          <div className="ipa-bar">
            <p className="ipa-help">One competition per issue: the top 3 in each game and the top 3 readers win airtime. Rules: <a href="/competition-rules" target="_blank" rel="noreferrer">/competition-rules</a></p>
            <button type="button" className="is-go" onClick={() => setShowNew((v) => !v)}>{showNew ? "Close" : "+ New competition"}</button>
          </div>
          {showNew && data && <NewCompetition issues={data.issues} defaults={data.defaults} onCreated={() => { setShowNew(false); load(); }} />}
          {!data && !error && <p className="ipa-empty">Loading…</p>}
          {data && data.competitions.length === 0 && !showNew && <p className="ipa-empty">No competitions yet. Create one for the current issue.</p>}
          <ul className="ipa-list">
            {(data?.competitions || []).map((c) => {
              const live = c.status === "OPEN" && new Date(c.startsAt) <= new Date() && new Date(c.endsAt) >= new Date();
              const ended = new Date(c.endsAt) < new Date();
              return (
                <li key={c.id} className="ipa-comp">
                  <div className="ipa-who">
                    <span><strong>{c.title}</strong> <span className={`ipa-chip${live ? " is-live" : ""}`}>{live ? "live" : ended ? "ended" : c.status.toLowerCase()}</span></span>
                    <small>{when(c.startsAt)} → {when(c.endsAt)}{c.issueTitle ? ` · ${c.issueTitle}` : ""}</small>
                    <small>{c.prizes.map((p) => R(p.amount)).join(" / ")} per category · {c.winnersCount} winners confirmed</small>
                  </div>
                  <div className="ipa-actions">
                    <button type="button" className="is-gold" onClick={() => setViewing(c)}>Standings & winners</button>
                    {c.status !== "OPEN" && !ended && <button type="button" onClick={() => setStatus(c, "OPEN")}>Open</button>}
                    {c.status === "OPEN" && <button type="button" onClick={() => setStatus(c, "CLOSED")}>Close</button>}
                    <button type="button" onClick={() => exportCsv(c)}>Export record (CSV)</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

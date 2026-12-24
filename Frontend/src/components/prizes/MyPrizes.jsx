import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getMyPrizes, claimPrize, rands, minutes } from "../../services/prizes";

// Reader dashboard: "Your prizes" — wins, the claim form, and reading time in the open competition.

const NETWORKS = ["Vodacom", "MTN", "Cell C", "Telkom", "rain", "Other"];
const STATUS = {
  AWAITING_CLAIM: "Claim it",
  CLAIMED: "Claimed: airtime on its way",
  SENT: "Sent",
  FORFEITED: "Closed",
};
const place = (r) => (r === 1 ? "1st" : r === 2 ? "2nd" : r === 3 ? "3rd" : `${r}th`);
const date = (v) => new Date(v).toLocaleDateString("en-ZA", { day: "numeric", month: "long" });

function ClaimForm({ win, onDone }) {
  const [phone, setPhone] = useState("");
  const [network, setNetwork] = useState("");
  const [adult, setAdult] = useState(false);
  const [notConnected, setNotConnected] = useState(false);
  const [consent, setConsent] = useState(false);
  const [showTag, setShowTag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await claimPrize(win.id, { phone, network, adult, notConnected, consent, showTag });
      onDone(r.message);
    } catch (err) {
      setError(err?.response?.data?.message || "Couldn't send your claim. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ipz-claim" onSubmit={submit}>
      <div className="ipz-claim-row">
        <label>
          <span>Cellphone number</span>
          <input type="tel" inputMode="tel" autoComplete="tel" placeholder="082 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} required />
        </label>
        <label>
          <span>Network</span>
          <select value={network} onChange={(e) => setNetwork(e.target.value)} required>
            <option value="">Choose…</option>
            {NETWORKS.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <label className="ipz-check"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} /> I'm 18 or older, or my parent or guardian agrees to this claim.</label>
      <label className="ipz-check"><input type="checkbox" checked={notConnected} onChange={(e) => setNotConnected(e.target.checked)} /> I don't work for Impilo, and I'm not family of anyone who does.</label>
      <label className="ipz-check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Impilo may use this number only to send my airtime. It's deleted once the airtime is sent.</label>
      <label className="ipz-check is-optional"><input type="checkbox" checked={showTag} onChange={(e) => setShowTag(e.target.checked)} /> Show my @tag in the public winners list (optional).</label>
      {error && <p className="ipz-error" role="alert">{error}</p>}
      <button type="submit" className="ipz-btn" disabled={busy || !adult || !notConnected || !consent}>
        {busy ? "Sending…" : `Claim ${rands(win.amount)} airtime`}
      </button>
    </form>
  );
}

export default function MyPrizes() {
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(null);

  const load = () => getMyPrizes().then(setData).catch(() => setData({ wins: [], readingSeconds: null }));
  useEffect(() => { load(); }, []);

  if (!data) return null;
  const wins = data.wins || [];
  if (!wins.length && data.readingSeconds === null) return null;

  return (
    <section className="ipz-mine" id="prizes">
      <header>
        <span>AIRTIME PRIZES</span>
        <h2>Your prizes</h2>
      </header>
      {notice && <p className="ipz-notice" role="status">{notice}</p>}

      {wins.map((w) => (
        <article key={w.id} className={`ipz-win is-${w.status.toLowerCase()}`}>
          <div className="ipz-win-amount">{rands(w.amount)}</div>
          <div className="ipz-win-main">
            <strong>{place(w.rank)} place · {w.label}</strong>
            <small>{w.competition}</small>
            {w.status === "AWAITING_CLAIM" && <small>Claim by {date(w.claimBy)}</small>}
            {w.status === "CLAIMED" && <small>To {w.network} number ending {w.phoneLast3}</small>}
            {w.status === "SENT" && <small>Sent {date(w.sentAt)}</small>}
          </div>
          {w.status === "AWAITING_CLAIM" ? (
            <button type="button" className="ipz-btn" onClick={() => setOpen(open === w.id ? null : w.id)}>
              {open === w.id ? "Close" : "Claim it"}
            </button>
          ) : (
            <span className="ipz-win-status">{STATUS[w.status]}</span>
          )}
          {open === w.id && (
            <ClaimForm win={w} onDone={(msg) => { setNotice(msg); setOpen(null); load(); }} />
          )}
        </article>
      ))}

      {data.readingSeconds !== null && (
        <p className="ipz-reading">
          Reading time this issue: <strong>{minutes(data.readingSeconds)}</strong>. The top 3 readers win airtime.{" "}
          <Link to="/competition-rules">How it works</Link>
        </p>
      )}
    </section>
  );
}

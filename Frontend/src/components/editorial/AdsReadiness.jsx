import React, { useCallback, useEffect, useRef, useState } from "react";
import api from "../../services/api";

// CMS → Ads readiness: a rehearsal of the Google AdSense site review.
// The server reads the public magazine the way Google's crawler does and scores it.
// "Run check" starts it in the background; this page asks for progress every few seconds.

const STATUS = {
  fail: { label: "Must fix", tone: "fail" },
  warn: { label: "Should fix", tone: "warn" },
  pass: { label: "Fine", tone: "pass" },
};

const when = (v) =>
  v ? new Date(v).toLocaleString("en-ZA", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

const shortPath = (url) => {
  try {
    return decodeURIComponent(new URL(url).pathname);
  } catch {
    return url;
  }
};

export default function AdsReadiness() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [show, setShow] = useState("todo"); // todo | all
  const poll = useRef(null);

  const load = useCallback(async () => {
    try {
      const { data: d } = await api.get("/ads-check");
      setData(d);
      setError(d.error || "");
      return d;
    } catch (e) {
      const s = e?.response?.status;
      setError(s === 401 || s === 403 ? "Your login has expired. Please sign in again." : "Couldn't load the last check. Please refresh the page.");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // while a check runs, ask every 3 seconds; stop when it's done or after 4 minutes
  const watch = useCallback(() => {
    clearInterval(poll.current);
    const until = Date.now() + 4 * 60 * 1000;
    poll.current = setInterval(async () => {
      const d = await load();
      if (!d?.running || Date.now() > until) clearInterval(poll.current);
    }, 3000);
  }, [load]);

  useEffect(() => {
    load().then((d) => d?.running && watch());
    return () => clearInterval(poll.current);
  }, [load, watch]);

  const run = async () => {
    setError("");
    try {
      await api.post("/ads-check/run");
      setData((d) => ({ ...(d || {}), running: true, step: "Starting" }));
      watch();
    } catch (e) {
      const s = e?.response?.status;
      setError(s === 401 || s === 403 ? "Your login has expired. Please sign in again." : "The check couldn't start. Please try again.");
    }
  };

  const last = data?.last;
  const running = Boolean(data?.running);
  const s = last?.summary;
  const items = (last?.items || []).filter((i) => show === "all" || i.status !== "pass");
  const verdict = !s
    ? null
    : s.ready
      ? { tone: "pass", title: "Looks ready to reapply", text: "Nothing must be fixed. Google's own review also judges how original and useful your articles are, so keep publishing." }
      : s.fail
        ? { tone: "fail", title: "Not ready yet", text: `Fix the ${s.fail} “must fix” item${s.fail === 1 ? "" : "s"} first, then the “should fix” ones, and run the check again.` }
        : { tone: "warn", title: "Almost there", text: "Nothing is blocking, but fix the “should fix” items before reapplying for the best chance." };

  return (
    <div className="impilo-adscheck">
      <div className="impilo-adscheck-top">
        <div>
          <p className="impilo-adscheck-intro">
            Reads <strong>{last?.site || "impilomag.co.za"}</strong> the way Google&rsquo;s crawler does and checks what AdSense reviewers look
            at. It only reads the site, never changes it. A full pass is a strong sign, not a guarantee: Google also judges your writing.
          </p>
          {last && !running && <p className="impilo-adscheck-when">Last checked {when(last.checkedAt)}</p>}
        </div>
        <button type="button" className="impilo-adscheck-run" onClick={run} disabled={running || loading}>
          {running ? "Checking…" : last ? "Run check again" : "Run check"}
        </button>
      </div>

      {running && (
        <div className="impilo-adscheck-progress" role="status">
          <span className="impilo-adscheck-spinner" aria-hidden="true" />
          <div>
            <strong>{data?.step || "Working"}…</strong>
            <span>This takes up to 2 minutes. You can leave this page; the result will be here when you come back.</span>
          </div>
        </div>
      )}

      {error && (
        <p className="impilo-adscheck-error" role="alert">
          {error}
        </p>
      )}

      {loading && <p className="impilo-adscheck-muted">Loading…</p>}

      {!loading && !last && !running && (
        <div className="impilo-adscheck-empty">
          <strong>No check yet.</strong>
          <span>Press Run check to see how the magazine looks to Google.</span>
        </div>
      )}

      {last && (
        <>
          <div className={`impilo-adscheck-verdict is-${verdict.tone}`}>
            <div className="impilo-adscheck-score" style={{ "--score": s.score }}>
              <span>{s.score}</span>
              <small>/100</small>
            </div>
            <div>
              <h3>{verdict.title}</h3>
              <p>{verdict.text}</p>
              <div className="impilo-adscheck-counts">
                <span className="is-fail">{s.fail} must fix</span>
                <span className="is-warn">{s.warn} should fix</span>
                <span className="is-pass">{s.pass} fine</span>
                <span>{last.details.articleCount} articles</span>
              </div>
            </div>
          </div>

          <div className="impilo-adscheck-tabs" role="group" aria-label="Show">
            <button type="button" className={show === "todo" ? "is-on" : ""} onClick={() => setShow("todo")}>
              To do ({s.fail + s.warn})
            </button>
            <button type="button" className={show === "all" ? "is-on" : ""} onClick={() => setShow("all")}>
              Everything ({last.items.length})
            </button>
          </div>

          {items.length === 0 ? (
            <p className="impilo-adscheck-muted">Nothing to fix. Well done.</p>
          ) : (
            <ul className="impilo-adscheck-list">
              {items.map((it, i) => (
                <li key={`${it.area}-${i}`} className={`is-${it.status}`}>
                  <span className="impilo-adscheck-badge">{STATUS[it.status].label}</span>
                  <div>
                    <strong>{it.area}</strong>
                    <p>{it.message}</p>
                    {it.fix && <p className="impilo-adscheck-fix">What to do: {it.fix}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {last.details.thin.length > 0 && (
            <details className="impilo-adscheck-more">
              <summary>Short articles to expand ({last.details.thin.length})</summary>
              <ul>
                {last.details.thin.map((a) => (
                  <li key={a.url}>
                    <a href={a.url} target="_blank" rel="noreferrer">
                      {a.title || shortPath(a.url)}
                    </a>
                    <span>{a.words} words</span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {last.details.authors.length > 0 && (
            <details className="impilo-adscheck-more">
              <summary>Who the articles are credited to</summary>
              <ul>
                {last.details.authors.map((a) => (
                  <li key={a.name}>
                    <span className={a.generic ? "is-warn-text" : ""}>
                      {a.name}
                      {a.generic ? " (not a real name)" : ""}
                    </span>
                    <span>
                      {a.count} article{a.count === 1 ? "" : "s"}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {last.details.brokenLinks.length > 0 && (
            <details className="impilo-adscheck-more" open>
              <summary>Broken links on the home page ({last.details.brokenLinks.length})</summary>
              <ul>
                {last.details.brokenLinks.map((b) => (
                  <li key={b.path}>
                    <code>{b.path}</code>
                    <span>{typeof b.status === "number" ? `answered ${b.status}` : b.status}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {data.runs?.length > 1 && (
            <details className="impilo-adscheck-more">
              <summary>Earlier checks</summary>
              <ul>
                {data.runs.map((r) => (
                  <li key={r.at}>
                    <span>{when(r.at)}</span>
                    <span>
                      score {r.score} · {r.fail} must fix · {r.warn} should fix · {r.articles} articles
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}

import { useState, useRef, useEffect } from "react";
import { askPlanner } from "./planner.mjs";
import { dispatch } from "./gateway.mjs";
import { host } from "@hermes/plugin-sdk";
import { Overview } from "./overview.jsx";
export function Planner({ agents, create, close }) {
  const roster = agents.map((a) => a.targetProfile),
    [owner, pick] = useState(""),
    [goal, type] = useState(""),
    [draft, set] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    ctrl = useRef();
  useEffect(() => () => ctrl.current?.abort(), []);
  async function generate() {
    if (busy) return;
    const c = (ctrl.current = new AbortController());
    wait(true);
    fail("");
    try {
      const result = await askPlanner(goal, owner || roster[0], roster, (n, x) =>
        dispatch(
          host,
          { status: "running", flow: { name: "Build with AI" } },
          n,
          x,
          {},
          () => {},
          c.signal,
        ),
      );
      if (!c.signal.aborted) set(result);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="wf-overlay">
      <div className="wf-dialog" role="dialog" aria-label="Build with AI">
        <h2>Build with AI</h2>
        <p>
          One model request sends your objective and profile aliases, not the roster names.
          No tools, scheduling or publishing. Review assignments before creating.
        </p>
        {draft ? (
          <>
            <h3>{draft.name}</h3>
            <Overview flow={draft} />
            {draft.nodes
              .filter((n) => n.agent)
              .map((n) => (
                <p key={n.id}>
                  <b>
                    {n.title} · {n.agent}
                  </b>
                  <br />
                  {n.text}
                </p>
              ))}
            <p>Human approval → Local output</p>
            <button onClick={() => set(null)}>Change objective</button>
            <button className="hot" onClick={() => create(draft)}>
              Create draft
            </button>
          </>
        ) : (
          <>
            <label>
              Planner
              <select
                disabled={busy}
                value={owner || roster[0] || ""}
                onChange={(e) => pick(e.target.value)}
              >
                {roster.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Objective
              <textarea
                rows={5}
                disabled={busy}
                maxLength={4000}
                value={goal}
                onChange={(e) => type(e.target.value)}
              />
            </label>
            <button
              className="hot"
              disabled={!roster.length || !goal.trim() || busy}
              onClick={generate}
            >
              {busy ? "Planning…" : "Generate preview"}
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button onClick={close}>Cancel</button>
      </div>
    </div>
  );
}

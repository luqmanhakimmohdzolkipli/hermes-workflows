import { useState, useEffect } from "react";
import { validate, events } from "./engine.mjs";
import { describe } from "./schedule.mjs";
import { priorPrints, checkPolicy } from "./timers.mjs";
export function Background({ flow, store, relay, close }) {
  const [consent, allow] = useState(false),
    [answers, answer] = useState({});
  const profiles = [...new Set(flow.nodes.filter((n) => n.tools).map((n) => n.agent))];
  const advanced = profiles.length > 0 || flow.nodes.some((n) => n.manager);
  const held = !!store.state.backgroundHolds?.[flow.id];
  const [data, load] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [calls, limit] = useState(8),
    [usd, price] = useState(0),
    [mobile, notify] = useState(false),
    [time, clock] = useState(flow.schedule.time || "09:00"),
    [verified, check] = useState(false);
  async function command(op, id, node, visit) {
    if (busy) return;
    wait(true);
    check(false);
    fail("");
    try {
      const start = ["run", "schedule"].includes(op);
      if (op === "return") {
        const fresh = await relay.background({ op: "list" });
        store.releaseBackground(flow.id, fresh);
        load(fresh);
        return;
      }
      if (op === "schedule") {
        if (!consent || store.flow(flow.id) !== flow)
          throw Error("Review the workflow and confirm.");
        store.holdBackground(flow.id);
        allow(false);
      }
      const question = data?.runs.find((r) => r.id === id)?.managerQuestion;
      const res = await relay.background(
        start
          ? {
              op,
              flow,
              time,
              calls,
              usd,
              mobile,
              confirm: consent,
              profileAccess: profiles.length > 0 && consent,
              priorPosts: await priorPrints(store.state),
            }
          : {
              op,
              id,
              node,
              visit,
              question,
              text: answers[id],
              verified: verified === JSON.stringify([id, node]),
            },
      );
      const fresh =
        op === "schedule" || op === "disable" ? await relay.background({ op: "list" }) : res;
      load(fresh);
      if (
        op === "schedule" &&
        !fresh.flows.some(
          (f) =>
            f.id === flow.id &&
            f.schedule.enabled &&
            (!flow.schedule.rules ||
              JSON.stringify(f.schedule.rules) === JSON.stringify(flow.schedule.rules)),
        )
      )
        throw Error("Schedule not confirmed. Refresh before doing anything else.");
      if (op === "disable" && fresh.flows.some((f) => f.id === id && f.schedule.enabled))
        throw Error("Disable not confirmed. Refresh to check.");
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    command("list");
  }, []);
  let reason = "";
  try {
    validate(flow);
    checkPolicy(flow);
  } catch (e) {
    reason = e.message;
  }
  if (
    flow.schedule.enabled ||
    flow.nodes.some(
      (n) =>
        n.assets?.length ||
        events.includes(n.trigger) ||
        (n.kind === "output" && n.target !== "local"),
    )
  )
    reason = "Use a separate unscheduled workflow with tools off, no files and local output only.";
  if (advanced && !flow.schedule.rules)
    reason = "Save a custom schedule before requesting a team or profile tools.";
  if (data && profiles.some((k) => !data.profiles?.includes(k)))
    reason =
      "Connector approval required for: " +
      profiles.join(", ") +
      ". See the background setup guide.";
  const disabled =
    busy ||
    !data ||
    held ||
    !!store.current(flow.id) ||
    !!reason ||
    calls < 1 ||
    calls > 48 ||
    usd < 0;
  return (
    <div className="wf-overlay">
      <div className="wf-dialog" role="dialog" aria-label="Background">
        <h2>Background</h2>
        <p>
          Separate background runs require a connector that is not included in this beta.
          Use a desktop schedule and keep Hermes open.
        </p>
        <button onClick={close}>Close</button>
        <button disabled={busy} onClick={() => command("list")}>
          Refresh
        </button>
        {error && <p role="alert">{error}</p>}
        <h3>{flow.name}</h3>
        {reason && <p>{reason}</p>}
        <label>
          Calls per run
          <input
            type="number"
            min="1"
            max="48"
            value={calls}
            onChange={(e) => limit(Number(e.target.value))}
          />
        </label>
        <label>
          Stop after reported USD (0 = off)
          <input
            type="number"
            min="0"
            step="0.01"
            value={usd}
            onChange={(e) => price(Number(e.target.value))}
          />
        </label>
        <p>
          Checks before the next call. Missing cost stops further calls. A single call can exceed
          the threshold.
        </p>
        <label>
          <input type="checkbox" checked={mobile} onChange={(e) => notify(e.target.checked)} /> Send
          a generic approval alert to the configured Telegram alias workflow-approvals
        </label>
        <button disabled={disabled || advanced} onClick={() => command("run")}>
          Run in background
        </button>
        {flow.schedule.rules ? (
          <p>
            {describe(flow.schedule)} · {flow.schedule.zone || "System time"}
          </p>
        ) : (
          <label>
            Local time
            <input type="time" value={time} onChange={(e) => clock(e.target.value)} />
          </label>
        )}
        {held ? (
          <>
            <p>Background owns this workflow. Disable and finish the copy before returning it.</p>
            <button
              disabled={
                busy ||
                !data ||
                data.flows.some((f) => f.id === flow.id && f.schedule.enabled) ||
                data.runs.some(
                  (r) =>
                    r.flow.id === flow.id &&
                    ["running", "waiting", "ready", "paused"].includes(r.status),
                )
              }
              onClick={() => command("return")}
            >
              Return control to Desktop
            </button>
          </>
        ) : (
          <>
            <label>
              <input
                aria-label="Confirm background access"
                type="checkbox"
                disabled={disabled}
                checked={consent}
                onChange={(e) => allow(e.target.checked)}
              />{" "}
              I authorize this independent schedule while Desktop is closed.{" "}
              {profiles.length
                ? "These profiles retain all configured tools, including local code execution and possible posting: " +
                  profiles.join(", ") +
                  "."
                : "Managers and workers stay tool-free."}
            </label>
            <button disabled={disabled || !time || !consent} onClick={() => command("schedule")}>
              Enable background schedule
            </button>
          </>
        )}
        {data?.flows
          .filter((f) => f.schedule.enabled)
          .map((f) => (
            <p key={f.id}>
              {f.name} · {describe(f.schedule)}{" "}
              <button disabled={busy} onClick={() => command("disable", f.id)}>
                Disable
              </button>
            </p>
          ))}
        {data?.runs.map((r) => (
          <div className="wf-note" key={r.id}>
            <b>
              {r.flow.name} · {r.status}
            </b>
            <p>
              {new Date(r.started).toLocaleString()} · {r.charges || 0} calls
            </p>
            {r.error && <p>{r.error}</p>}
            {r.steps.map((s, i) => (
              <details key={i}>
                <summary>
                  {s.title} · {s.status}
                </summary>
                {s.model} {s.tokens != null && s.tokens + " tokens"}{" "}
                {s.cost != null && "$" + s.cost}{" "}
                {s.ended && ((s.ended - s.started) / 1000).toFixed(1) + "s"}
                <pre>{s.output}</pre>
                {["failed", "interrupted", "stopped"].includes(r.status) &&
                  !r.timer &&
                  !r.flow.workerProfiles?.length &&
                  s.agent &&
                  s.status !== "done" && (
                    <>
                      <label>
                        <input
                          type="checkbox"
                          checked={verified === JSON.stringify([r.id, s.node])}
                          onChange={(e) =>
                            check(e.target.checked && JSON.stringify([r.id, s.node]))
                          }
                        />{" "}
                        I verified prior attempts
                      </label>
                      <button
                        disabled={verified !== JSON.stringify([r.id, s.node]) || busy}
                        onClick={() => command("retry", r.id, s.node)}
                      >
                        Resume from checkpoint
                      </button>
                    </>
                  )}
              </details>
            ))}
            {r.status === "waiting" && r.managerQuestion && (
              <>
                <p>{r.managerQuestion}</p>
                <textarea
                  aria-label="Manager answer"
                  value={answers[r.id] || ""}
                  onChange={(e) => answer({ ...answers, [r.id]: e.target.value })}
                />
                <button
                  disabled={busy || !answers[r.id]?.trim()}
                  onClick={() => command("answer", r.id, r.at, r.steps.length)}
                >
                  Reply to manager
                </button>
              </>
            )}
            {r.status === "waiting" && !r.managerQuestion && (
              <>
                <p>{r.steps.at(-1)?.question}</p>
                <pre>{r.value}</pre>
                <button
                  disabled={busy}
                  onClick={() => command("approve", r.id, r.at, r.steps.length)}
                >
                  Approve
                </button>
                <button
                  disabled={busy}
                  onClick={() => command("reject", r.id, r.at, r.steps.length)}
                >
                  Reject
                </button>
              </>
            )}
            {["running", "waiting", "paused"].includes(r.status) && (
              <button disabled={busy} onClick={() => command("stop", r.id)}>
                Stop
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

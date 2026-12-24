import { outcome, hasAttempt, publication, canRecheck, threadsFlow } from "./publication.mjs";
import { Background } from "./background.jsx";
import { Dashboard } from "./schedules.jsx";
import { ScheduleEditor } from "./schedule-editor.jsx";
import { describe, formatSlot, rulesOf } from "./schedule.mjs";
import { Planner } from "./planner.jsx";
import { useState, useSyncExternalStore, useEffect, useRef } from "react";
import { host, ROUTES_AREA, SIDEBAR_NAV_AREA, PALETTE_AREA } from "@hermes/plugin-sdk";
import { boardCSS } from "./board-theme.mjs";
import { accept, persistFiles } from "./media.mjs";
import { Assets, Extras, fileInputs } from "./node-options.jsx";
import { createIO } from "./io.mjs";
import * as identityKit from "@hermes/plugin-sdk";
import { AvatarKit, Avatar, AddMenu, Sample, cardCSS } from "./board.jsx";
import { boardFlow, checks, insertAfter, stepPorts, linkFlow } from "./editor.mjs";
import { Glyph, Sheet } from "./panels.jsx";
import { Practice, NextStep } from "./guide.jsx";
import { css } from "./theme.mjs";
import { createStore, labels, node, active } from "./store.mjs";
import { approvalPreview, ports, validate, due, events, external, nextOccurrence } from "./engine.mjs";
import { localAgents, dispatch, enrichAgents, workflowModels } from "./gateway.mjs";
import Canvas, { Icon, portTitle } from "./canvas.jsx";
const relay = createIO(host);
const offline = { sources: [], targets: [], connected: false };
const statusText = (s) =>
  ({
    ready: "Starting",
    running: "Running",
    paused: "Paused",
    superseded: "Revised",
    waiting: "Needs approval",
    done: "Completed",
    failed: "Failed",
    published_warning: "Published with warning",
    unknown: "Publication unknown",
    rejected: "Rejected",
    interrupted: "Interrupted",
    stopped: "Stopped",
  })[s] || s;
const needsAttention = (status) => ["published_warning", "unknown", "failed"].includes(status);
function failureStep(run) {
  return (
    run.steps.findLast((s) => s.status === "failed")?.title ||
    run.flow.nodes.find((n) => n.id === run.at)?.title ||
    "Workflow"
  );
}
function failureReason(run) {
  return (
    run.error ||
    run.steps.findLast((s) => s.status === "failed")?.error ||
    "No reason was returned. Check the step history."
  );
}
const when = (ms) =>
  new Date(ms).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
function Runs({ runs, store, attempt, selectedStep, agents, ownerRoutes, run, set }) {
  const [note, feedback] = useState(""),
    [draft, setDraft] = useState(null),
    [verified, verify] = useState(false);
  const repeat = (s, options = {}) =>
    attempt(() => {
      set("");
      return store.replayStep(run.id, s.node, { ...options, verified });
    });
  if (!run)
    return (
      <>
        <h3>No runs yet</h3>
        <p>Run this workflow to inspect its inputs, outputs and decisions here.</p>
      </>
    );
  const inProgress = run.steps.filter((s) => s.status === "running"),
    waiting = run.status === "waiting",
    gate = run.flow.nodes.find((n) => n.id === run.at);
  return (
    <>
      <select
        aria-label="Run history"
        value={run.id}
        disabled={active(run)}
        onChange={(e) => set(e.target.value)}
      >
        {runs.map((r, i) => (
          <option key={r.id} value={r.id}>
            #{runs.length - i} · {when(r.started)} · {r.origin} · {statusText(r.status)}
          </option>
        ))}
      </select>
      <div className="wf-note" data-result={run.status}>
        <div className="wf-row">
          <h3>{statusText(run.status)}</h3>
          <span className="grow" />
          <small>{run.ended ? ((run.ended - run.started) / 1000).toFixed(1) + "s" : ""}</small>
        </div>
        <div className="wf-timeline" aria-label="Executed steps">
          {run.steps.map((s, i) => (
            <i key={i} data-state={s.status} title={s.title + ": " + s.status} />
          ))}
        </div>
        {run.status === "running" && (
          <p>
            {inProgress.map((s) => (
              <span key={s.node} data-running-node={s.node} style={{ display: "block" }}>
                {s.title} · {s.progress || "Starting"}
              </span>
            ))}
            If a tool asks for permission, open the agent chat.
          </p>
        )}
        {needsAttention(run.status) ? (
          <p>
            <strong>{failureStep(run)}: </strong>
            {failureReason(run)}
          </p>
        ) : (
          run.error && <p>{run.error}</p>
        )}
        {run.versions?.map((v, i) => (
          <details key={i}>
            <summary>
              Version {i + 1}: {v.title}
            </summary>
            <pre>{v.output}</pre>
            {v.feedback}
          </details>
        ))}
        {hasAttempt(run) && publication(run) && (
          <p>
            Publisher receipt: <span>{publication(run).link}</span>
          </p>
        )}
        {canRecheck(run) && runs.find((r) => r.origin !== "test")?.id === run.id && (
          <>
            <button
              className="hot"
              onClick={() =>
                attempt(() => {
                  set("");
                  return store.retryVerification(run.id);
                })
              }
            >
              Retry verification only
            </button>
            <p>Legacy verification is unavailable in this build.</p>
          </>
        )}
        {!hasAttempt(run) &&
          !run.managerQuestion &&
          run.origin !== "test" &&
          ["failed", "stopped", "interrupted", "paused", "done", "waiting"].includes(
            run.status,
          ) && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={verified}
                  onChange={(e) => verify(e.target.checked)}
                />{" "}
                I checked agent chats and verified it is safe to repeat the affected actions.
              </label>
              {!waiting &&
                run.steps
                  .filter((s) => s.agent && s.status !== "skipped")
                  .map((s, i) => (
                    <div key={i}>
                      {s.title}{" "}
                      <button onClick={() => repeat(s)}>
                        {s.status === "done" ? "Run from here" : "Retry agent"}
                      </button>
                      {run.flow.multi && !run.flow.nodes.find((a) => a.id === s.node)?.tools && (
                        <button onClick={() => repeat(s, { skip: true })}>Skip step</button>
                      )}
                    </div>
                  ))}
            </>
          )}

        {run.managerQuestion && waiting && (
          <>
            <p>{run.managerQuestion}</p>
            <textarea
              aria-label="Reply to manager"
              value={note}
              onChange={(e) => feedback(e.target.value)}
              maxLength={1500}
            />
            <button
              disabled={!note.trim()}
              onClick={() => {
                attempt(() => store.answer(run.id, note));
                feedback("");
              }}
            >
              Send decision
            </button>
          </>
        )}
        {waiting && !run.managerQuestion && (
          <>
            <p>
              {run.steps.at(-1)?.question || gate?.text || "Review this result before continuing."}
            </p>
            {run.value && <pre>{run.value}</pre>}
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {approvalPreview(run.flow, gate.id)}
            </p>
            {draft === null ? (
              <button onClick={() => setDraft(run.value)}>Edit &amp; approve</button>
            ) : (
              <>
                <textarea
                  aria-label="Edited result"
                  value={draft}
                  rows={6}
                  maxLength={16000}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <p>Only the text changes. Structured fields stay unchanged.</p>
                <button onClick={() => attempt(() => store.review(run.id, true, note, draft))}>
                  Approve edited result
                </button>
                <button onClick={() => setDraft(null)}>Discard edit</button>
              </>
            )}
            {run.steps
              .filter(
                (s) =>
                  s.agent &&
                  s.status === "done" &&
                  run.flow.nodes.find((n) => n.id === s.node)?.kind === "agent",
              )
              .slice(-1)
              .map((s) => (
                <div key={s.node}>
                  <small>{s.title}</small>
                  <button disabled={!note.trim()} onClick={() => repeat(s, { feedback: note })}>
                    Revise
                  </button>
                  <button onClick={() => repeat(s)}>Regenerate</button>
                </div>
              ))}
            <textarea
              aria-label="Feedback"
              placeholder="Optional feedback"
              rows={2}
              maxLength={1500}
              value={note}
              onChange={(e) => feedback(e.target.value)}
            />
            <div className="wf-row">
              {[true, false].map((yes) => (
                <button
                  key={String(yes)}
                  disabled={yes && draft !== null}
                  className={yes ? "hot" : ""}
                  onClick={() => {
                    attempt(() => store.review(run.id, yes, note));
                    feedback("");
                  }}
                >
                  {yes ? "Approve" : "Reject"}
                </button>
              ))}
            </div>
          </>
        )}
        {run.status === "done" && (
          <>
            <pre>{run.value || "(empty output)"}</pre>
            <button
              className="wf-tiny"
              onClick={() => attempt(() => navigator.clipboard.writeText(run.value))}
            >
              Copy output
            </button>
          </>
        )}
        {active(run) && (
          <button
            className="ghost danger wf-tiny"
            onClick={() => attempt(() => store.cancel(run.id))}
          >
            Stop run
          </button>
        )}
      </div>
      <div className="wf-kicker">Step history</div>
      {run.steps.map((s, i) => (
        <details key={run.id + i} open={s.node === selectedStep || i === run.steps.length - 1}>
          <summary>
            <strong>
              {i + 1}. {s.title}
            </strong>{" "}
            · {s.status} {s.ended && <small> · {((s.ended - s.started) / 1000).toFixed(1)}s</small>}
          </summary>
          <p>
            {s.agent && (
              <Avatar
                agent={
                  agents.find((a) => a.targetProfile === s.agent) || { targetProfile: s.agent }
                }
                size={20}
              />
            )}{" "}
            {s.agent || ""} {s.progress && s.status === "running" ? s.progress : ""}{" "}
            {s.port && s.port !== "next" ? " · " + s.port : ""}
          </p>
          <small>
            {s.model} {s.tokens != null && `${s.tokens} tokens`} {s.cost != null && `$${s.cost}`}{" "}
            {s.toolCount != null && `${s.toolCount} tool calls`}{" "}
            {s.ended && `${((s.ended - s.started) / 1000).toFixed(1)}s`}
          </small>
          {s.activity?.map((a, i) => (
            <div key={i}>
              {a.phase}: {a.name}
            </div>
          ))}
          {s.teamLog?.map((row, i) => (
            <details key={i}>
              <summary>
                {row.agent || "You"} · {row.status || "Decision"} · {row.task.slice(0, 55)}
              </summary>
              <pre>{row.output}</pre>
              {row.session && (
                <button
                  onClick={() =>
                    attempt(() => {
                      const route = ownerRoutes.current.find((a) => a.targetProfile === row.agent);
                      if (!route) throw Error("Profile unavailable");
                      return host.openSession(row.session, { profile: row.agent, route });
                    })
                  }
                >
                  Open team chat
                </button>
              )}
            </details>
          ))}
          {s.session && (
            <button
              className="wf-tiny"
              onClick={() =>
                attempt(async () => {
                  const route = ownerRoutes.current.find((a) => a.targetProfile === s.agent);
                  if (!route) throw Error("Agent not available");
                  await host.openSession(s.session, { profile: s.agent, route });
                })
              }
            >
              Open agent chat
            </button>
          )}
          {s.input && (
            <>
              <p>Input</p>
              <pre>{s.input}</pre>
            </>
          )}
          {s.note && <p>Feedback: {s.note}</p>}
          {s.receipt && <p>Receipt: {String(s.receipt)}</p>}
          {!!s.output && (
            <>
              <p>Output</p>
              <pre>{s.output || "(empty)"}</pre>
            </>
          )}
          {s.error && <p>{s.error}</p>}
        </details>
      ))}
      <p style={{ marginTop: 12 }}>
        Recent runs are stored locally, up to 16 across workflows. Stopping prevents further steps,
        not actions already taken.
      </p>
    </>
  );
}
function Schedule({ schedule, children }) {
  const [open, set] = useState(schedule.enabled);
  return (
    <div className="wf-plan">
      <button
        className="ghost"
        aria-label="Schedule"
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        <Glyph name="clock" />
        Schedule
        <span className="grow" />
        <small>
          {schedule.enabled ? (schedule.frequency || "Daily") + " · " + schedule.time : "Off"}
        </small>
        <Glyph name="next" size={14} />
      </button>
      {open && <div>{children}</div>}
    </div>
  );
}
function Workspace({ store }) {
  useSyncExternalStore(store.subscribe, store.snapshot);
  const { flows, runs, fault } = store.state;
  const [id, choose] = useState(() => runs.find(active)?.flow.id || flows[0].id),
    f = boardFlow(store.flow(id) || flows[0]),
    running = store.current(f.id),
    locked = !!running || !!fault || !!store.state.backgroundHolds?.[f.id];
  const [sel, pick] = useState(f.nodes[0].id),
    [link, setLink] = useState(null),
    [tab, setTab] = useState(running ? "runs" : "editor"),
    [agents, roster] = useState([]),
    [io, setIO] = useState(offline),
    [catalogs, setCatalogs] = useState({}),
    [files, setFiles] = useState({}),
    [preparing, prepare] = useState(false),
    [dismissedFailure, dismissFailure] = useState(null),
    [error, warn] = useState(""),
    [confirm, ask] = useState(null),
    [fitKey, refit] = useState(0),
    [past, viewPast] = useState(""),
    [drawer, dock] = useState(false),
    [menu, pop] = useState(""),
    [hand, pan] = useState(false),
    [sample, sampleNode] = useState(null);
  const close = () => pop("");
  const startNode = f.nodes.find((a) => a.kind === "start");
  const eventMode = events.includes(startNode.trigger);
  const judges = JSON.stringify([
    ...new Set(
      f.nodes.filter((n) => n.kind === "condition" && n.op === "ai" && n.agent).map((n) => n.agent),
    ),
  ]);
  useEffect(() => {
    let on = true;
    for (const p of JSON.parse(judges))
      if (!Object.hasOwn(catalogs, p))
        workflowModels(host, p)
          .then((list) => {
            if (on) setCatalogs((old) => ({ ...old, [p]: list }));
          })
          .catch(() => {});
    return () => {
      on = false;
    };
  }, [judges, agents]);
  const refreshIO = () =>
    relay
      .status()
      .then((v) => {
        if (!Array.isArray(v.sources) || !Array.isArray(v.targets)) throw Error();
        setIO({ ...v, connected: true });
      })
      .catch(() => setIO(offline));
  const editSchedule = (props) =>
    setFlow({ ...f, schedule: { ...f.schedule, ...props, event: false, enabled: false } });
  const nextAt = nextOccurrence({ ...f.schedule, event: eventMode });
  const nextRun = f.schedule.rules
    ? formatSlot(nextAt, f.schedule)
    : nextAt?.toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" }) ||
      "";
  function inspect(key, result = false) {
    if (result && !replay && !running) viewPast(lastFull?.id || "");
    if (key) pick(key);
    setLink(null);
    close();
    dock(true);
    setTab(result || running || replay ? "runs" : "editor");
  }
  function editCard(node, props) {
    if (readOnly) return;
    setFlow(
      {
        ...f,
        ...(node.kind === "start" &&
        props.trigger === "schedule" &&
        threadsFlow(f) &&
        !f.schedule.rules &&
        !f.schedule.enabled
          ? {
              schedule: {
                ...f.schedule,
                event: false,
                enabled: false,
                frequency: "custom",
                rules: rulesOf(f.schedule).map((r) => ({ ...r, research: true })),
              },
            }
          : {}),
        nodes: f.nodes.map((a) => (a.id === node.id ? { ...a, ...props } : a)),
      },
      props.text !== undefined ? node.id + "text" : null,
    );
  }
  function viewEditor() {
    setTab("editor");
    dock(false);
    close();
    setLink(null);
  }
  function trigger() {
    pick(f.nodes.find((n) => n.kind === "start").id);
    setTab("editor");
    dock(true);
    close();
    setLink(null);
  }
  function single(n) {
    if (readOnly) return;
    const upstream = store.inputs(f.id, n.id);
    if (external(n) && f.nodes.some((v) => v.kind === "approval")) {
      warn("Use Run to include the approval before delivery.");
      return;
    }
    if (
      upstream.reason &&
      (n.kind === "output" || n.kind === "condition" || f.edges.some((e) => e[2] === n.id))
    ) {
      warn(upstream.reason);
      return;
    }
    const initial =
      (n.op === "fields" ? JSON.stringify(upstream.fields || {}) : upstream.text) || "";
    if (initial.length > 4000) {
      warn("Prior input is too long for a single-step test. Run the full workflow.");
      return;
    }
    sampleNode({ ...n, initial });
    ask("sample");
  }
  const lastFull = runs.find((r) => r.flow.id === f.id && r.origin !== "test");
  const issues = checks(
    f,
    agents.map((a) => a.targetProfile),
  );
  const n = f.nodes.find((a) => a.id === sel),
    history = runs.filter((r) => r.flow.id === f.id).map(outcome),
    shown = running || history.find((r) => r.id === past) || history[0],
    replay = tab === "runs" && shown,
    readOnly = locked || !!replay;
  const visibleRun = replay || history[0];
  const failure =
    !running && needsAttention(visibleRun?.status) && visibleRun.id !== dismissedFailure
      ? visibleRun
      : null;
  function travel(back) {
    if (readOnly || confirm) return;
    attempt(() => {
      (back ? store.undo : store.redo)(f.id);
      setLink(null);
      const fresh = store.flow(f.id);
      if (!fresh.nodes.some((s) => s.id === sel)) pick(fresh.nodes[0].id);
      refit((x) => x + 1);
    });
  }
  function layout() {
    if (readOnly) return;
    setFlow(boardFlow(f, true));
    setLink(null);
    refit((x) => x + 1);
  }
  function append(id, port, kind) {
    if (readOnly) return;
    attempt(() => {
      const fresh = insertAfter(f, id, port, kind);
      setFlow(fresh);
      select(fresh.nodes.at(-1).id);
      setLink(null);
    });
  }
  const insert = (kind) => {
    if (link) append(link.id, link.port, kind);
  };
  const showEditor = () => {
    dock(true);
    close();
    setTab("editor");
    setLink(null);
  };
  const showRuns = () => {
    dock(true);
    close();
    setTab("runs");
    setLink(null);
  };
  const attempt = (fn) => {
    warn("");
    try {
      Promise.resolve(fn()).catch((e) => warn(e.message));
    } catch (e) {
      warn(e.message);
    }
  };
  const generation = useRef(0),
    ownerRoutes = useRef([]);
  const refresh = () =>
    attempt(async () => {
      const ticket = ++generation.current;
      const list = await localAgents(host);
      if (ticket !== generation.current) return;
      ownerRoutes.current = list;
      // Keep exact SDK routes for chat navigation; avatars are only UI state.
      roster((old) =>
        list.map((route) => ({
          ...route,
          avatar: old.find((a) => a.targetProfile === route.targetProfile)?.avatar,
        })),
      );
      const paint = (name, data) => {
        if (ticket === generation.current)
          roster((rows) => rows.map((r) => (r.targetProfile === name ? { ...r, ...data } : r)));
      };
      enrichAgents(host, list, paint)
        .then((data) => {
          if (ticket === generation.current) roster(list.map((r, i) => ({ ...r, ...data[i] })));
        })
        .catch(() => {});
      setCatalogs({});
      if (!list.length) throw Error("No local agents found. Check your gateway and refresh.");
    });
  useEffect(() => {
    refresh();
    refreshIO();
    return () => {
      generation.current++;
    };
  }, []);
  useEffect(() => {
    if (running) {
      // Follow execution on the board without changing sidebar visibility.
      close();
      setTab("runs");

      viewPast("");
      setLink(null);
      ask(null);
    }
  }, [running?.id]);
  useEffect(() => {
    if (running?.at) pick(running.at);
  }, [running?.id, running?.at]);
  const inspector = useRef(null);
  useEffect(() => {
    if (inspector.current) inspector.current.scrollTop = 0;
  }, [id, sel, tab]);
  const chooseFlow = (a) => {
    choose(a.id);
    dock(false);
    close();
    pan(false);
    viewPast("");

    pick(a.nodes[0].id);
    setLink(null);
    warn("");
    ask(null);
    setTab(store.current(a.id) ? "runs" : "editor");
  };
  const setFlow = (a, group) =>
    attempt(() => {
      if (locked) return;
      store.update(a, group);
      if (f.schedule.enabled)
        warn("Schedule turned off after editing. Enable it again when ready.");
    });
  const edit = (props) =>
    setFlow(
      { ...f, nodes: f.nodes.map((v) => (v.id === sel ? { ...v, ...props } : v)) },
      ["title", "text"].includes(Object.keys(props)[0]) ? sel + Object.keys(props)[0] : null,
    );
  const select = (v) => {
    pick(v);
    if (!readOnly) setTab("editor");
    close();
  };
  function connect(a, p, b, add = false, remove) {
    setLink(null);
    if (a === b) {
      warn("Choose a different step.");
      return;
    }
    if (f.nodes.some((n) => n.locked && [a, b, remove].includes(n.id))) {
      warn("Unlock the step before rewiring it.");
      return;
    }
    attempt(() => setFlow(linkFlow(f, a, p, b, add, remove)));
  }
  function addNode(kind, x, y, duplicate) {
    if (locked) return;
    if (f.nodes.length >= 32) {
      warn("Limit: 32 steps.");
      return;
    }
    const a = n || f.nodes.at(-1);
    x ??= a.x + 358;
    y ??= a.y;
    while (f.nodes.some((v) => Math.abs(v.x - x) < 307 && Math.abs(v.y - y) < 386)) y += 422;
    const fresh =
      kind === "manager"
        ? node("agent", x, y, {
            title: "AI Manager",
            manager: true,
            tools: false,
            team: [],
            maxCalls: 8,
          })
        : node(kind, x, y);
    if (duplicate)
      Object.assign(fresh, {
        ...duplicate,
        id: fresh.id,
        x,
        y,
        title: (duplicate.title + " copy").slice(0, 48),
        locked: false,
        tools: duplicate.kind === "agent" && duplicate.tools === true,
      });
    setFlow({ ...f, nodes: [...f.nodes, fresh] });
    select(fresh.id);
    if (fresh.manager) inspect(fresh.id);
    setLink(null);
  }
  const [target, jump] = useState(null);
  useEffect(() => {
    if (!target || f.id !== target.id) return;
    jump(null);
    if (target.action === "history") showRuns();
    else if (target.action === "timing") ask("timing");
    else request(target.action);
  }, [target, f.id]);
  function request(action) {
    close();
    attempt(() => {
      if (preparing) return;
      if (action !== "delete") {
        if (issues.length) {
          ask("check");
          return;
        }
        if (action === "schedule" && eventMode && !io.sources.includes(startNode.trigger))
          throw Error("Connect the event source and refresh first.");
        if (f.nodes.some((n) => external(n) && !io.targets.includes(n.target)))
          throw Error("Connect the destination and refresh first.");
        setFiles({});
        validate(f);
        if (
          f.nodes.some(
            (n) => n.manager && n.team.some((k) => !agents.some((a) => a.targetProfile === k)),
          )
        )
          throw Error("A team member is unavailable.");
        const missing = f.nodes.find(
          (a) =>
            (a.kind === "agent" || (a.kind === "condition" && a.op === "ai")) &&
            !agents.some((o) => o.targetProfile === a.agent),
        );
        if (missing) throw Error("Agent unavailable: " + missing.agent + ". Choose a local agent.");
      }
      ask(action);
    });
  }
  const onConfirm = () => {
    const action = confirm,
      pendingFlow = store.flow(f.id);
    ask(null);
    attempt(() => {
      if (action === "delete") {
        store.remove(f.id);
        chooseFlow(flows.find((x) => x.id !== f.id) || store.state.flows[0]);
        return;
      }
      if (action === "schedule") {
        return store.arm(f.id);
      }
      setLink(null);
      setTab("runs");
      viewPast("");

      prepare(true);
      return (async () => {
        try {
          const payload = {};
          for (const [k, v] of Object.entries(files))
            if (v.length) payload[k] = await fileInputs(v);
          setFiles({});
          if (store.flow(f.id) !== pendingFlow)
            throw Error("Workflow changed. Review before running.");
          return store.run(f.id, "manual", null, undefined, payload);
        } finally {
          prepare(false);
        }
      })();
    });
  };
  const tools = f.nodes.filter((a) => a.kind === "agent" && a.tools).map((a) => a.agent);
  const parallelCount = running?.steps.filter((s) => s.status === "running").length || 0,
    activeStatus = running?.status,
    first = f.nodes.length === 1;
  return (
    <AvatarKit.Provider value={identityKit}>
      <section
        className={"wf-shell wb" + (drawer ? " wb-docked" : "")}
        onPointerDownCapture={(e) => {
          if (menu && !e.target.closest(".wb-menu,[data-menu]")) close();
        }}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (
            (e.metaKey || e.ctrlKey) &&
            e.key.toLowerCase() === "z" &&
            !e.target.closest("input,textarea,select,[contenteditable=true]")
          ) {
            e.stopPropagation();
            e.preventDefault();
            travel(!e.shiftKey);
          }
          if (e.key === "Escape") {
            if (!confirm && !link && !menu) {
              if (hand) pan(false);
              else dock(false);
            }
            close();
            setLink(null);
            ask(null);
          }
        }}
      >
        <style>{css + boardCSS + cardCSS}</style>
        <header inert={!!confirm} className="wf-top">
          <div className="wb-cluster wb-brand">
            <Glyph name="workflow" size={19} />
            <select
              aria-label="Select workflow"
              value={f.id}
              onChange={(e) => chooseFlow(store.flow(e.target.value))}
            >
              {flows.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name || "Untitled"}
                  {store.current(a.id)
                    ? " · " + statusText(store.current(a.id).status)
                    : a.schedule.enabled
                      ? " · " + a.schedule.time
                      : ""}
                </option>
              ))}
            </select>
            <button
              className="ghost"
              data-menu="options"
              title="Workflow options"
              aria-label="Workflow options"
              onClick={() => pop(menu === "options" ? "" : "options")}
            >
              <Glyph name="more" />
            </button>
            <span className="wf-divider" />
            <button
              className="ghost"
              title="New workflow"
              aria-label="New"
              onClick={() => attempt(() => chooseFlow(store.newFlow()))}
            >
              <Glyph name="plus" />
            </button>
            <button
              className="ghost"
              title="Templates"
              aria-label="Templates"
              onClick={() => ask("templates")}
            >
              <Glyph name="library" />
            </button>
            <button aria-label="Build with AI" title="Build with AI" onClick={() => ask("ai")}>
              AI
            </button>
            {menu === "options" && (
              <div className="wb-menu wb-opts">
                <button
                  onClick={() => {
                    close();
                    ask("background");
                  }}
                >
                  Background
                </button>
                <button
                  disabled={locked}
                  onClick={() => {
                    showEditor();
                    pick(null);
                  }}
                >
                  <Glyph name="edit" />
                  Workflow settings
                </button>
                <button onClick={() => attempt(() => chooseFlow(store.copy(f.id)))}>
                  <Glyph name="copy" />
                  Duplicate
                </button>
                <button
                  onClick={() => {
                    close();
                    ask("help");
                  }}
                >
                  <Glyph name="help" />
                  Canvas guide
                </button>
                <button disabled={locked} className="danger" onClick={() => request("delete")}>
                  Delete workflow
                </button>
              </div>
            )}
          </div>
          <div className="wb-cluster wb-actions">
            {running && f.schedule.enabled && (
              <button onClick={() => attempt(() => store.schedule(f.id, f.schedule.time, false))}>
                Turn off schedule
              </button>
            )}
            <small className="wf-saved">
              <Glyph name={f.schedule.enabled ? "clock" : "check"} size={14} />
              {store.state.backgroundHolds?.[f.id]
                ? "Background owns this flow"
                : fault
                  ? "Not saved"
                  : f.schedule.enabled
                    ? eventMode
                      ? startNode.trigger + " · listening"
                      : f.schedule.rules
                        ? "Next: " + nextRun
                        : (f.schedule.frequency || "Daily") + " · " + f.schedule.time
                    : "Autosaved locally"}
            </small>
            <button
              className="ghost"
              aria-label="Schedules"
              title="Schedules"
              onClick={() => {
                close();
                ask("schedules");
              }}
            >
              <Glyph name="clock" />
            </button>
            <button className="ghost" aria-label="Runs" title="Runs" onClick={showRuns}>
              <Glyph name="history" />
              <span>Runs</span>
              {history.length > 0 && <b>{history.length}</b>}
            </button>
            {running && (
              <>
                {running.status === "running" && (
                  <button
                    disabled={running.pauseRequested}
                    title="Finish active steps, then pause"
                    onClick={() => attempt(() => store.pause(running.id))}
                  >
                    {running.pauseRequested ? "Pausing" : "Pause"}
                  </button>
                )}
                {running.status === "paused" && (
                  <button onClick={() => attempt(() => store.resume(running.id))}>Resume</button>
                )}
                <button onClick={() => attempt(() => store.cancel(running.id))}>Stop</button>
                <button
                  title="Stop and review a fresh run"
                  onClick={() =>
                    attempt(() => {
                      store.cancel(running.id);
                      request("run");
                    })
                  }
                >
                  Restart
                </button>
              </>
            )}
            {!running && (
              <button
                className={"wf-ready " + (issues.length && !first ? "notice" : "")}
                data-failed={failure?.status === "failed" ? true : undefined}
                data-problem={failure?.status}
                aria-label={failure ? statusText(failure.status) + ": View run" : "Check workflow"}
                title={failure ? statusText(failure.status) + ": View run" : "Check workflow"}
                onClick={() => {
                  if (failure) {
                    viewPast(failure.id);
                    pick(failure.at);
                    showRuns();
                  } else ask("check");
                }}
              >
                <Glyph
                  name={failure ? "warning" : first ? "edit" : issues.length ? "warning" : "check"}
                />
                {failure
                  ? statusText(failure.status)
                  : first
                    ? "Draft"
                    : issues.length
                      ? issues.length + " to fix"
                      : "Ready"}
              </button>
            )}
            <button
              className="hot"
              disabled={!!fault}
              onClick={() => (running ? showRuns() : request("run"))}
            >
              <Glyph name={running ? "history" : "run"} size={14} />
              {parallelCount > 1
                ? `${parallelCount} running`
                : running
                  ? statusText(activeStatus)
                  : "Run"}
            </button>
          </div>
        </header>
        {(fault || error) && (
          <div className="wf-error" role="alert">
            {fault || error}
            {!fault && (
              <button className="ghost wf-tiny" onClick={() => warn("")}>
                Dismiss
              </button>
            )}
          </div>
        )}
        {failure && !confirm && (
          <div
            className="wf-failure"
            data-problem={failure.status}
            role="alert"
            data-run-failure={failure.id}
          >
            <div>
              <strong>
                {failure.origin === "test" ? "Test failed" : statusText(failure.status)} ·{" "}
                {failureStep(failure)}
              </strong>
              <div>{failureReason(failure)}</div>
            </div>
            <button
              onClick={() => {
                viewPast(failure.id);
                pick(failure.at);
                showRuns();
              }}
            >
              View run
            </button>
            <button
              className="ghost"
              aria-label="Dismiss failure"
              title="Dismiss failure"
              onClick={() => dismissFailure(failure.id)}
            >
              <Glyph name="close" />
            </button>
          </div>
        )}
        <div inert={!!confirm} className="wf-body">
          <div className="wf-stage">
            <div className="wf-bar" role="toolbar" aria-label="Canvas tools">
              <button
                className="ghost"
                aria-label="Select"
                aria-pressed={!hand}
                title="Select and move cards"
                onClick={() => pan(false)}
              >
                <Glyph name="cursor" />
              </button>
              <button
                className="ghost"
                aria-label="Pan"
                aria-pressed={hand}
                title="Pan (Space)"
                onClick={() => {
                  pan(!hand);
                  setLink(null);
                }}
              >
                <Glyph name="hand" />
              </button>
              <span className="wf-divider" />
              <button
                className="ghost"
                title="Trigger and schedule"
                aria-label="Trigger"
                onClick={trigger}
              >
                <Glyph name="clock" />
              </button>
              <button
                className="wb-plus"
                data-menu="add"
                disabled={readOnly}
                title="Add step"
                aria-label="Add step"
                onClick={() => {
                  pan(false);
                  setLink(null);
                  pop(menu === "add" ? "" : "add");
                }}
              >
                <Glyph name="plus" size={18} />
                <span>Add step</span>
              </button>
              <button
                className="ghost"
                title="Auto layout"
                aria-label="Auto layout"
                onClick={layout}
                disabled={readOnly}
              >
                <Glyph name="arrange" />
              </button>
              <span className="wf-divider" />
              <button
                className="ghost"
                title="Undo"
                aria-label="Undo"
                onClick={() => travel(true)}
                disabled={readOnly || !store.canUndo(id)}
              >
                <Glyph name="undo" />
              </button>
              <button
                className="ghost"
                title="Redo"
                aria-label="Redo"
                onClick={() => travel(false)}
                disabled={readOnly || !store.canRedo(id)}
              >
                <Glyph name="redo" />
              </button>
              <button
                className="ghost wb-guide"
                title="Try it"
                aria-label="Try it"
                onClick={() => ask("practice")}
              >
                <Glyph name="help" />
              </button>
              {menu === "add" && <AddMenu add={(k) => addNode(k)} close={close} />}
            </div>
            {first && !replay && (
              <div className="wb-welcome">
                <strong>Choose your first step</strong>
                <small>Click the + on the trigger to connect a step.</small>
              </div>
            )}
            {replay && !running && (
              <div className="wb-return">
                <span>
                  Saved {shown.origin === "test" ? "step test" : "run"} · {when(shown.started)}
                </span>
                <button className="ghost" onClick={viewEditor}>
                  Back to editor
                </button>
              </div>
            )}
            <Canvas
              {...{
                flow: replay ? boardFlow(shown.flow) : f,
                hand,
                card: {
                  agents,
                  inspect,
                  dropFiles: (a, files) =>
                    attempt(async () => {
                      const refs = await persistFiles(await fileInputs(Array.from(files)));
                      if (store.flow(f.id)?.id !== f.id)
                        throw Error("Workflow changed. Drop again.");
                      editCard(a, { assets: [...(a.assets || []), ...refs] });
                      inspect(a.id);
                    }),
                  patch: editCard,
                  testStep: single,
                  live: running,
                  stopAgent: (key) => attempt(() => store.stopAgent(running.id, key)),
                  chat: (s) =>
                    attempt(() => {
                      const route = ownerRoutes.current.find((a) => a.targetProfile === s.agent);
                      if (!route) throw Error("Route unavailable");
                      return host.openSession(s.session, { profile: s.agent, route });
                    }),
                  review: showRuns,
                  prior: lastFull,
                  catalogs,
                  duplicate: (source) => addNode(source.kind, source.x, source.y + 422, source),
                  io,
                  history,
                  nextRun,
                  scheduleEdit: editSchedule,
                  openSchedule: () => ask("timing"),
                  // The snapshot is read-only. Launch always targets the current workflow.
                  launchKind: startNode.trigger ?? (f.schedule.enabled ? "schedule" : "manual"),
                  launchDisabled: locked || preparing || !!startNode.locked,
                  launch: () => !locked && !preparing && !startNode.locked && request("run"),
                  arm: () =>
                    f.schedule.enabled
                      ? attempt(() => store.schedule(f.id, f.schedule.time, false))
                      : request("schedule"),
                  vote: (yes) => {
                    if (running?.status === "waiting")
                      attempt(() => store.review(running.id, yes, ""));
                  },
                  stepHistory: (runId, nodeId) => {
                    if (!running) {
                      viewPast(runId);
                      pick(nodeId);
                      showRuns();
                    }
                  },
                },
                fitKey,
                issues: first ? [] : issues,
                insert,
                selected: sel,
                select,
                setFlow,
                addNode,
                connect,
                link,
                setLink,
                locked: readOnly,
                run: running || (replay ? shown : null),
              }}
            />
          </div>
          {drawer && (
            <aside ref={inspector} className="wf-detail">
              <div className="wf-tabs">
                <button className={tab === "editor" ? "chosen" : "ghost"} onClick={showEditor}>
                  <Glyph name="edit" />
                  Editor
                </button>
                <button className={tab === "runs" ? "chosen" : "ghost"} onClick={showRuns}>
                  <Glyph name="history" />
                  History
                  {history.length > 0 && (
                    <span aria-hidden="true" className="wf-count">
                      {history.length}
                    </span>
                  )}
                </button>
                <button
                  className="ghost wb-x"
                  aria-label="Close drawer"
                  title="Close drawer"
                  onClick={() => dock(false)}
                >
                  <Glyph name="close" />
                </button>
              </div>
              {tab === "runs" ? (
                <Runs
                  key={
                    shown?.status === "waiting"
                      ? JSON.stringify([shown.id, shown.at, shown.steps.length])
                      : shown?.id || f.id
                  }
                  {...{
                    runs: history,
                    store,
                    attempt,
                    selectedStep: sel,
                    run: shown,
                    set: viewPast,
                    agents,
                    ownerRoutes,
                  }}
                />
              ) : (
                <>
                  {locked && <p>Editing is locked during a run. Open Runs to review or stop it.</p>}
                  {!n ? (
                    <p>Select a step to configure it.</p>
                  ) : (
                    <fieldset
                      key={n.id}
                      style={{ minWidth: 0, padding: 0, margin: 0, border: "none" }}
                      disabled={locked || !!n.locked}
                    >
                      <div className="wf-section" data-kind={n.kind}>
                        {n.agent && (n.kind === "agent" || n.op === "ai") ? (
                          <Avatar
                            agent={
                              agents.find((a) => a.targetProfile === n.agent) || {
                                targetProfile: n.agent,
                              }
                            }
                            size={34}
                          />
                        ) : (
                          <Icon kind={n.kind} />
                        )}
                        <div>
                          <div className="wf-kicker">{labels[n.kind]}</div>
                          <h3>{n.title || "Untitled step"}</h3>
                        </div>
                        <span className="grow" />
                        <small>
                          {n.kind === "agent" ? (n.tools ? "Tools enabled" : "Text only") : ""}
                        </small>
                      </div>
                      <label>
                        Step name
                        <input
                          maxLength={48}
                          value={n.title}
                          onChange={(e) => edit({ title: e.target.value })}
                        />
                      </label>
                      {n.kind === "agent" && !n.manager && (
                        <Assets
                          key={n.id}
                          flow={f}
                          n={n}
                          edit={edit}
                          disabled={readOnly || n.locked}
                        />
                      )}
                      <Extras
                        {...{
                          n,
                          edit,
                          io,
                          agents,
                          models: catalogs[n.agent] || [],
                          flow: f,
                          refresh: refreshIO,
                        }}
                      />
                      {n.kind === "agent" && (
                        <>
                          <label className="wf-check">
                            <input
                              type="checkbox"
                              checked={!!n.manager}
                              disabled={!!n.assets?.length}
                              onChange={(e) =>
                                edit({
                                  manager: e.target.checked,
                                  team: [],
                                  maxCalls: 8,
                                  tools: false,
                                })
                              }
                            />
                            AI Manager
                          </label>
                          {n.manager && (
                            <>
                              <p>
                                Use a separate coordinator. Only checked workers receive this
                                objective. All calls are text only.
                              </p>
                              <label>
                                Maximum calls
                                <input
                                  type="number"
                                  min="2"
                                  max="16"
                                  value={n.maxCalls}
                                  onChange={(e) => edit({ maxCalls: Number(e.target.value) })}
                                />
                              </label>
                              {agents
                                .filter(
                                  (a) =>
                                    a.targetProfile !== n.agent && a.targetProfile !== "default",
                                )
                                .map(({ targetProfile: k }) => (
                                  <label className="wf-check" key={k}>
                                    <input
                                      type="checkbox"
                                      checked={n.team.includes(k)}
                                      onChange={(e) =>
                                        edit({
                                          team: e.target.checked
                                            ? [...n.team, k]
                                            : n.team.filter((x) => x !== k),
                                        })
                                      }
                                    />
                                    {k}
                                  </label>
                                ))}
                            </>
                          )}
                          <label>
                            Choose agent
                            <select
                              value={n.agent || ""}
                              onChange={(e) =>
                                edit({
                                  agent: e.target.value,
                                  ...(n.manager
                                    ? { team: n.team.filter((k) => k !== e.target.value) }
                                    : {}),
                                })
                              }
                            >
                              <option value="">Select a local agent</option>
                              {n.agent && !agents.some((a) => a.targetProfile === n.agent) && (
                                <option value={n.agent}>{n.agent} (unavailable)</option>
                              )}
                              {agents.map((a) => (
                                <option key={a.targetProfile} value={a.targetProfile}>
                                  {a.targetProfile}
                                </option>
                              ))}
                            </select>
                          </label>
                          <div className="wf-row">
                            <small>{agents.length} local agents</small>
                            <button className="wf-tiny ghost" onClick={refresh}>
                              Refresh
                            </button>
                          </div>
                          <label className="wf-check">
                            <input
                              type="checkbox"
                              disabled={n.manager}
                              checked={!!n.tools}
                              onChange={(e) => edit({ tools: e.target.checked })}
                            />
                            Use agent tools
                          </label>
                          <p>
                            {n.tools
                              ? "Uses this profile’s normal permissions. Put approval before any action."
                              : "Text only. Uses a new chat with this agent, not its past messages."}
                          </p>
                        </>
                      )}
                      {["agent", "approval"].includes(n.kind) && (
                        <label>
                          {n.kind === "agent" ? "Instructions" : "Review question"}
                          <textarea
                            rows={n.kind === "agent" ? 6 : 3}
                            placeholder={
                              n.kind === "agent"
                                ? "Example: Turn the input into three bullet points."
                                : "What should the reviewer check?"
                            }
                            maxLength={4000}
                            value={n.text}
                            onChange={(e) => edit({ text: e.target.value })}
                          />
                        </label>
                      )}
                      {n.kind === "start" && eventMode && (
                        <>
                          <button
                            onClick={() =>
                              f.schedule.enabled
                                ? attempt(() => store.schedule(id, f.schedule.time, false))
                                : request("schedule")
                            }
                          >
                            {f.schedule.enabled ? "Disable listener" : "Enable listener"}
                          </button>
                          {f.schedule.problem && <p role="alert">{f.schedule.problem}</p>}
                        </>
                      )}
                      {n.kind === "start" && !eventMode && (
                        <Schedule key={f.id} schedule={f.schedule}>
                          <button
                            disabled={readOnly || startNode.locked}
                            onClick={() => ask("timing")}
                          >
                            Edit schedule
                          </button>
                          {f.schedule.rules ? (
                            <p>{describe(f.schedule)}</p>
                          ) : (
                            <>
                              <label>
                                Repeat
                                <select
                                  value={f.schedule.frequency || "daily"}
                                  onChange={(e) => editSchedule({ frequency: e.target.value })}
                                >
                                  <option value="hourly">Hourly</option>
                                  <option value="daily">Daily</option>
                                  <option value="weekly">Weekly</option>
                                  <option value="weekdays">Weekdays</option>
                                </select>
                              </label>
                              {f.schedule.frequency === "weekly" && (
                                <label>
                                  Day
                                  <select
                                    value={f.schedule.weekday ?? 1}
                                    onChange={(e) =>
                                      editSchedule({ weekday: Number(e.target.value) })
                                    }
                                  >
                                    {[
                                      "Sunday",
                                      "Monday",
                                      "Tuesday",
                                      "Wednesday",
                                      "Thursday",
                                      "Friday",
                                      "Saturday",
                                    ].map((d, i) => (
                                      <option key={i} value={i}>
                                        {d}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                              )}
                              <label>
                                {!f.schedule.frequency || f.schedule.frequency === "daily"
                                  ? "Daily time"
                                  : "Local time"}
                                <input
                                  type="time"
                                  value={f.schedule.time}
                                  onChange={(e) =>
                                    setFlow({
                                      ...f,
                                      schedule: { ...f.schedule, time: e.target.value },
                                    })
                                  }
                                />
                              </label>
                            </>
                          )}
                          {f.schedule.enabled ? (
                            <button
                              onClick={() =>
                                attempt(() => store.schedule(id, f.schedule.time, false))
                              }
                            >
                              Turn off schedule
                            </button>
                          ) : (
                            <button onClick={() => request("schedule")}>
                              {!f.schedule.rules &&
                              (!f.schedule.frequency || f.schedule.frequency === "daily")
                                ? "Enable daily"
                                : "Enable schedule"}
                            </button>
                          )}
                          <p style={{ marginTop: 8 }}>
                            Time zone ·{" "}
                            {f.schedule.zone || Intl.DateTimeFormat().resolvedOptions().timeZone}.
                            Keep Hermes open and awake. Missed runs are skipped. Editing pauses the
                            schedule.
                          </p>
                        </Schedule>
                      )}
                      {n.kind === "condition" && (
                        <>
                          <label>
                            Input test
                            <select
                              value={n.op}
                              onChange={(e) =>
                                edit({
                                  op: e.target.value,
                                  ...(e.target.value === "ai"
                                    ? { agent: n.agent || "default" }
                                    : {}),
                                })
                              }
                            >
                              <option value="ai">AI judgment</option>
                              <option value="fields">Answer fields</option>
                              <option value="contains">Contains</option>
                              <option value="equals">Equals</option>
                              <option value="starts">Starts with</option>
                              <option value="nonempty">Is not empty</option>
                            </select>
                          </label>
                          {n.op !== "nonempty" && (
                            <label>
                              Compare with
                              <input
                                value={n.text}
                                maxLength={500}
                                onChange={(e) => edit({ text: e.target.value })}
                              />
                            </label>
                          )}
                          <p>
                            {n.op === "fields"
                              ? "Example: score >= 80 and ready. Combine checks using and / or."
                              : n.op === "ai"
                                ? "The model decides which branch receives the input."
                                : "Checks text without case sensitivity."}{" "}
                            Connect both paths.
                          </p>
                        </>
                      )}
                      {!readOnly && <NextStep node={n} flow={f} append={append} />}
                      {f.edges.filter(([a]) => a === n.id).length > stepPorts(n, f).length && (
                        <p>
                          Multiple paths connected. Click the × on a connection to remove only that
                          path. Selecting a new destination here replaces this port’s paths.
                        </p>
                      )}
                      {stepPorts(n, f).map((p) => (
                        <label key={p}>
                          {portTitle(n.kind, p)}
                          <select
                            value={f.edges.find(([a, q]) => a === n.id && q === p)?.[2] || ""}
                            onChange={(e) => connect(n.id, p, e.target.value)}
                          >
                            <option value="">
                              {n.kind === "approval" && p === "no"
                                ? "Stop on rejection"
                                : "Not connected"}
                            </option>
                            {f.nodes.map((b, i) =>
                              b.id !== n.id && b.kind !== "start" ? (
                                <option key={b.id} value={b.id}>
                                  {i + 1}. {b.title}
                                </option>
                              ) : null,
                            )}
                          </select>
                        </label>
                      ))}
                      {n.kind !== "start" && (
                        <button
                          className="ghost danger"
                          onClick={() => {
                            setFlow({
                              ...f,
                              nodes: f.nodes.filter((b) => b.id !== sel),
                              edges: f.edges.filter(([a, p, b]) => a !== sel && b !== sel),
                            });
                            setLink(null);
                            pick(null);
                          }}
                        >
                          Remove step
                        </button>
                      )}
                    </fieldset>
                  )}
                  <hr />
                  <div className="wf-kicker">Workflow settings</div>
                  <label>
                    Workflow name
                    <input
                      maxLength={60}
                      disabled={locked}
                      value={f.name}
                      onChange={(e) => setFlow({ ...f, name: e.target.value }, "name")}
                    />
                  </label>
                  <button
                    disabled={locked}
                    className="danger ghost wf-tiny"
                    onClick={() => request("delete")}
                  >
                    Delete workflow
                  </button>
                </>
              )}
            </aside>
          )}
        </div>
        {confirm === "schedules" ? (
          <Dashboard
            store={store}
            close={() => ask(null)}
            open={(a, action) => {
              chooseFlow(a);
              jump({ id: a.id, action });
            }}
          />
        ) : confirm === "timing" ? (
          <ScheduleEditor
            key={f.id}
            flow={f}
            agents={agents}
            close={() => ask(null)}
            save={(s) => {
              if (!store.current(f.id)) {
                setFlow({
                  ...f,
                  nodes: f.nodes.map((n) =>
                    n.kind === "start" ? { ...n, trigger: "schedule" } : n,
                  ),
                  schedule: s,
                });
                ask(null);
              }
            }}
          />
        ) : confirm === "background" ? (
          <Background flow={f} store={store} relay={relay} close={() => ask(null)} />
        ) : confirm === "ai" ? (
          <Planner
            agents={agents}
            create={(draft) => attempt(() => chooseFlow(store.newFlow(() => draft)))}
            close={() => ask(null)}
          />
        ) : confirm === "sample" && sample ? (
          <Sample
            n={sample}
            initial={sample.initial}
            close={() => ask(null)}
            start={(text) => {
              ask(null);
              setTab("runs");
              setLink(null);
              viewPast("");
              attempt(() => store.testStep(f.id, sample.id, text));
            }}
          />
        ) : confirm === "practice" ? (
          <Practice
            close={() => ask(null)}
            create={(make) => attempt(() => chooseFlow(store.newFlow(make)))}
          />
        ) : ["templates", "check", "help"].includes(confirm) ? (
          <Sheet
            kind={confirm}
            flow={f}
            issues={issues}
            close={() => ask(null)}
            fix={(id) => {
              ask(null);

              showEditor();
              pick(id);
            }}
            create={(make) => attempt(() => chooseFlow(store.newFlow(make)))}
          />
        ) : (
          confirm && (
            <div className="wf-overlay">
              <div className="wf-dialog" role="dialog" aria-label="Confirm action">
                <h2>
                  {confirm === "delete"
                    ? "Delete workflow?"
                    : confirm === "schedule"
                      ? eventMode
                        ? "Listen for " + startNode.trigger + " · " + startNode.topic + "?"
                        : "Enable " + describe(f.schedule) + " schedule? Next: " + nextRun
                      : "Run " + f.name + "?"}
                </h2>
                {confirm === "delete" ? (
                  <p>
                    Remove this workflow and its schedule. Existing agent chats are not deleted.
                  </p>
                ) : (
                  <>
                    {confirm === "run" && (
                      <>
                        {hasAttempt(lastFull) && (
                          <p role="note">
                            This starts a new publishing run. It does not verify the previous post.
                            Check Threads before starting another one.
                          </p>
                        )}
                        {f.nodes.some((a) => a.kind === "agent") && (
                          <details>
                            <summary>Attach files to agents</summary>
                            <p>
                              These additions last for one run. Agents can retain files in chat.
                              Forward files also shares them with the selected downstream steps.
                              {f.nodes
                                .filter(
                                  (a) =>
                                    a.assets?.length ||
                                    a.manager ||
                                    Object.values(a.receive || {}).some((o) => o.files || o.images),
                                )
                                .map((a) => (
                                  <span key={a.id} style={{ display: "block" }}>
                                    {a.title}:{" "}
                                    {a.manager
                                      ? `Manager team: ${a.team.join(", ")} · up to ${a.maxCalls} calls`
                                      : [
                                          ...(a.assets?.map((v) => v.name) || []),
                                          ...Object.entries(a.receive || {})
                                            .filter(([, o]) => o.files || o.images)
                                            .map(
                                              ([k]) =>
                                                "Files from " +
                                                f.nodes.find((b) => b.id === k)?.title,
                                            ),
                                        ].join(", ")}
                                  </span>
                                ))}
                            </p>
                            {f.nodes
                              .filter((a) => a.kind === "agent" && !a.manager)
                              .map((a) => (
                                <label key={a.id}>
                                  Files for {a.title}
                                  <input
                                    type="file"
                                    multiple
                                    accept={accept}
                                    onChange={(e) =>
                                      setFiles({ ...files, [a.id]: Array.from(e.target.files) })
                                    }
                                  />
                                  <small>{files[a.id]?.map((x) => x.name).join(", ")}</small>
                                </label>
                              ))}
                          </details>
                        )}
                      </>
                    )}
                    <p>
                      {f.nodes
                        .filter((a) => a.kind === "agent")
                        .map((a) => a.agent)
                        .join(f.multi ? ", " : " → ") || "Local steps only"}
                    </p>
                    {f.nodes.some((a) => a.kind === "agent") ? (
                      <p>
                        {f.multi
                          ? "Independent agents start together in separate chats. A step with several inputs waits for all active branches. "
                          : "Each agent gets the previous result in a new chat. "}{" "}
                        Model credits may apply. Approval only pauses later steps.
                      </p>
                    ) : (
                      <p>
                        {f.nodes.some((a) => a.op === "ai")
                          ? "AI judgment uses a model with tools off. Credits may apply."
                          : "No agent calls."}
                      </p>
                    )}
                    {tools.length ? (
                      <div className="wf-note">
                        Tools enabled: {tools.join(", ")}. These steps can take real actions with
                        the agent’s permissions.
                      </div>
                    ) : f.nodes.some((a) => a.kind === "agent") ? (
                      <p>Agent tools are off.</p>
                    ) : null}
                    {f.nodes
                      .filter((a) => a.kind === "output" && a.target && a.target !== "local")
                      .map((a) => (
                        <div className="wf-note" key={a.id}>
                          {external(a)
                            ? "External delivery: " + a.target + " / " + a.topic
                            : "Hermes notification"}{" "}
                          · {a.message || "Incoming result"}
                        </div>
                      ))}
                    {confirm === "schedule" && (
                      <p>
                        {!eventMode && (
                          <>
                            Time zone:{" "}
                            {f.schedule.zone || Intl.DateTimeFormat().resolvedOptions().timeZone}.{" "}
                            {f.nodes.some((n) => n.tools) &&
                              "Tools are enabled. This can perform real actions, including publishing. "}
                          </>
                        )}
                        Runs without another start prompt while this computer is awake and Hermes Desktop
                        is open.
                      </p>
                    )}
                  </>
                )}
                <div className="wf-row">
                  <button onClick={() => ask(null)}>Cancel</button>
                  <span className="grow" />
                  <button className="hot" onClick={onConfirm}>
                    {confirm === "delete"
                      ? "Confirm delete"
                      : confirm === "schedule"
                        ? eventMode
                          ? "Enable listener"
                          : "Confirm schedule"
                        : "Start run"}
                  </button>
                </div>
              </div>
            </div>
          )
        )}
      </section>
    </AvatarKit.Provider>
  );
}
export default {
  id: "workflows",
  name: "Workflows",
  register(ctx) {
    let store,
      problem = "",
      serial = 0,
      disposed = false,
      release,
      timer,
      retry,
      lastStore,
      pending = false,
      views = 0;
    const listeners = new Set(),
      emit = () => {
        serial++;
        for (const cb of listeners) cb();
      };
    function Page() {
      useEffect(() => {
        views++;
        wake();
        return () => {
          views--;
          queueMicrotask(rest);
        };
      }, []);
      useSyncExternalStore(
        (cb) => {
          listeners.add(cb);
          return () => listeners.delete(cb);
        },
        () => serial,
      );
      return store ? (
        <Workspace store={store} />
      ) : (
        <div style={{ padding: 30 }}>{problem || "Opening Workflows…"}</div>
      );
    }
    const path = "/workflows";
    ctx.register({ id: "page", area: ROUTES_AREA, data: { path }, render: () => <Page /> });
    ctx.register({
      id: "nav",
      area: SIDEBAR_NAV_AREA,
      data: { path, label: "Workflows", codicon: "type-hierarchy" },
    });
    ctx.register({
      id: "open",
      area: PALETTE_AREA,
      data: {
        id: "workflows.open",
        label: "Open Workflows",
        keywords: ["agent", "canvas", "workflow"],
        run: () => host.navigate(path),
      },
    });
    function start() {
      if (disposed) return;
      const rev = ctx.storage.get("workspace-v1", null)?.revision;
      store =
        lastStore && rev === lastStore.state.revision && !lastStore.state.fault
          ? lastStore
          : createStore(
              ctx.storage,
              (...args) => dispatch(host, ...args),
              (r) => {
                if (r.status === "waiting")
                  ctx.os?.notify?.({
                    title: "Workflow approval needed",
                    body: "Open Workflows to review.",
                    activate: "/workflows",
                  });
                return host.notify({
                  kind: r.status === "failed" ? "error" : "info",
                  message: needsAttention(r.status)
                    ? `${r.flow.name}: ${statusText(r.status)} · ${failureStep(r)}: ${failureReason(r)}`.slice(
                        0,
                        280,
                      )
                    : `${r.flow.name}: ${r.status === "waiting" ? r.steps.at(-1)?.question || "Needs approval" : statusText(r.status)}`,
                });
              },
              relay,
            );
      emit();
      lastStore = store;
    }
    function rest() {
      if (
        !store ||
        views ||
        store.busy() ||
        store.state.runs.some((r) => r.status === "running" || r.status === "ready")
      )
        return;
      store = undefined;
      release?.();
      release = undefined;
      emit();
    }
    function fail(e) {
      if (disposed) return;
      problem = "Cannot open Workflows: " + e.message;
      emit();
    }
    function tick() {
      if (disposed) return;
      if (store) {
        store.tick(new Date()).then(rest, fail);
        return;
      }
      const workspace = ctx.storage.get("workspace-v1", null);
      if (
        views ||
        workspace?.runs?.some(
          (r) =>
            r.timer &&
            (r.status === "running" ||
              r.status === "ready" ||
              ((r.status === "waiting" || r.status === "paused") &&
                (r.flow.schedule.duration ||
                  (r.status === "waiting" && r.flow.schedule.approvalMinutes)))),
        ) ||
        workspace?.flows?.some(
          (f) =>
            (f.schedule.enabled && (f.schedule.event || f.schedule.rules)) ||
            due(f.schedule, new Date()),
        )
      )
        wake();
    }
    // The SDK may load in secondary windows. Only a mounted editor or due run owns the lock.
    function wake() {
      if (disposed || pending || store) return;
      if (!navigator.locks) {
        fail(Error("No exclusive workflow lock available."));
        return;
      }
      clearTimeout(retry);
      pending = true;
      navigator.locks
        .request("hermes-workflows-v1", { ifAvailable: true }, async (lock) => {
          if (disposed) return;
          if (!lock) {
            if (views) {
              problem = "Workflows is open in another window. Waiting for it to finish…";
              emit();
              retry = setTimeout(wake, 1100);
            }
            return;
          }
          const wait = new Promise((r) => {
            release = r;
          });
          problem = "";
          start();
          tick();
          await wait;
        })
        .catch(fail)
        .finally(() => {
          pending = false;
          if (!disposed && views && !store && !problem) wake();
        });
    }
    timer = setInterval(tick, 15000);
    tick();
    ctx.onDispose(() => {
      disposed = true;
      clearInterval(timer);
      clearTimeout(retry);
      try {
        store?.dispose();
      } finally {
        release?.();
      }
    });
  },
};

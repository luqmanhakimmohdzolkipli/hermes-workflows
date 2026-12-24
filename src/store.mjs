import { canRecheck, readbackGraph, publication } from "./publication.mjs";
import { coordinate } from "./manager.mjs";
import { checkpoint } from "./checkpoint.mjs";
import { collect, routed, incoming as settledInputs } from "./media.mjs";
import { begin, advance, decide, stop, uid, validate, due, events, external } from "./engine.mjs";
export const labels = {
  start: "Trigger",
  agent: "Agent",
  approval: "Approval",
  condition: "Condition",
  output: "Output",
};
export const node = (kind, x, y, opts = {}) => ({
  id: uid(),
  kind,
  x,
  y,
  title: labels[kind],
  text: "",
  ...(kind === "agent"
    ? { tools: true }
    : kind === "condition"
      ? { op: "ai", agent: "default" }
      : kind === "approval"
        ? { rejectStops: true }
        : kind === "output"
          ? { target: "notify" }
          : kind === "start"
            ? { trigger: "manual" }
            : {}),
  ...opts,
});
const schedule = () => ({ time: "09:00", enabled: false });
export function blank() {
  return {
    name: "Untitled workflow",
    id: uid(),
    schedule: schedule(),
    nodes: [node("start", 70, 30)],
    edges: [],
  };
}
const angleTask =
  "Suggest one practical way a small business can try AI for the first time. One sentence only.";
export function starter() {
  const f = blank();
  f.name = "Draft review";
  f.nodes = [
    node("start", 34, 22),
    node("agent", 34, 161, {
      title: "Find an angle",
      agent: "", tools: false,
      text: angleTask + " Do not publish or send anything.",
    }),
    node("agent", 327, 300, {
      title: "Write a draft",
      agent: "", tools: false,
      text: "Write one short draft based on the supplied angle. Return only the draft. Do not publish or send anything.",
    }),
    node("approval", 327, 439, { title: "Review draft", text: "Keep this draft? Reject to stop." }),
    node("output", 34, 578, { title: "Final copy", target: "local" }),
  ];
  f.edges = f.nodes.slice(1).map((n, i) => [f.nodes[i].id, i === 3 ? "yes" : "next", n.id]);
  return f;
}
export const active = (r) => r && ["ready", "running", "waiting", "paused"].includes(r.status);
const KEY = "workspace-v1";
import { stampKey, zoneDate } from "./schedule.mjs";
import { nextOccurrence } from "./engine.mjs";
import {
  admit,
  usageGuard,
  reserve,
  researchGraph,
  checkPolicy,
  ledger,
  nextSlot,
  finish,
  logSlot,
} from "./timers.mjs";
export function createStore(storage, execute, notify = () => {}, io = {}) {
  const state = storage.get(KEY, null) || {
    version: 1,
    flows: [starter()],
    runs: [],
    revision: null,
  };
  if (
    state.version !== 1 ||
    !Array.isArray(state.flows) ||
    !state.flows.length ||
    !Array.isArray(state.runs)
  )
    throw Error("Unknown workflow data. Not overwritten.");
  let revision = state.revision,
    dead = false,
    serial = 0;
  const listeners = new Set(),
    uploads = new Map(),
    controllers = new Map(),
    workers = new Map();
  const emit = () => {
    serial++;
    for (const l of listeners) l();
  };
  const flow = (id) => state.flows.find((f) => f.id === id);
  const current = (id) => state.runs.find((r) => r.flow.id === id && active(r));
  function save() {
    if (dead) throw Error("Workspace locked. Reload the desktop plugin.");
    try {
      if ((storage.get(KEY, null)?.revision ?? null) !== revision)
        throw Error("Changed in another window. Reload Workflows.");
      while (state.runs.length > 16 || JSON.stringify(state).length > 1800000) {
        const i = state.runs.findLastIndex((r, i) => i > 0 && !active(r));
        if (i < 0) throw Error("Workflow storage full. Shorten your inputs.");
        state.runs.splice(i, 1);
      }
      state.revision = uid();
      storage.set(KEY, state);
      if (storage.get(KEY, null)?.revision !== state.revision)
        throw Error("Workflow storage failed. Check free space.");
      revision = state.revision;
    } catch (e) {
      dead = true;
      state.fault = e.message;
      throw e;
    } finally {
      emit();
    }
  }
  function checkOwner(id) {
    if (state.backgroundHolds?.[id])
      throw Error("Background has this workflow. Disable its copy and return control first.");
  }
  function idle(id) {
    checkOwner(id);
    if (current(id)) throw Error("This workflow has an active run.");
  }
  function insert(f) {
    state.flows.push(f);
    save();
    return f;
  }
  const editLog = new Map();
  function log(id) {
    if (!editLog.has(id)) editLog.set(id, { past: [], future: [] });
    return editLog.get(id);
  }
  function replay(id, back) {
    idle(id);
    const l = log(id),
      queue = back ? l.past : l.future,
      dest = back ? l.future : l.past;
    if (!queue.length) return;
    const f = flow(id),
      snap = queue.pop();
    dest.push(structuredClone(f));
    l.group = null;
    state.flows[state.flows.indexOf(f)] = {
      ...snap,
      schedule: { ...snap.schedule, last: f.schedule.last, enabled: false },
    };
    save();
  }
  function update(f, group) {
    idle(f.id);
    const i = state.flows.findIndex((a) => a.id === f.id);
    if (i < 0) throw Error("Workflow not found");
    const h = log(f.id),
      now = Date.now();
    if (!group || h.group !== group || now - h.last > 850) {
      h.past.push(structuredClone(state.flows[i]));
      if (h.past.length > 50) h.past.shift();
    }
    h.last = now;
    h.group = group;
    h.future = [];
    state.flows[i] = { ...f, schedule: { ...f.schedule, enabled: false } };
    save();
  }
  function enable(id, time, enabled) {
    if (enabled) idle(id);
    const f = flow(id);
    if (enabled) {
      validate(f);
      checkPolicy(f);
      const t = state.timers?.[id];
      if (f.schedule.rules && t) {
        const s = f.schedule;
        if (s.maxRuns && t.total >= s.maxRuns)
          throw Error("Total run limit reached. Increase the limit before enabling.");
        if (s.usd && t.date === zoneDate(new Date(), s) && (t.noCost || t.usd >= s.usd))
          throw Error("Daily budget reached or missing usage.");
      }
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error("Choose a valid time.");
    }
    if (enabled && events.includes(f.nodes.find((n) => n.kind === "start")?.trigger))
      throw Error("Enable the event listener on the trigger.");
    if (enabled)
      f.nodes = f.nodes.map((n) => (n.kind === "start" ? { ...n, trigger: "schedule" } : n));
    f.schedule = { ...f.schedule, time, enabled, event: false };
    if (f.schedule.rules) {
      const t = ledger(state, id);
      t.queue = [];
      t.cursor = null;
      if (enabled) {
        f.schedule.problem = "";
        t.failures = 0;
      }
    }
    save();
  }
  const polling = new Set();
  async function arm(id) {
    idle(id);
    const f = flow(id);
    validate(f);
    const n = f.nodes.find((n) => n.kind === "start");
    if (!events.includes(n.trigger)) return enable(id, f.schedule.time, true);
    if (f.nodes.some((a) => a.kind === "agent" && a.tools))
      throw Error("Turn off agent tools for external triggers.");
    if (!io.read) throw Error("Event bridge is unavailable.");
    const head = await io.read(n.trigger, n.topic, "latest");
    if (head.cursor == null || dead || flow(id) !== f || current(id))
      throw Error("Cannot enable this trigger. Check the connection or retry after editing.");
    f.schedule = {
      ...f.schedule,
      enabled: true,
      event: true,
      cursor: String(head.cursor),
      problem: "",
    };
    save();
  }
  async function receive(f) {
    if (polling.has(f.id) || current(f.id)) return;
    const s = f.schedule,
      n = f.nodes.find((a) => a.kind === "start");
    polling.add(f.id);
    const fresh = () => !dead && flow(f.id) === f && f.schedule === s && s.enabled;
    try {
      const result = await io.read(n.trigger, n.topic, s.cursor);
      if (!fresh() || current(f.id)) return;
      const event = result.events[0];
      if (!event) {
        if (s.problem) {
          s.problem = "";
          save();
        }
        return;
      }
      if (
        event.topic !== n.topic ||
        event.id == null ||
        String(event.id) === String(s.cursor) ||
        typeof event.text !== "string" ||
        event.text.length > 16000
      )
        throw Error("Event not accepted.");
      const r = begin(f, n.trigger);
      r.eventId = String(event.id);
      r.flow.nodes.find((a) => a.kind === "start").text = event.text;
      s.cursor = r.eventId;
      s.problem = "";
      state.runs.unshift(r);
      save();
      await drive(r);
    } catch (e) {
      if (fresh() && !s.problem) {
        s.problem = "Event unavailable. Check the bridge or source.";
        save();
      }
    } finally {
      polling.delete(f.id);
    }
  }
  async function drive(r) {
    const c = new AbortController();
    controllers.set(r.id, c);
    const invoke = usageGuard(
      r,
      r.timer ? ledger(state, r.flow.id) : null,
      save,
      async (r, n, x, s, save, signal) => {
        const budget = r.flow.budget;
        if (budget) {
          if ((r.charges || 0) >= budget.calls) throw Error("Call budget exhausted");
          if (
            budget.usd > 0 &&
            (r.missingCost || (r.reportedCost || 0) + (r.previousCost || 0) >= budget.usd)
          )
            throw Error("USD budget reached or cost unavailable.");
          s.charged = true;
          r.charges = (r.charges || 0) + 1;
          save();
        }
        try {
          return await execute(r, n, x, s, save, signal);
        } finally {
          if (budget) {
            if (Number.isFinite(s.cost)) r.reportedCost = (r.reportedCost || 0) + s.cost;
            else r.missingCost = true;
          }
        }
      },
    );
    try {
      await advance(
        r,
        async (n, x, s) => {
          const bulk = n.kind === "agent" && (n.assets?.length || n.receive) && r.origin !== "test";
          const files = bulk ? await collect(r, n, uploads.get(r.id)) : uploads.get(r.id)?.[n.id];
          if (c.signal.aborted || r.status !== "running") throw Error("Stopped");
          if (r.fileTargets?.includes(n.id) && !files)
            throw Error("Run attachments expired after reload. Start again with the files.");
          if (files?.length)
            Object.defineProperty(s, "attachments", { value: files, configurable: true });
          try {
            const worker = new AbortController();
            workers.set(s, worker);
            const signal = AbortSignal.any([c.signal, worker.signal]);
            if (n.id === "publish") {
              await reserve(state, r, n, s, save);
              if (signal.aborted) throw Error("Cancelled");
            }
            return await Promise.race([
              n.manager
                ? coordinate(r, n, x, s, invoke, save, signal)
                : (async () => {
                    const limit = r.timer && n.tools === false ? r.flow.schedule.retries || 0 : 0;
                    for (let i = 0; ; i++) {
                      try {
                        return await invoke(r, n, x, s, save, signal);
                      } catch (e) {
                        if (
                          i >= limit ||
                          signal.aborted ||
                          s.session ||
                          s.submitting ||
                          s.confirmed ||
                          !/(network unavailable|econnrefused|temporarily unavailable)/i.test(
                            e.message,
                          )
                        )
                          throw e;
                        s.safeRetries = i + 1;
                        save();
                      }
                    }
                  })(),
              new Promise((_, reject) =>
                signal.addEventListener("abort", () => reject(Error("Cancelled")), { once: true }),
              ),
            ]);
          } finally {
            workers.delete(s);
            delete s.attachments;
          }
        },
        save,
        io.deliver ? (job) => io.deliver(job, c.signal) : undefined,
      );
    } finally {
      if (["failed", "published_warning", "unknown"].includes(r.status) || dead) c.abort();
      if (controllers.get(r.id) === c) controllers.delete(r.id);
      if (!active(r)) uploads.delete(r.id);
    }
    if (!dead && r.timer) {
      finish(state, flow(r.flow.id), r, r.timer.started + Math.max(0, Date.now() - r.started));
      save();
    }
    if (!dead) notify(r);
  }
  async function run(id, origin = "manual", day, input, files = {}, stamp, timer) {
    idle(id);
    const f = flow(id);
    const r = begin(timer?.research ? researchGraph(f) : f, origin);
    if (timer) r.timer = timer;
    // Never forward a hidden legacy brief from the trigger.
    if (origin === "manual" && input === undefined) input = "";
    if (input !== undefined) {
      if (origin !== "manual" || typeof input !== "string" || input.length > 4000)
        throw Error("Use up to 4,000 characters for manual input.");
      r.flow.nodes.find((n) => n.kind === "start").text = input;
    }
    if (day && stamp) r.flow.nodes.find((n) => n.kind === "start").text = stamp;
    if (Object.keys(files).length) {
      r.fileTargets = Object.keys(files);
      if (
        origin !== "manual" ||
        r.fileTargets.some((k) => !f.nodes.some((a) => a.id === k && a.kind === "agent"))
      )
        throw Error("Files require a manual run and an agent.");
      uploads.set(r.id, files);
    }
    if (day) f.schedule.last = day;
    state.runs.unshift(r);
    save();
    await drive(r);
    return r;
  }
  function inputs(id, nodeId) {
    const f = flow(id);
    const incoming = f.edges.filter((e) => e[2] === nodeId);
    if (f.multi && incoming.length > 1) {
      // A join belongs to a single execution, never a patchwork of step tests.
      const previous = state.runs.find((r) => r.flow.id === id && r.origin !== "test");
      const joined = previous?.steps.find((s) => s.node === nodeId);
      if (
        !joined ||
        !["done", "approved"].includes(joined.status) ||
        JSON.stringify(previous.flow.edges) !== JSON.stringify(f.edges)
      )
        return { reason: "Run the connected branches together before testing this step." };
      const receiver = f.nodes.find((n) => n.id === nodeId);
      if (receiver?.receive) {
        const { input, fields } = routed(receiver, settledInputs(previous, receiver));
        return { text: input, fields };
      }
      const fields = {};
      for (const [src, p] of incoming) {
        const step = previous.steps.find((s) => s.node === src);
        if (step?.port === p && ["done", "approved"].includes(step.status))
          Object.assign(fields, step.context || {});
      }
      return { text: joined.input, fields };
    }
    const parts = [],
      fields = {};
    for (const [src, p] of incoming) {
      const node = f.nodes.find((n) => n.id === src);
      const step = state.runs
        .filter((r) => r.flow.id === id)
        .map((r) => r.steps.findLast((s) => s.node === src))
        .find(Boolean);
      if (!step && node?.kind === "start" && !events.includes(node.trigger)) {
        parts.push("");
        continue;
      }
      if (!step || !["done", "approved"].includes(step.status) || (step.port && step.port !== p))
        return {
          reason:
            "Run " + (node?.title || "the previous step") + " successfully on this path first.",
        };
      const receiver = f.nodes.find((n) => n.id === nodeId);
      if (receiver?.receive) {
        const { input, fields } = routed(receiver, [step]);
        return { text: input, fields };
      }
      parts.push(step.output || "");
      Object.assign(fields, step.context || step.fields || {});
    }
    if (!parts.length) return { reason: "Connect an input first." };
    return {
      text:
        parts.length === 1 ? parts[0] : parts.map((s, i) => `Input ${i + 1}:\n\n${s}`).join("\n\n"),
      fields,
    };
  }
  async function testStep(id, nodeId, input) {
    idle(id);
    const f = flow(id),
      step = f?.nodes.find((n) => n.id === nodeId);
    if (
      !step ||
      step.manager ||
      !["condition", "output", "agent"].includes(step.kind) ||
      (step.kind === "agent" && (!step.agent || !step.text?.trim()))
    )
      throw Error("Choose an agent and enter a task first.");
    if (typeof input !== "string" || input.length > 4000)
      throw Error("Use up to 4,000 characters of sample input.");
    if (external(step)) {
      if (f.nodes.some((v) => v.kind === "approval"))
        throw Error("Run the full workflow so the reviewer can approve the delivery.");
      const required = inputs(id, nodeId);
      if (required.reason || input !== required.text)
        throw Error("Use the actual upstream result for external delivery.");
    }
    const src = node("start", 0, 0, { text: input, title: "Test input" }),
      end = node("output", 716, 0, { title: "Test result", target: "local" });
    const r = begin(
      {
        name: (f.name || "Untitled") + " · " + (step.title || "Agent"),
        id,
        board: 1,
        schedule: schedule(),
        nodes: [
          src,
          { ...step, x: 400, y: 0, tools: false, requireNoTools: true },
          ...(step.kind === "output" ? [] : [end]),
        ],
        edges: [
          [src.id, "next", step.id],
          ...(step.kind === "output"
            ? []
            : step.kind === "condition"
              ? [
                  [step.id, "yes", end.id],
                  [step.id, "no", end.id],
                ]
              : [[step.id, "next", end.id]]),
        ],
      },
      "test",
    );
    const previous = inputs(id, nodeId);
    if (!previous.reason && previous.text === input) r.fields = previous.fields;
    if (step.op === "fields" || step.message?.includes("{{") || step.text?.includes("{{")) {
      try {
        const obj = JSON.parse(input);
        if (obj && typeof obj === "object" && !Array.isArray(obj))
          r.fields = Object.fromEntries(
            Object.entries(obj).filter(
              ([k]) => /^[a-zA-Z][a-zA-Z0-9_]*$/.test(k) && k !== "constructor",
            ),
          );
      } catch {
        if (step.op === "fields") throw Error("Enter a JSON object with the fields to test.");
      }
    }
    state.runs.unshift(r);
    save();
    await drive(r);
    return r;
  }
  async function retryVerification(id) {
    const source = state.runs.find((r) => r.id === id);
    if (!source || !canRecheck(source)) throw Error("No confirmed post eligible for verification.");
    checkOwner(source.flow.id);
    if (current(source.flow.id)) throw Error("Another run is active.");
    if (state.runs.find((r) => r.flow.id === source.flow.id && r.origin !== "test")?.id !== id)
      throw Error("Use the latest run for verification.");
    const next = begin(readbackGraph(source), "verification");
    next.parent = id;
    next.postProof = publication(source);
    state.runs.unshift(next);
    save();
    await drive(next);
    return next;
  }
  async function replayStep(id, node, options) {
    const source = state.runs.find((r) => r.id === id);
    checkOwner(source.flow.id);
    const running = current(source.flow.id);
    if (running && running !== source) throw Error("Another run is active");
    const next = checkpoint(source, node, options);
    if (source.fileTargets?.length && !uploads.has(id))
      throw Error("Reattach temporary files in a fresh run.");
    if (active(source)) stop(source, "superseded");
    if (uploads.has(id)) {
      uploads.set(next.id, uploads.get(id));
      uploads.delete(id);
    }
    state.runs.unshift(next);
    save();
    await drive(next);
    return next;
  }
  function verifyDeadline(r) {
    if (r?.timer && r.status === "waiting") {
      const s = r.flow.schedule;
      if (
        (s.approvalMinutes &&
          Date.now() - (r.timer.wallWait ?? r.timer.waiting) >= s.approvalMinutes * 60000) ||
        (s.duration && Date.now() - r.started >= s.duration * 60000)
      ) {
        stop(r, "failed", "Approval expired.");
        finish(state, flow(r.flow.id), r, Date.now());
        save();
        notify(r);
        throw Error("Approval expired. No action taken.");
      }
      delete r.timer.waiting;
      delete r.timer.wallWait;
    }
  }
  async function review(id, yes, note, edited) {
    const r = state.runs.find((r) => r.id === id);
    if (edited !== undefined) {
      if (
        !yes ||
        r.status !== "waiting" ||
        typeof edited !== "string" ||
        !edited.trim() ||
        edited.length > 16000
      )
        throw Error("Enter a nonempty result up to 16,000 characters.");
      r.value = edited;
      r.steps.at(-1).edited = true;
    }
    verifyDeadline(r);
    decide(r, yes, note);
    save();
    if (r.at) await drive(r);
    else {
      uploads.delete(id);
      if (r.timer) {
        finish(state, flow(r.flow.id), r, Date.now());
        save();
      }
    }
  }
  function cancel(id) {
    const r = state.runs.find((r) => r.id === id);
    if (!active(r)) return;
    stop(r);
    finish(state, flow(r.flow.id), r, Date.now());
    controllers.get(id)?.abort();
    uploads.delete(id);
    save();
  }
  async function tick(now, online = globalThis.navigator?.onLine !== false) {
    if (dead) return;
    await Promise.all(
      state.flows.map(async (f) => {
        if (f.schedule.enabled && f.schedule.event) return receive(f);
        const s = f.schedule;
        if (s.rules && !s.event) {
          const prior = current(f.id),
            a = prior?.timer;
          if (
            a &&
            prior.flow.schedule.duration &&
            +now - a.started >= prior.flow.schedule.duration * 60000
          ) {
            stop(prior, "failed", "Maximum duration reached. Check any external actions.");
            controllers.get(prior.id)?.abort();
            finish(state, f, prior, now);
            save();
            notify(prior);
            return;
          }
          if (
            a &&
            prior.status === "waiting" &&
            prior.flow.schedule.approvalMinutes &&
            +now - a.waiting >= prior.flow.schedule.approvalMinutes * 60000
          ) {
            stop(prior, "failed", "Approval expired. No decision was submitted.");
            finish(state, f, prior, now);
            save();
            notify(prior);
            return;
          }
          if (!s.enabled) return;
          const t = ledger(state, f.id),
            before = t.cursor;
          let job;
          try {
            checkPolicy(f);
            job = nextSlot(f, t, now, prior, online, due);
          } catch (e) {
            s.problem = e.message;
            s.enabled = false;
            save();
            return;
          }
          if (!job) {
            if (before !== t.cursor) save();
            return;
          }
          if (!admit(f, t, job, now)) {
            save();
            return;
          }
          logSlot(t, now, "started", job.slot, job.research ? "Research only" : "Scheduled");
          const note = f.nodes.find((n) => n.kind === "start").text
            ? undefined
            : `Scheduled for ${job.slot} in ${s.zone || Intl.DateTimeFormat().resolvedOptions().timeZone}. Actual run: ${now.toISOString()}`;
          await run(f.id, "schedule", job.slot, undefined, {}, note, { ...job, started: +now });
          return;
        }
        const day = due(f.schedule, now);
        if (!day) return;
        if (current(f.id)) {
          f.schedule.last = day;
          save();
          return;
        }
        let stamp;
        if (!f.nodes.find((v) => v.kind === "start").text) {
          const fmt = new Intl.DateTimeFormat("en-US", {
            timeZoneName: "longOffset",
            weekday: "long",
            hour: "2-digit",
            hourCycle: "h23",
            minute: "2-digit",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          });
          const p = Object.fromEntries(fmt.formatToParts(now).map((t) => [t.type, t.value]));
          stamp = `Run time: ${now.toISOString()}\nLocal time of this run: ${p.weekday}, ${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} in ${fmt.resolvedOptions().timeZone} (${p.timeZoneName}). Read dates such as today on this clock.`;
        }
        await run(f.id, f.schedule.frequency || "daily", day, undefined, {}, stamp);
      }),
    );
  }
  let recovered = false;
  for (const r of state.runs)
    if (["running", "ready"].includes(r.status)) {
      stop(
        r,
        "interrupted",
        "Desktop closed or reloaded. Inspect the agent chat before a new run.",
      );
      finish(state, flow(r.flow.id), r, Date.now());
      recovered = true;
    }
  if (recovered || !revision) save();
  return {
    state,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    snapshot: () => serial,
    flow,
    current,
    update,
    undo: (id) => replay(id, true),
    redo: (id) => replay(id, false),
    canUndo: (id) => !!log(id).past.length,
    canRedo: (id) => !!log(id).future.length,
    run,
    testStep,
    async answer(id, text) {
      const r = state.runs.find((r) => r.id === id);
      if (!r?.managerQuestion || r.status !== "waiting" || !text?.trim())
        throw Error("Enter a reply to the manager.");
      const step = r.steps.find((s) => s.node === r.at && s.status === "question");
      verifyDeadline(r);
      (r.managerLogs ??= {})[step.node] = [
        ...step.teamLog,
        { task: "Human decision", output: text.slice(0, 1500) },
      ];
      r.steps.splice(r.steps.indexOf(step), 1);
      r.value = step.input;
      r.fields = step.prior;
      r.status = "ready";
      delete r.managerQuestion;
      save();
      return drive(r);
    },
    replayStep,
    retryVerification,
    review,
    pause(id) {
      const r = state.runs.find((x) => x.id === id);
      if (r?.status === "running") {
        r.pauseRequested = true;
        save();
      }
    },
    resume(id) {
      const r = state.runs.find((x) => x.id === id);
      if (r?.status !== "paused") throw Error("Not paused");
      if (r.steps.some((s) => s.status === "stopped"))
        throw Error("Retry the stopped agent first.");
      r.status = "ready";
      delete r.pauseRequested;
      save();
      return drive(r);
    },
    stopAgent(id, node) {
      const r = state.runs.find((x) => x.id === id);
      const s = r?.steps.find((x) => x.node === node && x.status === "running");
      if (!workers.has(s)) return;
      r.pauseRequested = true;
      s.cancelRequested = true;
      workers.get(s).abort();
      save();
    },
    cancel,
    holdBackground(id) {
      idle(id);
      if (!flow(id) || flow(id).schedule.enabled) throw Error("Disable desktop scheduling first.");
      (state.backgroundHolds ??= {})[id] = true;
      save();
    },
    releaseBackground(id, data) {
      if (
        !data ||
        !Array.isArray(data.flows) ||
        !Array.isArray(data.runs) ||
        !Array.isArray(data.publications) ||
        data.publications.some((h) => typeof h !== "string" || !/^[0-9a-f]{64}$/.test(h)) ||
        data.flows.some((f) => f.id === id && f.schedule.enabled) ||
        data.runs.some((r) => r.flow.id === id && active(r))
      )
        throw Error("Disable and stop background work first.");
      state.publications = [...new Set([...(state.publications || []), ...data.publications])];
      delete state.backgroundHolds[id];
      save();
    },
    schedule: enable,
    skipNext(id, now = new Date()) {
      const f = flow(id),
        s = f.schedule;
      if (!s.enabled || s.event) throw Error("Not scheduled.");
      const next = nextOccurrence(s, now);
      if (!next) throw Error("No next run.");
      const key = stampKey(next, s);
      if (s.skip && s.skip > stampKey(now, s)) throw Error("Next run already skipped.");
      s.skip = key;
      logSlot(ledger(state, id), now, "skipped", key, "Skipped by owner");
      save();
    },
    arm,
    inputs,
    busy: () => polling.size > 0,
    tick,
    newFlow: (create = blank) => insert(create()),
    copy: (id) =>
      insert({
        ...structuredClone(flow(id)),
        name: flow(id).name + " copy",
        id: uid(),
        schedule: schedule(),
      }),
    remove: (id) => {
      idle(id);
      editLog.delete(id);
      if (state.timers) delete state.timers[id];
      state.flows = state.flows.filter((f) => f.id !== id);
      if (!state.flows.length) state.flows.push(blank());
      save();
    },
    dispose() {
      for (const [id] of controllers) cancel(id);
      dead = true;
      listeners.clear();
    },
  };
}

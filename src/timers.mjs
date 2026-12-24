import { preview, stampKey, zoneDate, validateSchedule } from "./schedule.mjs";
const minute = 60000;
export const ledger = (state, id) =>
  ((state.timers ??= {})[id] ??= { queue: [], log: [], failures: 0 });
export function logSlot(t, now, status, slot, reason) {
  t.log.unshift({ at: +now, status, slot, reason });
  t.log.length = Math.min(t.log.length, 60);
}
export function inert(f) {
  return !f.nodes.some(
    (n) =>
      (n.kind === "agent" && (n.tools !== false || n.manager)) ||
      (n.kind === "output" && n.target !== "local"),
  );
}
export function checkPolicy(f) {
  const s = f.schedule;
  validateSchedule(s);
  if (!s.rules) return;
  if (s.usd != null && (!Number.isFinite(s.usd) || s.usd < 0 || s.usd > 100000))
    throw Error("Check daily USD limit.");
  if (s.rules.some((r) => r.research) && !threadsFlow(f))
    throw Error("Research mode requires the Threads workflow.");
  if (
    !inert(f) &&
    (s.missed === "latest" || s.overlap === "queue" || s.overlap === "wait" || s.offline === "wait")
  )
    throw Error("Use Skip for delayed runs with tools, teams or non-local output.");
  for (const [key, max] of Object.entries({
    retries: 3,
    failures: 100,
    approvalMinutes: 525600,
    maxDay: 1440,
    maxWeek: 10080,
    maxRuns: 1000000,
    cooldown: 525600,
    tokens: 100000000,
    duration: 10080,
  }))
    if (s[key] != null && (!Number.isInteger(s[key]) || s[key] < 0 || s[key] > max))
      throw Error("Check " + key + " (0 to " + max + ").");
}
export function nextSlot(f, t, now, active, online, due) {
  const s = f.schedule;
  const cursor = Math.floor(+now / minute) * minute;
  if (t.cursor > cursor || (t.cursor === cursor && !t.queue.length)) return;
  const prev = t.cursor;
  t.cursor = cursor;
  const slot = due(s, now);
  let work = slot ? { slot, at: cursor } : null;
  if (prev != null && prev + minute < cursor) {
    const from = Math.max(prev, cursor - 1441 * minute);
    const missing = preview(s, new Date(from), 1440, Date.parse(zoneDate(now, s))).filter(
      (x) => +x < cursor,
    );
    if (missing.length) {
      const last = missing.at(-1),
        stamp = stampKey(last, s);
      const catchUp = !work && s.missed === "latest" && inert(f);
      if (catchUp) work = { slot: stamp, at: +last };
      logSlot(
        t,
        now,
        catchUp ? "catch-up" : "skipped",
        stamp,
        `${missing.length} missed in the last 24 hours. ${catchUp ? "Latest only." : "Skipped."}`,
      );
    } else if (prev < from)
      logSlot(t, now, "skipped", "Earlier dates", "Offline more than a day; older times skipped.");
  }
  const queue = t.queue;
  if (work) {
    s.last = work.slot;
    const why = active
      ? "Already running"
      : !online
        ? "Offline"
        : queue.length
          ? "Waiting in queue"
          : "";
    if (!why) return work;
    const policy = !online ? s.offline : s.overlap;
    if (!inert(f) || !["wait", "queue"].includes(policy) || queue.length >= 24) {
      logSlot(t, now, "skipped", work.slot, why);
    } else {
      if (policy === "wait" && queue.length) {
        for (const q of queue) logSlot(t, now, "skipped", q.slot, "Replaced by newer slot");
        queue.length = 0;
      }
      queue.push(work);
      logSlot(t, now, "queued", work.slot, why);
    }
  }
  if (!inert(f)) queue.length = 0;
  while (queue.length && +now - queue[0].at > 86400000)
    logSlot(t, now, "skipped", queue.shift().slot, "Queue expired");
  if (!active && online && queue.length) return queue.shift();
}
export function finish(state, f, r, now) {
  if (!r.timer || r.timer.final || !f) return;
  const t = ledger(state, f.id);
  if (r.status === "waiting") {
    r.timer.waiting ??= +now;
    r.timer.wallWait ??= Date.now();
    return;
  }
  delete r.timer.waiting;
  if (["running", "paused", "ready"].includes(r.status)) return;
  r.timer.final = true;
  logSlot(t, now, r.status, r.timer.slot, r.error?.slice(0, 180));
  if (r.status === "done") t.failures = 0;
  else if (["failed", "unknown", "interrupted", "published_warning"].includes(r.status))
    t.failures++;
  const s = f.schedule;
  if (s.usd && t.blockedCost) {
    s.enabled = false;
    s.problem = "Daily budget reached or usage unavailable.";
    t.queue = [];
    return;
  }
  if (
    ["unknown", "published_warning", "interrupted"].includes(r.status) ||
    (r.status !== "done" && !inert(f)) ||
    (s.failures && t.failures >= s.failures)
  ) {
    s.enabled = false;
    t.queue = [];
    s.problem =
      "Schedule paused. " +
      (r.status === "failed"
        ? t.failures + " consecutive failures."
        : "Check the previous run before resuming.");
  }
}
import { threadsFlow } from "./publication.mjs";
import { match } from "./schedule.mjs";
export function admit(f, t, job, now) {
  const s = f.schedule;
  const date = zoneDate(now, s),
    mid = Date.parse(date),
    week = mid - ((new Date(mid).getUTCDay() + 6) % 7) * 86400000;
  if (t.date !== date) {
    t.date = date;
    t.today = 0;
    t.usd = 0;
    t.noCost = false;
    t.blockedCost = false;
  }
  if (t.week !== week) {
    t.week = week;
    t.weekly = 0;
  }
  let reason =
    s.maxRuns && t.total >= s.maxRuns
      ? "Total limit"
      : s.maxDay && t.today >= s.maxDay
        ? "Daily limit"
        : s.maxWeek && t.weekly >= s.maxWeek
          ? "Weekly limit"
          : s.cooldown && +now - t.started < s.cooldown * minute
            ? "Cooldown"
            : s.usd && (t.noCost || t.usd >= s.usd)
              ? "Daily budget or missing usage"
              : "";
  if (reason) {
    logSlot(t, now, "skipped", job.slot, reason);
    return false;
  }
  if (threadsFlow(f)) {
    const hits = s.rules.filter(
      (r) => r.active && match({ ...s, last: null, rules: [r] }, new Date(job.at)),
    );
    if (!hits.length) throw Error("Schedule changed.");
    job.research = hits.some((r) => r.research);
  }
  t.total = (t.total || 0) + 1;
  t.today++;
  t.weekly++;
  t.started = +now;
  if (
    s.rules
      .filter((r) => r.active)
      .every((r) => r.unit === "once" && r.start + "T" + r.time <= job.slot) &&
    !t.queue.length
  ) {
    s.enabled = false;
    s.problem = "One-time schedule finished.";
  }
  if (s.maxRuns && t.total >= s.maxRuns) {
    s.enabled = false;
    s.problem = "Total run limit reached.";
    t.queue = [];
  }
  return true;
}
export function researchGraph(f) {
  if (!threadsFlow(f)) throw Error("Research mode requires the Threads workflow.");
  const nodes = f.nodes.filter((n) =>
    [
      "start",
      "audit",
      "scout",
      "evidence",
      "blocked",
      "manager",
      "ready",
      "withheld",
      "quality",
      "declined",
    ].includes(n.id),
  );
  const ids = new Set(nodes.map((n) => n.id));
  const p = f.nodes.find((n) => n.id === "publish");
  return {
    ...f,
    nodes: [
      ...nodes,
      {
        id: "research-summary",
        kind: "output",
        target: "local",
        title: "Draft only",
        x: p.x,
        y: p.y,
        message: "Research only. Not published.\n{{copy}}",
      },
    ],
    edges: [
      ...f.edges.filter(([a, , b]) => ids.has(a) && ids.has(b)),
      ["quality", "yes", "research-summary"],
    ],
  };
}
const clean = (x) =>
  String(x || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
const fingerprint = async (text) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
export async function priorPrints(state) {
  const set = new Set(state.publications || []);
  for (const run of state.runs) {
    if (run.origin === "test" || !threadsFlow(run.flow)) continue;
    for (const s of run.steps)
      if (s.node === "publish" && s.prior?.copy)
        set.add(await fingerprint(clean(s.prior.account) + "\n" + clean(s.prior.copy)));
  }
  return [...set];
}
export async function reserve(state, r, n, step, save) {
  if (n.id !== "publish" || !threadsFlow(r.flow) || r.origin === "test") return;
  const { account, copy } = step.prior || {};
  if (!account || !clean(copy)) throw Error("Missing publication data.");
  const text = clean(account) + "\n" + clean(copy);
  const sig = await fingerprint(text);
  const records = (state.publications ??= []);
  if (
    records.includes(sig) ||
    state.runs.some(
      (other) =>
        other !== r &&
        other.origin !== "test" &&
        threadsFlow(other.flow) &&
        other.steps.some(
          (s) =>
            s.node === "publish" &&
            s.prior &&
            clean(s.prior.account) + "\n" + clean(s.prior.copy) === text,
        ),
    )
  )
    throw Error("Duplicate post blocked. Check Threads; no publisher call made.");
  if (records.length >= 2000) throw Error("Publication history full; review before posting.");
  records.push(sig);
  save();
}
export function usageGuard(r, t, save, call) {
  let chain = Promise.resolve();
  return (...args) => {
    const s = r.flow.schedule;
    if ((!r.timer && !r.flow.budget?.usd) || (!s.usd && !s.tokens && !r.flow.budget?.usd))
      return call(...args);
    const task = chain.then(async () => {
      if (args[5].aborted || r.status !== "running") throw Error("Stopped");
      const a = r.timer || {};
      if (
        t &&
        ((s.usd && (t.usd >= s.usd || t.noCost)) ||
          (s.tokens && (a.tokens >= s.tokens || a.noTokens)))
      )
        throw Error("Usage budget reached or usage unavailable.");
      const row = args[3];
      let ok = false;
      try {
        const result = await call(...args);
        ok = true;
        return result;
      } finally {
        if (t && (ok || row.submitting)) {
          if (Number.isFinite(row.tokens) && row.tokens >= 0)
            a.tokens = (a.tokens || 0) + row.tokens;
          else a.noTokens = true;
          if (Number.isFinite(row.cost) && row.cost >= 0) t.usd = (t.usd || 0) + row.cost;
          else t.noCost = true;
          if (s.usd && (t.usd >= s.usd || t.noCost)) t.blockedCost = true;
          save();
        }
      }
    });
    chain = task.catch(() => {});
    return task;
  };
}

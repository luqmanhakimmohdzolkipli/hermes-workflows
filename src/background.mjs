import { createStore } from "./store.mjs";
import { validate, events } from "./engine.mjs";
import { checkPolicy } from "./timers.mjs";
export function background(storage, execute, notify, allow = []) {
  const app = createStore(storage, execute, notify);
  const permits = (f) =>
    f.nodes.every(
      (n) =>
        !n.tools ||
        (n.kind === "agent" &&
          !n.manager &&
          f.workerProfiles?.includes(n.agent) &&
          allow.includes(n.agent)),
    );
  for (const f of app.state.flows)
    if (f.schedule.enabled && !permits(f)) app.schedule(f.id, f.schedule.time, false);
  async function command({
    op,
    flow: f,
    id,
    time,
    calls,
    usd,
    mobile,
    node,
    verified,
    visit,
    confirm,
    profileAccess,
    question,
    text,
    priorPosts,
  }) {
    if (op === "answer") {
      const r = app.state.runs.find((v) => v.id === id);
      if (
        !r?.managerQuestion ||
        r.at !== node ||
        r.steps.length !== visit ||
        r.managerQuestion !== question ||
        !permits(r.flow)
      )
        throw Error("Manager question changed.");
      return app.answer(id, text);
    }
    if (op === "list") return app.state;
    if (op === "approve" || op === "reject") {
      const r = app.state.runs.find((v) => v.id === id);
      if (
        !r ||
        r.managerQuestion ||
        !permits(r.flow) ||
        r.status !== "waiting" ||
        r.at !== node ||
        r.steps.length !== visit
      )
        throw Error("Review changed. Refresh and review again.");
      return app.review(id, op === "approve", "");
    }
    if (op === "retry") {
      const r = app.state.runs.find((v) => v.id === id);
      if (!r || r.flow.workerProfiles?.length || r.timer)
        throw Error("Check previous scheduled work before resuming.");
      return app.replayStep(id, node, { verified: verified === true });
    }
    if (op === "disable") return app.schedule(id, "09:00", false);
    if (op === "stop") return app.cancel(id);
    if (
      !["run", "schedule"].includes(op) ||
      !f ||
      !Number.isInteger(calls) ||
      calls < 1 ||
      calls > 48 ||
      !Number.isFinite(usd ?? 0) ||
      usd < 0
    )
      throw Error("Invalid worker request");
    validate(f);
    f = structuredClone(f);
    delete f.workerProfiles;
    delete f.backgroundHold;
    const toolIds = [...new Set(f.nodes.filter((n) => n.tools).map((n) => n.agent))];
    if (
      f.nodes.some((n) => n.manager) ||
      toolIds.length ||
      (f.schedule.rules && op === "schedule")
    ) {
      if (op !== "schedule" || confirm !== true || !f.schedule.rules || time !== f.schedule.time)
        throw Error("Explicit confirmation and a saved custom schedule are required.");
      if (toolIds.length) {
        if (profileAccess !== true || toolIds.some((k) => !allow.includes(k)))
          throw Error("Profile not authorized.");
        f.workerProfiles = toolIds;
      }
      checkPolicy(f);
    }
    if (!permits(f)) throw Error("Check worker permissions.");
    if (
      f.schedule.enabled ||
      f.nodes.some(
        (n) =>
          n.assets?.length ||
          (n.kind === "start" && events.includes(n.trigger)) ||
          (n.kind === "output" && n.target !== "local") ||
          (n.agent && !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(n.agent)),
      )
    )
      throw Error(
        "Use a separate unscheduled workflow with tools off, no files and local output only.",
      );
    if (app.current(f.id) || app.flow(f.id)?.schedule.enabled)
      throw Error("Stop the active background copy first.");
    if (priorPosts) {
      if (
        !Array.isArray(priorPosts) ||
        priorPosts.length > 2000 ||
        priorPosts.some((h) => typeof h !== "string" || !/^([a-f0-9]{64})$/.test(h))
      )
        throw Error("Invalid publication history.");
      app.state.publications = [...new Set([...(app.state.publications || []), ...priorPosts])];
    }
    f.budget = { calls, usd: usd || 0 };
    f.mobile = mobile === true;
    f.schedule = { ...f.schedule, event: false, enabled: false };
    f.nodes.find((n) => n.kind === "start").text = "";
    if (app.flow(f.id)) app.update(f);
    else app.newFlow(() => f);
    if (op === "schedule") return app.schedule(f.id, time, true);
    return app.run(f.id);
  }
  return { ...app, command };
}

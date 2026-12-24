import { hasAttempt } from "./publication.mjs";
import { uid, external } from "./engine.mjs";
export function checkpoint(r, id, { feedback = "", skip = false, verified = false } = {}) {
  if (hasAttempt(r))
    throw Error(
      "Cannot replay a publishing step. Use Retry verification only for a confirmed post.",
    );
  if (r.managerQuestion) throw Error("Answer or stop the manager first.");
  const node = (k) => r.flow.nodes.find((a) => a.id === k),
    n = node(id),
    target = r.steps.findLast((s) => s.node === id);
  if (
    !target ||
    !n ||
    !["agent", "condition"].includes(n.kind) ||
    r.origin === "test" ||
    !["waiting", "failed", "stopped", "paused", "interrupted", "done"].includes(r.status)
  )
    throw Error("Choose a completed or interrupted agent.");
  const remove = new Set([id]);
  for (let old = -1; old !== remove.size;) {
    old = remove.size;
    for (const [a, , b] of r.flow.edges) if (remove.has(a)) remove.add(b);
  }
  if (
    remove.has(r.flow.nodes.find((x) => x.kind === "start").id) ||
    new Set(r.steps.map((s) => s.node)).size !== r.steps.length
  )
    throw Error("Use a new run for revision loops.");
  const redo = r.steps.filter(
    (s) => remove.has(s.node) || ["failed", "stopped", "interrupted"].includes(s.status),
  );
  if (r.steps.some((s) => s.status === "question") || (r.status === "waiting" && !remove.has(r.at)))
    throw Error("Choose an agent leading to the current review.");
  if (
    redo.some(
      (s) =>
        node(s.node)?.kind === "output" && ["local", undefined].indexOf(node(s.node).target) < 0,
    )
  )
    throw Error("Cannot replay a delivery. Check the destination.");
  if (
    redo.some(
      (s) =>
        s.submitting ||
        s.teamLog?.some((x) => x.submitting || x.session) ||
        node(s.node)?.tools ||
        s.session,
    ) &&
    !verified
  )
    throw Error("Verify agent chats and any external actions before retrying.");
  if (
    skip &&
    (n.kind !== "agent" ||
      n.manager ||
      n.tools ||
      n.fields ||
      !r.flow.multi ||
      !r.flow.edges
        .filter((e) => e[0] === id)
        .every(
          (e) =>
            node(e[2]).kind === "agent" &&
            r.flow.edges.some(
              (x) =>
                x[2] === e[2] &&
                x[0] !== id &&
                r.steps.some(
                  (s) =>
                    s.node === x[0] &&
                    s.port === x[1] &&
                    s.status === "done" &&
                    !remove.has(s.node),
                ),
            ),
        ))
  )
    throw Error("Only an optional text branch with another completed input can be skipped.");
  if (r.flow.budget?.usd && redo.some((t) => t.charged && t.cost == null))
    throw Error("Cannot retry with missing cost.");
  const copy = structuredClone(r);
  copy.previousCost = redo.reduce((a, s) => a + (s.cost || 0), r.previousCost || 0);
  copy.parent = r.id;
  copy.id = uid();
  copy.status = "ready";
  copy.started = Date.now();
  copy.steps = copy.steps.filter((s, i) => !redo.includes(r.steps[i]));
  copy.at = id;
  copy.value = target.input;
  copy.fields = target.prior || {};
  delete copy.pauseRequested;
  delete copy.error;
  delete copy.ended;
  delete copy.revisionInput;
  if (skip)
    copy.steps.push({
      node: id,
      status: "skipped",
      title: n.title,
      started: copy.started,
      ended: copy.started,
    });
  copy.versions = [
    ...(copy.versions || []),
    {
      node: id,
      title: n.title,
      output: target.output,
      feedback,
      session: target.session,
      status: target.status,
    },
  ].slice(-8);
  if (feedback.trim())
    copy.revisionInput = { id, previous: target.output || "", feedback: feedback.slice(0, 1500) };
  return copy;
}

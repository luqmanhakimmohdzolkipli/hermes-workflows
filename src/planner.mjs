import { node, blank } from "./store.mjs";
import { validate } from "./engine.mjs";
import { boardFlow } from "./editor.mjs";
export function parseReply(text) {
  try {
    return JSON.parse(
      text
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, ""),
    );
  } catch {
    throw Error("The agent did not return a valid plan. Try again.");
  }
}
export function draftGraph(plan, roster) {
  const { tasks, name } = plan || {};
  if (
    !Array.isArray(tasks) ||
    !tasks.length ||
    tasks.length > 16 ||
    typeof name !== "string" ||
    !name.trim()
  )
    throw Error("Use a named plan with 1 to 16 tasks.");
  const start = node("start", 0, 0),
    approval = node("approval", 0, 0, { title: "Review result", text: "Approve this result?" }),
    output = node("output", 0, 0, { target: "local" });
  const nodes = [start],
    edges = [],
    leaves = new Set();
  for (const t of tasks) {
    if (
      !roster.includes(t?.agent) ||
      typeof t.task !== "string" ||
      !t.task.trim() ||
      t.task.length > 4000 ||
      !Array.isArray(t.after) ||
      t.after.some((i) => !Number.isInteger(i) || i < 1 || i >= nodes.length)
    )
      throw Error("Invalid agent, task or dependency in the plan.");
    const a = node("agent", 0, 0, {
      title: String(t.title || t.agent).slice(0, 55),
      text: t.task,
      agent: t.agent,
      tools: false,
    });
    for (const i of t.after.length ? t.after : [0]) {
      edges.push([nodes[i].id, "next", a.id]);
      leaves.delete(nodes[i].id);
    }
    nodes.push(a);
    leaves.add(a.id);
  }
  for (const id of leaves) edges.push([id, "next", approval.id]);
  edges.push([approval.id, "yes", output.id]);
  nodes.push(approval, output);
  const f = boardFlow({ ...blank(), name: name.slice(0, 80), nodes, edges, multi: true }, true);
  validate(f);
  return f;
}
export async function askPlanner(goal, agent, roster, request) {
  if (!goal.trim() || !roster.includes(agent))
    throw Error("Choose a planner and enter an objective.");
  const prefix = crypto.randomUUID().slice(0, 8);
  const aliases = new Map(roster.map((name, i) => [`${prefix}-${i + 1}`, name]));
  const answer = await request(
    {
      kind: "condition",
      agent,
      title: "Workflow planner",
      tools: false,
      text: 'Design a workflow. Return JSON only: {"name":"title","tasks":[{"title":"label","task":"complete instruction","agent":"exact profile alias","after":[]}]}. Use 1-16 tasks. after lists earlier 1-based task numbers. Independent tasks should be parallel. Use only aliases from profiles. Prepare drafts only. Do not perform tasks or publish. Manual trigger, human review and local output are automatic.',
    },
    JSON.stringify({ objective: goal, profiles: [...aliases.keys()] }),
  );
  const plan = parseReply(answer);
  if (Array.isArray(plan?.tasks)) {
    for (const task of plan.tasks) {
      if (!aliases.has(task?.agent)) throw Error("Invalid agent alias in the plan.");
      task.agent = aliases.get(task.agent);
    }
  }
  return draftGraph(plan, roster);
}

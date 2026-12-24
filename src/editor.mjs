import { node, starter, blank, labels } from "./store.mjs";
import { validate, ports } from "./engine.mjs";
export function stepPorts(n, f) {
  return n.kind === "approval" &&
    (n.rejectStops || !f.edges.some(([a, p]) => a === n.id && p === "no"))
    ? ["yes"]
    : ports(n.kind);
}
function fansOut(edges) {
  return edges.some((e, i) => edges.slice(0, i).some((x) => x[0] === e[0] && x[1] === e[1]));
}
export function linkFlow(f, a, p, b, add = false, remove) {
  const same = (e) => e[0] === a && e[1] === p;
  const extra = add && !!b && f.edges.some(same);
  const edges = f.edges.filter((e) => !same(e) || (extra ? e[2] !== b : remove && e[2] !== remove));
  if (b) edges.push([a, p, b]);
  if (
    extra &&
    f.edges.some(
      ([src, out]) => out === "no" && f.nodes.find((x) => x.id === src)?.kind === "approval",
    )
  )
    throw Error("Keep revision workflows on a single branch.");
  return {
    ...f,
    edges,
    multi: fansOut(edges),
  };
}
export function insertAfter(f, id, port, kind) {
  const source = f.nodes.find((n) => n.id === id),
    dest = f.edges.find(([a, p]) => a === id && p === port)?.[2];
  if (
    !source ||
    !ports(source.kind).includes(port) ||
    (source.kind === "approval" && source.rejectStops && port === "no") ||
    kind === "start" ||
    !labels[kind]
  )
    throw Error("Choose an output port first.");
  if (f.nodes.length >= 32) throw Error("Limit: 32 steps.");
  if (dest && kind === "output") throw Error("Disconnect the existing branch before ending it.");
  const horizontal = f.board === 1;
  const x = horizontal ? source.x + 358 : source.x + (port === "no" ? 296 : 0),
    y = horizontal ? source.y + (port === "no" ? 422 : 0) : source.y + 148;
  const fresh = node(kind, x, y),
    edges = f.edges.filter(([a, p, b]) => a !== id || p !== port || b !== dest);
  edges.push([id, port, fresh.id]);
  if (dest) edges.push([fresh.id, ports(kind)[0], dest]);
  const nodes = f.nodes.map((n) =>
    horizontal
      ? n.x > source.x + 10
        ? { ...n, x: n.x + 358 }
        : n
      : n.y > source.y + 15
        ? { ...n, y: n.y + 148 }
        : n,
  );
  return { ...f, nodes: [...nodes, fresh], edges };
}
// Build ranks on a DAG view. Skip back-edges only for positioning; never change the workflow.
export function arrange(f) {
  const done = new Set(),
    visiting = new Set(),
    order = [],
    children = new Map(),
    rank = new Map(),
    layers = [];
  function visit(id) {
    if (done.has(id)) return;
    visiting.add(id);
    const kids = [];
    for (const [a, p, b] of f.edges)
      if (a === id && !visiting.has(b)) {
        kids.push(b);
        visit(b);
      }
    visiting.delete(id);
    done.add(id);
    children.set(id, kids);
    order.push(id);
  }
  visit(f.nodes.find((n) => n.kind === "start").id);
  for (const n of f.nodes) visit(n.id);
  for (const id of order.reverse()) {
    const d = rank.get(id) || 0;
    (layers[d] ??= []).push(id);
    for (const b of children.get(id)) rank.set(b, Math.max(rank.get(b) || 0, d + 1));
  }
  const positions = new Map();
  layers.forEach((level, row) =>
    level
      .reverse()
      .forEach((id, col) =>
        positions.set(id, { x: 320 + 296 * (col - (level.length - 1) / 2), y: 32 + row * 152 }),
      ),
  );
  return { ...f, nodes: f.nodes.map((n) => ({ ...n, ...positions.get(n.id) })) };
}
export function boardFlow(flow, force = false) {
  // Project old defaults without mutating their stored workflow or history.
  const start = flow.nodes.find((n) => n.kind === "start");
  if (start && ((!start.trigger && flow.schedule?.enabled) || start.title === "Brief")) {
    flow = {
      ...flow,
      nodes: flow.nodes.map((n) =>
        n !== start
          ? n
          : {
              ...n,
              trigger: n.trigger || (flow.schedule?.enabled ? "schedule" : "manual"),
              title: n.title === "Brief" ? "Trigger" : n.title,
            },
      ),
    };
  }
  if (flow.board === 1 && !force) return flow;
  const a = arrange(flow);
  return {
    ...a,
    board: 1,
    nodes: a.nodes.map((n) => ({
      ...n,
      x: Math.round(((n.y - 32) * 358) / 152),
      y: Math.round(((n.x - 320) * 422) / 296),
    })),
  };
}
export function checks(f, roster) {
  const issues = [],
    reachable = new Set(),
    start = f.nodes.find((n) => n.kind === "start");
  const mark = (n, message) => issues.push({ id: n?.id, message });
  function walk(id) {
    if (reachable.has(id)) return;
    reachable.add(id);
    for (const [a, p, b] of f.edges) if (a === id) walk(b);
  }
  if (start) walk(start.id);
  if (!f.name.trim()) mark(start, "Give the workflow a name.");
  for (const n of f.nodes) {
    if (!reachable.has(n.id)) mark(n, "Not reachable from the trigger.");
    if (n.kind === "agent") {
      if (!n.agent) mark(n, "Choose a local agent.");
      else if (!roster.includes(n.agent))
        mark(n, n.agent + " unavailable. Refresh the roster or choose another agent.");
      if (!n.text.trim()) mark(n, "Add instructions.");
    }
    if (n.kind === "condition" && n.op !== "nonempty" && !n.text.trim())
      mark(n, "Enter a value to compare.");
    for (const p of ports(n.kind))
      if (
        !(p === "no" && n.kind === "approval") &&
        !f.edges.some(([a, q]) => a === n.id && q === p)
      )
        mark(n, "Connect the " + (p === "yes" && n.kind === "approval" ? "Approve" : p) + " port.");
  }
  if (!f.nodes.some((n) => n.kind === "output")) mark(start, "Add an output to finish.");
  if (!issues.length)
    try {
      validate(f);
    } catch (e) {
      mark(start, e.message);
    }
  return issues;
}
function template(name, steps, edges) {
  const nodes = steps.map(([kind, title, opts]) =>
    node(kind, 0, 0, { title, ...(kind === "output" ? { target: "local" } : {}), ...opts }),
  );
  return arrange({
    ...blank(),
    name,
    nodes,
    multi: fansOut(edges),
    edges: edges.map(([a, p, b]) => [nodes[a].id, p, nodes[b].id]),
  });
}
export const templates = [
  {
    key: "parallel",
    kind: "agent",
    name: "Parallel review",
    description: "Three agents work at once. A fourth combines their ideas for your approval.",
    make: () =>
      template(
        "Parallel review",
        [
          ["start", "Trigger"],
          [
            "agent",
            "Find an example",
            {
              agent: "", tools: false,
              text: "Suggest one concrete, hypothetical example of a small shop using AI to save time. Do not claim it is a real case.",
            },
          ],
          [
            "agent",
            "Check the risks",
            {
              agent: "", tools: false,
              text: "Name one risk and a practical safeguard for a small shop using AI to save time.",
            },
          ],
          [
            "agent",
            "Write a hook",
            {
              agent: "", tools: false,
              text: "Write one short opening line for a post about a small shop saving time with AI. No unsupported claims.",
            },
          ],
          [
            "agent",
            "Combine results",
            {
              agent: "", tools: false,
              text: "Combine the example, safeguard and hook from the three inputs into one short Threads draft. Keep the example hypothetical. Do not publish.",
            },
          ],
          ["approval", "Review draft", { text: "Keep this draft? Reject to stop." }],
          ["output", "Final copy", { target: "local" }],
        ],
        [
          [0, "next", 1],
          [0, "next", 2],
          [0, "next", 3],
          [1, "next", 4],
          [2, "next", 4],
          [3, "next", 4],
          [4, "next", 5],
          [5, "yes", 6],
        ],
      ),
  },
  {
    key: "practice",
    kind: "condition",
    name: "Approval sandbox",
    description: "Try a branch and a review. No agents, no credits.",
    make: () =>
      template(
        "Approval sandbox",
        [
          ["start", "Trigger"],
          ["approval", "Review", { text: "Approve this practice run? Nothing will be sent." }],
          ["condition", "Has a message?", { op: "nonempty" }],
          ["output", "Approved", { message: "Practice run approved." }],
          ["output", "Reviewed message"],
        ],
        [
          [0, "next", 1],
          [1, "yes", 2],
          [2, "yes", 4],
          [2, "no", 3],
        ],
      ),
  },
  {
    key: "review",
    kind: "condition",
    name: "AI quality check",
    description: "Judge a draft, then ask a person before keeping it.",
    make: () =>
      template(
        "AI quality check",
        [
          ["start", "Trigger"],
          [
            "agent",
            "Write a draft",
            {
              agent: "", tools: false,
              text: "Write one practical tip for a small business trying AI. Do not publish it.",
            },
          ],
          [
            "condition",
            "Ready?",
            {
              op: "ai",
              agent: "", tools: false,
              text: "Does this draft give a concrete, actionable example?",
            },
          ],
          ["approval", "Review", { text: "Keep this draft?" }],
          ["output", "Approved"],
          ["output", "Needs work"],
        ],
        [
          [0, "next", 1],
          [1, "next", 2],
          [2, "yes", 3],
          [2, "no", 5],
          [3, "yes", 4],
        ],
      ),
  },
  {
    key: "sales",
    kind: "agent",
    name: "Sales reply",
    description: "Draft a customer reply for human review. No sending.",
    make: () =>
      template(
        "Sales reply",
        [
          ["start", "Trigger"],
          [
            "agent",
            "Draft a reply",
            {
              agent: "", tools: false,
              text: "Draft a short, friendly reply to this enquiry: “Can I arrange a time to discuss your service?” Do not invent terms, prices or availability. Ask one relevant question. Do not send anything.",
            },
          ],
          ["approval", "Check details", { text: "Are the facts and tone right? Reject to stop." }],
          ["output", "Reply to copy"],
        ],
        [
          [0, "next", 1],
          [1, "next", 2],
          [2, "yes", 3],
        ],
      ),
  },
  {
    key: "draft",
    kind: "agent",
    name: "Draft review",
    description: "Choose two agents to take an idea from first draft to review.",
    make: () => arrange(starter()),
  },
];

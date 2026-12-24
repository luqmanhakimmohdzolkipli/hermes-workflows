import { useState } from "react";
import { begin, advance, decide, ports } from "./engine.mjs";
import { templates } from "./editor.mjs";
import { Glyph } from "./panels.jsx";
import { Icon } from "./canvas.jsx";
export function Practice({ close, create }) {
  const [text, write] = useState("Meet for coffee at noon?"),
    [run, set] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const done = run?.status === "done",
    phase = done ? 2 : run ? 1 : 0;
  async function play() {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const flow = templates.find((t) => t.key === "practice").make();
      flow.nodes[0].text = text;
      const r = run ? structuredClone(run) : begin(flow, "practice");
      if (run) decide(r, true);
      await advance(
        r,
        async () => {
          throw Error("Practice has no agents");
        },
        () => {},
      );
      if (!["waiting", "done"].includes(r.status)) throw Error("Practice could not continue.");
      set(r);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="wf-overlay">
      <div className="wf-dialog wf-tour" role="dialog" aria-label="Practice workflow">
        <div className="wf-row">
          <span className="wf-kicker">Practice · {phase + 1} of 3</span>
          <span className="grow" />
          <button className="ghost" aria-label="Close" onClick={close}>
            <Glyph name="close" />
          </button>
        </div>
        <div className="wf-track">
          {["Input", "Review", "Output"].map((t, i) => (
            <div data-phase={phase === i ? "now" : phase > i ? "past" : "next"} key={t}>
              <Icon kind={["start", "approval", "output"][i]} />
              <strong>{t}</strong>
            </div>
          ))}
        </div>
        <div className="wf-welcome">
          <h2>
            {["Try your first workflow", "Does this look right?", "You linked three steps!"][phase]}
          </h2>
        </div>
        {phase === 0 ? (
          <>
            <p>
              Start with a message. You’ll review it next, just like an agent draft. Nothing gets
              sent or saved.
            </p>
            <label>
              Practice message
              <textarea
                autoFocus
                rows={3}
                value={text}
                maxLength={600}
                onChange={(e) => write(e.target.value)}
              />
            </label>
          </>
        ) : (
          <>
            <p>
              {done
                ? "This is the final output. Try the template to edit a copy on your canvas."
                : "This is an approval step. You decide what moves forward."}
            </p>
            <pre>{run.value}</pre>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="wf-row">
          {phase === 1 && <button onClick={() => set(null)}>Change it</button>}
          {done && (
            <button onClick={() => create(templates.find((t) => t.key === "practice").make)}>
              Use template
            </button>
          )}
          <span className="grow" />
          <button className="hot" disabled={!text.trim() || busy} onClick={done ? close : play}>
            {["Preview draft", "Keep it", "Finish"][phase]}
            <Glyph name={done ? "check" : "next"} />
          </button>
        </div>
        <small>No agent calls or credits. Practice only.</small>
      </div>
    </div>
  );
}
export function NextStep({ flow, node, append }) {
  if (!node || node.kind === "output") return null;
  const port = ports(node.kind).find(
    (p) =>
      !(node.kind === "approval" && p === "no") &&
      !flow.edges.some(([a, q]) => a === node.id && p === q),
  );
  if (!port) return null;
  const first = flow.nodes.length === 1;
  return (
    <div className="wf-next">
      <div className="wf-welcome">
        <div>
          <strong>
            {first
              ? "What happens next?"
              : port === "next"
                ? "Next step"
                : node.kind === "approval"
                  ? "If approved"
                  : "If " + port}
          </strong>
          <p>Pick a step to connect it.</p>
        </div>
      </div>
      <div className="wf-grid">
        {["agent", "approval", "condition", "output"].map((k) => (
          <button key={k} aria-label={"Add " + k} onClick={() => append(node.id, port, k)}>
            <Icon kind={k} />
            {{ agent: "Ask AI", approval: "Review", condition: "Branch", output: "Finish" }[k]}
          </button>
        ))}
      </div>
    </div>
  );
}

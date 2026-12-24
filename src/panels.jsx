import { Overview } from "./overview.jsx";
import { Icon } from "./canvas.jsx";
import { templates } from "./editor.mjs";
const marks = {
  more: "M5 12h.4m6.4 0h.4m6.4 0h.4 M6 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0 M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0 M20 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6",
  inbox: "M3 13l3-9h12l3 9v7H3z M3 13h5l2 3h4l2-3h5",
  hand: "M7 11V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-2q-3 0-5-4l-3-5q0-3 3-1l1 1z",
  cursor: "M4 3l16 9-7 1 4 7-3 1-4-7-5 5Z",
  panel: "M3 4h18v16H3z M14 4v16",

  workflow: "M3 3h7v6H3z M14 15h7v6h-7z M6.5 9v6a3 3 0 0 0 3 3H14 M14 6h7 M17.5 2.5v7",
  plus: "M12 4v16M4 12h16",
  copy: "M8 8H21V21H8z M16 5V3H3V16H5",
  undo: "M9 5 3 11l6 6 M4 11h10c4 0 6 2 6 6v2",
  redo: "M15 5l6 6-6 6 M20 11H10c-4 0-6 2-6 6v2",
  arrange: "M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z M12 8v4 M6 16v-4h12v4",
  focus: "M3 9V4h5 M16 4h5v5 M21 15v5h-5 M8 20H3v-5",
  normal: "M3 9h6V3 M15 3v6h6 M21 15h-6v6 M9 21v-6H3",
  check: "M4 12l5 5L20 6",
  run: "M6 3v18l14-9z",
  warning: "M12 3 22 21H2z M12 9v5 M12 17v.3",
  library: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  edit: "M4 16 16 4l4 4L8 20H4z M13 7l4 4",
  history: "M3 10a9 9 0 1 1 2 8 M3 4v6h6 M12 7v5l3 2",
  next: "M9 5l7 7-7 7",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 6v6l4 2",
  help: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M9.5 9a2.5 2.5 0 1 1 3 2.5l-.5 2 M12 17v.1",
  close: "M6 6l12 12M6 18 18 6",
};
export function Glyph({ name, size = 16 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      stroke="currentColor"
      fill={name === "run" ? "currentColor" : "none"}
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={marks[name]} />
    </svg>
  );
}
export function Sheet({ kind, close, issues, flow, fix, create }) {
  const title =
    kind === "templates"
      ? "Choose a template"
      : kind === "help"
        ? "Canvas guide"
        : issues.length
          ? "Check workflow"
          : "Ready to run";
  return (
    <div
      className="wf-overlay"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className={"wf-dialog" + (kind === "templates" ? " wf-library" : "")}
        role="dialog"
        aria-label={title}
      >
        <div className="wf-row">
          <h2>{title}</h2>
          <span className="grow" />
          <button className="ghost" autoFocus aria-label="Close" onClick={close}>
            <Glyph name="close" />
          </button>
        </div>
        {kind === "templates" ? (
          <>
            <p>New agents can use their profile’s tools. Scheduling starts off.</p>
            {templates.map((t) => (
              <button
                key={t.key}
                aria-label={t.name}
                className="wf-choice"
                onClick={() => create(t.make)}
              >
                <Overview flow={t.make()} />
                <span>
                  <strong>{t.name}</strong>
                  <small>{t.description}</small>
                </span>
                <Glyph name="next" />
              </button>
            ))}
          </>
        ) : kind === "help" ? (
          <dl>
            {[
              [
                "Add a step",
                "Use Add step to search for a card. Click or drag it onto the canvas.",
              ],
              [
                "Connect or insert",
                "Connect one output to several agents to run them in parallel. Connect them to the same next card to combine results. Click the × on a connection to disconnect it.",
              ],
              [
                "Move around",
                "Drag the background or use Pan. Scroll to zoom. Use the arrows for individual cards or Fit for the whole workflow.",
              ],
              ["Undo / redo", "Use ⌘Z or ⇧⌘Z on the canvas. Inside a text field they edit text."],
              [
                "Card controls",
                "Edit a task and choose its agent on the card. Test uses a new chat with tools off. Open the three dots for settings and Runs for results.",
              ],
            ].map(([a, b]) => (
              <div key={a}>
                <dt>{a}</dt>
                <dd>{b}</dd>
              </div>
            ))}
          </dl>
        ) : issues.length ? (
          <>
            <p>Choose an issue to edit its step.</p>
            {issues.map((issue, i) => {
              const n = flow.nodes.find((n) => n.id === issue.id) || flow.nodes[0];
              return (
                <button
                  className="wf-choice"
                  aria-label={"Fix " + n.title}
                  key={i}
                  onClick={() => fix(n.id)}
                >
                  <Icon kind={n.kind} />
                  <span>
                    <strong>{n.title}</strong>
                    <small>{issue.message}</small>
                  </span>
                  <Glyph name="next" />
                </button>
              );
            })}
          </>
        ) : (
          <>
            <p>
              All {flow.nodes.length} steps are connected. Required fields and local agent
              selections are in place.
            </p>
            <small>This check does not call agents or test account access.</small>
          </>
        )}
      </div>
    </div>
  );
}

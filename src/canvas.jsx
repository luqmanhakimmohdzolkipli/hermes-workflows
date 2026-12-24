import { useState, useRef, useLayoutEffect } from "react";
import { routed, forwards } from "./media.mjs";
import { Card } from "./board.jsx";
import { Overview } from "./overview.jsx";
import { labels } from "./store.mjs";
import { stepPorts } from "./editor.mjs";
const paths = {
  start: "M6 3L20 12 6 21Z",
  agent: "M12 2v4M4 7h16v13H4zM9 12v2m6-2v2M1 12v4m22-4v4",
  condition: "M12 2 22 12 12 22 2 12Z M8 12h8",
  approval: "M12 2 21 6v6q0 6-9 10-9-4-9-10V6z M8 12l3 3 5-6",
  output: "M5 3h10l4 4v14H5z M9 12h6m-6 4h5",
};
export function Icon({ kind }) {
  return (
    <span className="wf-icon" data-kind={kind}>
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d={paths[kind]} />
      </svg>
    </span>
  );
}
const pos = (p) => (p === "yes" ? 28 : p === "no" ? 72 : 50);
export const portTitle = (k, p) =>
  p === "next"
    ? "Next"
    : k === "approval"
      ? p === "yes"
        ? "Approve"
        : "Reject"
      : p === "yes"
        ? "Yes"
        : "No";
const W = 310,
  H = 370;
const height = (n) =>
  ({
    start: (n.trigger ?? "manual") === "manual" ? 124 : 236,
    agent: 370,
    approval: 265,
    condition: 304,
    output: 295,
  })[n.kind];
const offset = (n) => n.y + (H - height(n)) / 2;
const position = (n, p) => (n.kind === "approval" && n.rejectStops ? 50 : pos(p));
const wireStartY = (n, p) => offset(n) + (height(n) * position(n, p)) / 100;
const returnY = (y, Y) => Math.max(y, Y) + 182;
function wire(x, y, X, Y) {
  if (X > x) {
    const bend = Math.max(20, (X - x) * 0.48);
    return `M${x} ${y} C${x + bend} ${y} ${X - bend} ${Y} ${X} ${Y}`;
  }
  const floor = returnY(y, Y);
  return `M${x} ${y} C${x + 52} ${y} ${x + 10} ${floor} ${x + 2} ${floor} H${X - 2} C${X - 42} ${floor} ${X - 40} ${Y} ${X} ${Y}`;
}
function RunningOrbit({ node }) {
  const h = height(node),
    outline = { x: 4, y: 4, width: W + 8, height: h + 8, rx: 20, pathLength: 100 };
  return (
    <svg
      aria-hidden="true"
      className="wf-running-orbit"
      width={W + 16}
      height={h + 16}
      viewBox={`0 0 ${W + 16} ${h + 16}`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
    >
      <rect {...outline} strokeWidth="2" opacity="0.36" />
      <g className="wf-orbit-trail">
        <rect {...outline} strokeWidth="5" opacity=".23" strokeDasharray="25 75" />
        <rect
          {...outline}
          strokeWidth="4"
          opacity=".55"
          strokeDasharray="15 85"
          strokeDashoffset="-10"
        />
        <rect {...outline} strokeWidth="4" strokeDasharray="7 93" strokeDashoffset="-18" />
        <rect
          {...outline}
          className="wf-orbit-head"
          strokeWidth="7"
          strokeDasharray="0.02 99.98"
          strokeDashoffset="-25"
        />
      </g>
    </svg>
  );
}
export default function Canvas({
  flow,
  selected,
  select,
  setFlow,
  addNode,
  connect,
  link,
  setLink,
  locked,
  run,
  fitKey,
  card,
  hand,
  issues = [],
  insert,
}) {
  const ref = useRef(),
    gesture = useRef(),
    [camera, cam] = useState({ x: 0, y: 0, z: 1 }),
    [moving, move] = useState(null),
    [cursor, point] = useState(null);
  const [multi, mark] = useState([]),
    [name, rename] = useState(""),
    [menu, show] = useState(null),
    [wide, expand] = useState(false),
    [folded, fold] = useState([]),
    hide = useRef();
  useLayoutEffect(() => {
    show(null);
    mark([]);
    fold([]);
    return () => clearTimeout(hide.current);
  }, [flow.id, locked]);
  const origin = flow.nodes.find((n) => n.id === moving?.id);
  const list = flow.nodes.map((n) =>
    origin &&
    !n.locked &&
    (n.id === origin.id || (multi.includes(origin.id) && multi.includes(n.id)))
      ? { ...n, x: n.x + moving.x - origin.x, y: n.y + moving.y - origin.y }
      : n,
  );
  const groups = [...new Set(list.map((n) => n.group).filter(Boolean))];
  function popup(e, details) {
    clearTimeout(hide.current);
    const b = ref.current.getBoundingClientRect();
    show({
      x: Math.max(0, Math.min(b.width - 225, e.clientX - b.left - 12)),
      y: Math.max(0, Math.min(b.height - 138, e.clientY - b.top + 6)),
      ...details,
    });
  }
  function dismiss() {
    hide.current = setTimeout(() => show(null), 380);
  }
  function group(group) {
    setFlow({
      ...flow,
      nodes: list.map((n) => (multi.includes(n.id) && !n.locked ? { ...n, group } : n)),
    });
    mark([]);
    rename("");
  }

  function fit() {
    fitMode.current = true;
    const box = ref.current.getBoundingClientRect(),
      xs = list.map((n) => n.x),
      ys = list.map((n) => n.y),
      x = Math.min(...xs),
      y = Math.min(...ys),
      w = Math.max(...xs) + W - x,
      h =
        Math.max(...ys) +
        H -
        y +
        (flow.edges.some(
          ([a, , b]) => list.find((n) => n.id === a)?.x >= list.find((n) => n.id === b)?.x,
        )
          ? 155
          : 0);
    const z = Math.max(0.035, Math.min(1.08, (box.width - 94) / w, (box.height - 174) / h));
    cam({ z, x: (box.width - w * z) / 2 - x * z, y: (box.height - h * z) / 2 - y * z - 4 });
  }
  const fitMode = useRef(true);
  function locate(id, mark = true) {
    const n = list.find((a) => a.id === id) || list[0],
      box = ref.current.getBoundingClientRect();
    const z = Math.max(0.25, Math.min(1, (box.width - 50) / W, (box.height - 185) / H));
    const min = Math.min(...list.map((a) => a.x)),
      max = Math.max(...list.map((a) => a.x)) + W;
    const x =
      (max - min) * z + 90 < box.width
        ? (box.width - (max + min) * z) / 2
        : Math.min(
            45 - min * z,
            Math.max(box.width - 45 - max * z, box.width / 2 - (n.x + W / 2) * z),
          );
    fitMode.current = false;
    cam({ x, y: box.height / 2 - (n.y + H / 2) * z - 3, z });
    if (mark) select(n.id);
  }
  const latestFit = useRef(null);
  latestFit.current = () => (fitMode.current ? fit() : locate(selected, false));
  useLayoutEffect(() => {
    const r = new ResizeObserver(() => latestFit.current());
    r.observe(ref.current);
    return () => r.disconnect();
  }, []);
  useLayoutEffect(() => {
    fit();
  }, [flow.id, run?.id, run?.at]);
  useLayoutEffect(() => {
    if (fitMode.current) fit();
    else locate(selected, false);
  }, [flow.nodes.length, fitKey]);
  const index = Math.max(
    0,
    list.findIndex((n) => n.id === selected),
  );
  useLayoutEffect(() => {
    const el = ref.current;
    const wheel = (e) => {
      if (gesture.current || e.target.closest("textarea,select,input,.wf-hint,.wb-result")) return;
      e.preventDefault();
      fitMode.current = false;
      const rect = el.getBoundingClientRect(),
        x = e.clientX - rect.left,
        y = e.clientY - rect.top;
      const delta = Math.max(-250, Math.min(250, e.deltaY * (e.deltaMode ? 20 : 1)));
      cam((c) => {
        const z = Math.max(0.035, Math.min(2, c.z * Math.exp(-delta * 0.0018)));
        return { z, x: x + ((c.x - x) * z) / c.z, y: y + ((c.y - y) * z) / c.z };
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  const space = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    const release = () => {
      space.current = false;
      el.removeAttribute("data-pan");
    };
    const press = (e) => {
      if (
        e.code === "Space" &&
        !e.target.closest?.("input,textarea,select,button,[contenteditable=true]") &&
        el.matches(":hover")
      ) {
        e.preventDefault();
        space.current = true;
        el.dataset.pan = "yes";
      }
    };
    const keyup = (e) => {
      if (e.code === "Space") release();
    };
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", release);
    };
  }, []);
  const local = (e) => {
    const r = ref.current.getBoundingClientRect();
    return {
      x: (e.clientX - r.left - camera.x) / camera.z,
      y: (e.clientY - r.top - camera.y) / camera.z,
    };
  };
  function zoom(k) {
    fitMode.current = false;
    const box = ref.current.getBoundingClientRect(),
      z = Math.min(2, Math.max(0.035, camera.z * k)),
      x = box.width / 2,
      y = box.height / 2;
    cam({ z, x: x + ((camera.x - x) * z) / camera.z, y: y + ((camera.y - y) * z) / camera.z });
  }
  function down(e, n, port) {
    if (e.button !== 0) return;
    show(null);
    if (!locked && n && !n.locked && !port && e.shiftKey) {
      e.stopPropagation();
      mark(multi.includes(n.id) ? multi.filter((i) => i !== n.id) : [...multi, n.id]);
      return;
    }
    if (!n || !multi.includes(n.id)) mark([]);
    e.stopPropagation();
    if (hand || space.current) {
      n = null;
      port = null;
    }
    if (n?.locked && link) {
      setLink(null);
      select(n.id);
      return;
    }
    if (n && !port) {
      if (link && n.kind !== "start") {
        connect(link.id, link.port, n.id, true);
        return;
      }
      select(n.id);
      if (locked || n.locked) return;
    }
    if (!n) {
      setLink(null);
    }
    if (port) setLink({ id: n.id, port });
    ref.current.setPointerCapture(e.pointerId);
    gesture.current = { n, port, camera, x: e.clientX, y: e.clientY };
  }
  function drag(e) {
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y;
    if (Math.abs(dx) + Math.abs(dy) < 4) return;
    if (g.port) point(local(e));
    else if (g.n)
      move({
        id: g.n.id,
        x: Math.round(g.n.x + dx / camera.z),
        y: Math.round(g.n.y + dy / camera.z),
      });
    else {
      fitMode.current = false;
      cam({ ...g.camera, x: g.camera.x + dx, y: g.camera.y + dy });
    }
  }
  function up(e) {
    const g = gesture.current;
    gesture.current = null;
    move(null);
    point(null);
    if (!g || locked) return;
    if (g.port) {
      const to = document.elementFromPoint(e.clientX, e.clientY)?.closest(".wf-node")?.dataset.id;
      if (to && to !== g.n.id && flow.nodes.some((n) => n.id === to && n.kind !== "start"))
        connect(g.n.id, g.port, to, true);
    } else if (g.n && moving) setFlow({ ...flow, nodes: list });
  }
  function previewWire(src, port, dest) {
    const s = run?.steps.findLast((t) => t.node === src && t.port === port);
    const target = run?.flow.nodes.find((n) => n.id === dest);
    if (!s || !target) return "";
    const opts = target.receive?.[src];
    const { input, fields } = routed(target, [s]);
    const assets = [
      ...(run.flow.nodes.find((n) => n.id === src)?.assets || []),
      ...(s.artifacts || []),
    ].filter((x) => forwards(opts, x.mime));
    return [
      ...assets.map((x) => x.name),
      opts?.fields && Object.keys(fields).length ? JSON.stringify(fields) : "",
      input,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  function path(n, p, at, key, on, preview) {
    const d = wire(n.x + W, wireStartY(n, p), at.x, at.y);
    return (
      <g
        key={key}
        data-route={
          on
            ? run.steps.findLast((s) => s.node === at.id)?.status || "selected"
            : run
              ? "inactive"
              : "idle"
        }
        onPointerEnter={(e) => {
          if (!preview && !gesture.current && (locked || on)) {
            const text = on ? previewWire(n.id, p, at.id) : null;
            if (locked || text) popup(e, { text });
          }
        }}
        onPointerLeave={dismiss}
      >
        <path
          d={d}
          fill="none"
          stroke={
            on || preview
              ? "var(--focus)"
              : run
                ? "var(--stroke)"
                : p === "yes"
                  ? "var(--ok)"
                  : p === "no"
                    ? "var(--bad)"
                    : "var(--wire)"
          }
          strokeWidth={on ? 2.6 : 1.9}
          strokeDasharray={preview ? "5 5" : !on && p === "no" ? "5 4" : undefined}
        />
        {!preview && (
          <path
            d={d}
            fill="none"
            stroke="transparent"
            strokeWidth="14"
            style={{ pointerEvents: locked || on ? "stroke" : "none" }}
            onPointerDown={(e) => e.stopPropagation()}
          />
        )}
      </g>
    );
  }
  return (
    <div
      ref={ref}
      className="wf-canvas"
      data-wide={wide}
      data-pan-mode={hand || undefined}
      style={{
        backgroundSize: `${Math.max(11, 22 * camera.z)}px ${Math.max(11, 22 * camera.z)}px`,
        backgroundPosition: `${camera.x}px ${camera.y}px`,
      }}
      onPointerDown={(e) => down(e)}
      onPointerMove={drag}
      onPointerUp={up}
      onPointerCancel={() => {
        gesture.current = null;
        move(null);
        point(null);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const k = e.dataTransfer.getData("application/x-hermes-step");
        if (!locked && ["agent", "output", "approval", "condition"].includes(k)) {
          const a = local(e);
          addNode(k, Math.round(a.x - W / 2), Math.round(a.y - H / 2));
        }
      }}
    >
      <div
        className="wf-world"
        style={{ transform: `translate(${camera.x}px,${camera.y}px) scale(${camera.z})` }}
      >
        <svg width="1" height="1" style={{ overflow: "visible", position: "absolute" }}>
          {flow.edges.map(([a, p, b]) => {
            const n = list.find((t) => t.id === a),
              t = list.find((t) => t.id === b);
            return (
              n &&
              t &&
              path(
                n,
                p,
                { x: t.x, y: t.y + H / 2, id: t.id },
                JSON.stringify([a, p, b]),
                run?.steps.some((s) => s.node === a && s.port === p),
              )
            );
          })}
          {link &&
            list.some((n) => n.id === link.id) &&
            cursor &&
            path(
              list.find((n) => n.id === link.id),
              link.port,
              cursor,
              "preview",
              false,
              true,
            )}
        </svg>
        {!locked &&
          !link &&
          !hand &&
          flow.edges.map(([src, port, dest]) => {
            const a = list.find((n) => n.id === src),
              b = list.find((n) => n.id === dest);
            if (!a || !b || a.locked || b.locked) return null;
            const x = a.x + W,
              y = wireStartY(a, port),
              endY = b.y + H / 2;
            // Midpoint of the symmetric curve, or the horizontal leg on a return path.
            const top = b.x > x ? (y + endY) / 2 : returnY(y, endY);
            const size = Math.min(26, 20 / camera.z);
            const label = `Disconnect ${a.title} (${portTitle(a.kind, port)}) from ${b.title}`;
            return (
              <button
                type="button"
                key={JSON.stringify([src, port, dest])}
                className="wf-wire-x"
                style={{ left: (x + b.x) / 2, top, width: size, height: size }}
                title={label}
                aria-label={label}
                onPointerEnter={() => {
                  clearTimeout(hide.current);
                  show(null);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  show(null);
                  connect(src, port, "", false, dest);
                }}
              >
                <svg width="65%" height="65%" viewBox="0 0 12 12" aria-hidden="true">
                  <path
                    d="M3 3L9 9M9 3L3 9"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            );
          })}
        {groups.map((g) => {
          const members = list.filter((n) => n.group === g),
            xs = members.map((n) => n.x),
            ys = members.map((n) => n.y);
          return (
            <div
              key={g}
              className="wf-group"
              style={{
                left: Math.min(...xs) - 22,
                top: Math.min(...ys) - 42,
                width: Math.max(...xs) - Math.min(...xs) + W + 44,
                height: Math.max(...ys) - Math.min(...ys) + H + 64,
              }}
            >
              {g}
            </div>
          );
        })}
        {list.map((n) => {
          const status = run?.steps.findLast((s) => s.node === n.id)?.status;
          const executing =
            status === "running" && run?.status === "running" && card.live?.id === run.id;
          return (
            <div
              key={n.id}
              data-id={n.id}
              data-folded={!run && folded.includes(n.id)}
              onContextMenu={(e) => {
                if (e.target.closest("textarea,input")) return;
                e.preventDefault();
                popup(e, { node: n });
              }}

              data-kind={n.kind}
              data-state={status}
              aria-current={executing ? "step" : undefined}
              data-warning={!run && issues.some((i) => i.id === n.id) ? "yes" : undefined}
              className={"wf-node " + (selected === n.id || multi.includes(n.id) ? "sel" : "")}
              style={{ left: n.x, top: offset(n), width: W, height: height(n) }}
              onPointerDown={(e) => down(e, n)}
              onDoubleClick={(e) => {
                if (!e.target.closest("button,input,textarea,select")) card.inspect(n.id);
              }}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.target === e.currentTarget) select(n.id);
              }}
            >
              {!run && folded.includes(n.id) && (
                <button
                  className="wf-expand"
                  aria-label="Expand card"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => fold(folded.filter((k) => k !== n.id))}
                >
                  {n.title} +
                </button>
              )}
              {executing && <RunningOrbit node={n} />}
              {n.kind !== "start" && (
                <button
                  disabled={locked}
                  className={"wf-port in " + (link ? "lit" : "")}
                  aria-label={"Input " + n.title}
                  title="Connect here"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => (link ? connect(link.id, link.port, n.id, true) : select(n.id))}
                />
              )}
              {!locked && selected === n.id && (
                <div className="hc-actions" onPointerDown={(e) => e.stopPropagation()}>
                  <button
                    aria-label={(n.locked ? "Unlock " : "Lock ") + n.title}
                    onClick={() => card.patch(n, { locked: !n.locked })}
                  >
                    {n.locked ? "Unlock" : "Lock"}
                  </button>
                  {n.kind !== "start" && (
                    <button aria-label={"Duplicate " + n.title} onClick={() => card.duplicate(n)}>
                      Duplicate
                    </button>
                  )}
                  {!n.locked && (
                    <button aria-label={"Rename " + n.title} onClick={() => card.inspect(n.id)}>
                      Rename
                    </button>
                  )}
                </div>
              )}
              <Card
                {...card}
                flow={flow}
                n={n}
                locked={locked || n.locked}
                models={card.catalogs[n.agent] || []}
                run={run}
                check={issues.find((x) => x.id === n.id)?.message}
              />
              {stepPorts(n, flow).map((p) => (
                <button
                  key={p}
                  data-port={p}
                  disabled={locked || !!n.locked}
                  onPointerDown={(e) => down(e, n, p)}
                  onClick={(e) => {
                    if (!e.detail) setLink({ id: n.id, port: p });
                  }}
                  aria-label={"Connect " + n.title + " " + p}
                  style={{ top: position(n, p) + "%" }}
                  title="Connect to another card to add a parallel branch"
                  className={"wf-port " + (link?.id === n.id && link?.port === p ? "lit" : "")}
                >
                  {p === "next" ? "" : portTitle(n.kind, p)}
                </button>
              ))}
            </div>
          );
        })}
      </div>
      {list.length > 1 && !link && (
        <div className="wb-pager" onPointerDown={(e) => e.stopPropagation()}>
          <button
            aria-label="Previous card"
            title="Previous card"
            className="ghost"
            disabled={index === 0}
            onClick={() => locate(list[index - 1].id)}
          >
            ‹
          </button>
          <button
            className="ghost"
            aria-label="Center selected card"
            title="Center selected card"
            onClick={() => locate(list[index].id)}
          >
            {index + 1} / {list.length}
          </button>
          <button
            className="ghost"
            aria-label="Next card"
            title="Next card"
            disabled={index === list.length - 1}
            onClick={() => locate(list[index + 1].id)}
          >
            ›
          </button>
        </div>
      )}
      {list.length >= 3 && !link && (
        <Overview
          flow={{ ...flow, nodes: list }}
          selected={selected}
          run={run}
          locate={(id) => locate(id)}
        />
      )}
      {link && (
        <div className="wf-hint" onPointerDown={(e) => e.stopPropagation()}>
          <div>
            <strong>Connect a card</strong>
            <br />
            <small>or insert a step</small>
          </div>
          <div className="wf-row">
            {["agent", "condition", "approval", "output"]
              .filter(
                (k) =>
                  k !== "output" || !flow.edges.some(([a, p]) => a === link.id && p === link.port),
              )
              .map((k) => (
                <button
                  key={k}
                  className="wf-tiny"
                  aria-label={"Insert " + labels[k]}
                  title={"Insert " + labels[k]}
                  onClick={() => insert(k)}
                >
                  <Icon kind={k} />
                  <span className="wf-extra">{labels[k]}</span>
                </button>
              ))}
          </div>
          <button className="ghost wf-tiny" onClick={() => setLink(null)}>
            Cancel
          </button>
        </div>
      )}
      {menu && (
        <div
          className="wf-popup"
          style={{ left: menu.x, top: menu.y }}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerEnter={() => clearTimeout(hide.current)}
          onPointerLeave={dismiss}
          onClick={() => show(null)}
        >
          {menu.node ? (
            <>
              <button onClick={() => card.inspect(menu.node.id)}>Inspect step</button>
              {!locked && (
                <>
                  <button onClick={() => fold([...folded, menu.node.id])}>Collapse card</button>
                  {menu.node.kind !== "start" && !menu.node.locked && (
                    <button onClick={() => card.duplicate(menu.node)}>Duplicate card</button>
                  )}
                  <button onClick={() => mark([...new Set([...multi, menu.node.id])])}>
                    Add to selection
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              {menu.text ? (
                <div style={{ maxHeight: 80, overflow: "auto", overflowWrap: "anywhere" }}>
                  {menu.text.slice(0, 500)}
                </div>
              ) : (
                <small>{locked ? "No data transferred" : "Connection"}</small>
              )}
            </>
          )}
        </div>
      )}
      {!locked && multi.length > 0 && (
        <div
          className="wf-popup"
          style={{ left: 12, top: 12 }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <input
            aria-label="Group name"
            maxLength={38}
            value={name}
            onChange={(e) => rename(e.target.value)}
            placeholder="Group name"
          />
          <button disabled={!name.trim()} onClick={() => group(name.trim())}>
            Group cards
          </button>
          <button onClick={() => group("")}>Ungroup</button>
        </div>
      )}
      <div className="wf-zoom" onPointerDown={(e) => e.stopPropagation()}>
        <button
          style={{
            position: "absolute",
            bottom: "calc(100% + 8px)",
            left: 0,
            background: "var(--paper)",
          }}
          aria-label={wide ? "Exit full screen" : "Full screen"}
          title={wide ? "Exit full screen" : "Full screen"}
          onClick={() => {
            expand(!wide);
            requestAnimationFrame(fit);
          }}
        >
          {wide ? "Exit" : "⛶"}
        </button>
        <button className="ghost" aria-label="Zoom out" onClick={() => zoom(0.85)}>
          −
        </button>
        <small title="Scroll to zoom">{Math.round(camera.z * 100)}%</small>
        <button className="ghost" aria-label="Zoom in" onClick={() => zoom(1.18)}>
          +
        </button>
        <button className="ghost" onClick={fit}>
          Fit
        </button>
      </div>
    </div>
  );
}

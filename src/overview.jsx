// The template previews and the minimap use the actual edges, not illustrative thumbnails.
export function Overview({ flow, selected, locate, run }) {
  const wide = !locate;
  const points = flow.nodes.map((n) => ({ ...n, x: wide ? n.y : n.x, y: wide ? n.x : n.y }));
  const xs = points.map((n) => n.x),
    ys = points.map((n) => n.y),
    x = Math.min(...xs),
    y = Math.min(...ys);
  const cols = wide ? 108 : 122,
    rows = wide ? 54 : 82;
  const scale = Math.min(
    (cols - 26) / Math.max(1, Math.max(...xs) - x),
    (rows - 18) / Math.max(1, Math.max(...ys) - y),
    wide ? 0.2 : 0.22,
  );
  const cx = (Math.max(...xs) + x) / 2,
    cy = (Math.max(...ys) + y) / 2;
  const items = points.map((n) => ({
    ...n,
    x: (n.x - cx) * scale + cols / 2,
    y: (n.y - cy) * scale + rows / 2,
  }));
  const map = new Map(items.map((n) => [n.id, n]));
  return (
    <span
      aria-hidden={wide || undefined}
      className={wide ? "wf-preview" : "wf-minimap"}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <svg width={cols} height={rows} viewBox={`0 0 ${cols} ${rows}`} aria-hidden="true">
        {flow.edges.map(([a, p, b]) => {
          const A = map.get(a),
            B = map.get(b);
          if (!A || !B) return null;
          const d =
            B.x <= A.x
              ? `M${A.x} ${A.y} C${A.x + 12} ${rows - 3} ${B.x - 12} ${rows - 3} ${B.x} ${B.y}`
              : `M${A.x} ${A.y} C${(A.x + B.x) / 2} ${A.y} ${(A.x + B.x) / 2} ${B.y} ${B.x} ${B.y}`;
          return (
            <path
              key={JSON.stringify([a, p, b])}
              d={d}
              fill="none"
              stroke={
                run?.steps.some((s) => s.node === a && s.port === p)
                  ? "var(--focus)"
                  : "var(--wire)"
              }
              strokeWidth="1.3"
              strokeDasharray={p === "no" ? "2 2" : undefined}
            />
          );
        })}
        {items.map((n) => (
          <rect
            data-kind={n.kind}
            key={n.id}
            x={n.x - (wide ? 6 : 9)}
            y={n.y - (wide ? 6 : 4)}
            width={wide ? 12 : 18}
            height={wide ? 12 : 8}
            rx="2.5"
            fill="var(--tone)"
            opacity={wide || n.id === selected ? 1 : 0.66}
            stroke={selected === n.id ? "var(--ink)" : "var(--paper)"}
            strokeWidth="1.1"
          />
        ))}
      </svg>
      {locate &&
        items.map((n) => (
          <button
            key={n.id}
            style={{ left: n.x, top: n.y }}
            aria-label={"Locate " + n.title}
            title={"Locate " + n.title}
            onClick={() => locate(n.id)}
          />
        ))}
    </span>
  );
}

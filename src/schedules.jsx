import { useEffect, useState } from "react";
import { Panel } from "./schedule-editor.jsx";
import {
  describe,
  preview,
  formatSlot,
  zoneDate,
  countDay,
  rulesOf,
  allDays,
  names,
  stampKey,
} from "./schedule.mjs";
import { events } from "./engine.mjs";
function Calendar({ flows, now }) {
  const [offset, set] = useState(0),
    [selected, select] = useState("");
  const start = new Date(Date.UTC(now.getFullYear(), now.getMonth() + offset, 1));
  const dates = Array.from(
    { length: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate() },
    (_, i) => new Date(+start + i * 86400000).toISOString().slice(0, 10),
  );
  const grid = dates.map((date) => ({
    date,
    items: flows
      .filter((f) => f.schedule.enabled)
      .map((f) => ({
        id: f.id,
        name: f.name,
        count: countDay(f.schedule, date),
        zone: f.schedule.zone || "Local",
      }))
      .filter((v) => v.count),
  }));
  const items = grid.find((d) => d.date === selected)?.items;
  return (
    <section>
      <div className="row">
        <button aria-label="Previous month" onClick={() => set(offset - 1)}>
          ‹
        </button>
        <b>
          {start.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}
        </b>
        <button aria-label="Next month" onClick={() => set(offset + 1)}>
          ›
        </button>
      </div>
      <small>
        Enabled schedules by local calendar date in each rule’s time zone. Counts are before limits
        and cancellations.
      </small>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(7,minmax(0,1fr))",
          gap: 4,
          textAlign: "center",
        }}
      >
        {allDays.map((d) => (
          <small key={d}>{names[d]}</small>
        ))}
        {grid.map(({ date, items }, i) => (
          <button
            style={{
              display: "grid",
              gap: 3,
              gridColumn: i === 0 ? start.getUTCDay() || 7 : undefined,
              padding: 5,
            }}
            data-date={date}
            aria-pressed={selected === date}
            key={date}
            onClick={() => select(date)}
          >
            {i + 1}
            <span style={{ fontSize: 10 }}>
              {items.length ? items.reduce((n, x) => n + x.count, 0) + " runs" : "·"}
            </span>
          </button>
        ))}
      </div>
      {items && (
        <div className="hint">
          {selected}
          {items.length
            ? items.map((o) => (
                <div key={o.id}>
                  {o.name} · {o.count} · {o.zone}
                </div>
              ))
            : " · No runs"}
        </div>
      )}
    </section>
  );
}
function Entry({ f, store, open, now }) {
  const [error, warn] = useState("");
  const s = f.schedule,
    t = store.state.timers?.[f.id],
    locked = !!store.current(f.id) || f.nodes.find((n) => n.kind === "start")?.locked;
  const recent = store.state.runs.filter((r) => r.flow.id === f.id && r.origin !== "test"),
    success = recent.find((r) => r.status === "done");
  const upcoming = preview({ ...s, rules: rulesOf(s) }, now, 5);
  const date = zoneDate(now, s);
  const action = (fn) => {
    try {
      warn("");
      fn();
    } catch (e) {
      warn(e.message);
    }
  };
  return (
    <section>
      <div className="row">
        <strong>{f.name}</strong>
        <span className="space" />
        <b>
          {!s.enabled
            ? "Off"
            : s.pauseUntil > stampKey(now, s)
              ? "Paused"
              : !upcoming.length
                ? "Ended"
                : "Active"}
        </b>
      </div>
      <span>{describe(s)}</span>
      <small>
        {s.zone || "System time"} · {countDay(s, date)} configured today · {t?.queue.length || 0}{" "}
        queued · {t?.total || 0} custom starts
      </small>
      <div className="hint">
        {s.enabled ? "Next" : "Preview"}: {formatSlot(upcoming[0], s)}
        <br />
        Last success: {success ? formatSlot(new Date(success.ended), s) : "None recorded"}
        {t?.usd > 0 ? " · $" + t.usd.toFixed(3) + " recorded on " + t.date : ""}
      </div>
      {s.problem && <small className="error">{s.problem}</small>}
      {error && <small role="alert">{error}</small>}
      <div className="row">
        <button disabled={locked} onClick={() => open(f, "timing")}>
          Edit
        </button>
        {s.enabled ? (
          <>
            <button onClick={() => action(() => store.schedule(f.id, s.time, false))}>Pause</button>
            <button
              disabled={!upcoming.length || s.skip > stampKey(now, s)}
              onClick={() => action(() => store.skipNext(f.id, now))}
            >
              Skip next run
            </button>
          </>
        ) : (
          <button disabled={locked} onClick={() => open(f, "schedule")}>
            Resume
          </button>
        )}
        <button disabled={locked} onClick={() => open(f, "run")}>
          Run now
        </button>
        <button onClick={() => open(f, "history")}>History</button>
      </div>
      <details>
        <summary>Upcoming and recent activity</summary>
        {upcoming.map((x) => (
          <div key={+x}>{formatSlot(x, s)}</div>
        ))}
        {t?.log.map((x, i) => (
          <div key={i}>
            {x.slot} · {x.status} {x.reason}
          </div>
        ))}
        {!t?.log.length && <small>No recent custom schedule activity.</small>}
      </details>
    </section>
  );
}
export function Dashboard({ store, open, close }) {
  const [cal, toggle] = useState(false),
    [now, tick] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => tick(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  const flows = store.state.flows.filter(
    (f) =>
      !f.schedule.event &&
      !events.includes(f.nodes.find((n) => n.kind === "start")?.trigger) &&
      (f.schedule.enabled ||
        f.schedule.rules ||
        f.nodes.some((n) => n.kind === "start" && n.trigger === "schedule")),
  );
  return (
    <Panel title="Schedules" close={close}>
      <div className="row">
        <button aria-pressed={!cal} onClick={() => toggle(false)}>
          List
        </button>
        <button aria-pressed={cal} onClick={() => toggle(true)}>
          Calendar
        </button>
      </div>
      <small>
        Desktop schedules need Hermes open and your computer awake. Independent copies appear under
        Background. Run now starts the full workflow, not a research-only slot.
      </small>
      {cal ? (
        <Calendar flows={flows} now={now} />
      ) : flows.length ? (
        flows.map((f) => <Entry key={f.id} {...{ f, store, open, now }} />)
      ) : (
        <div className="hint">Choose Schedule on a Trigger card to get started.</div>
      )}
    </Panel>
  );
}

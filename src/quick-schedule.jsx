import { useRef, useEffect, useState } from "react";
import { allDays, names, describe, rulesOf, stampKey, validateSchedule } from "./schedule.mjs";
import { threadsFlow } from "./publication.mjs";
const kinds = {
  once: "Once",
  hour: "Hourly",
  day: "Daily",
  week: "Weekly",
  month: "Monthly",
  year: "Yearly",
};
const sets = { "Every day": allDays, Weekdays: allDays.slice(0, 5), Weekends: [6, 0] };
const pad = (n) => String(n).padStart(2, "0");
const clock = (t) => {
  const [h, m] = t.split(":").map(Number);
  return (h % 12 || 12) + (m ? ":" + pad(m) : "") + (h < 12 ? "am" : "pm");
};
const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
function dayLabel(days) {
  for (const [k, v] of Object.entries(sets))
    if (v.length === days.length && v.every((d) => days.includes(d))) return k;
  if (days.length <= 2) return days.map((d) => names[d]).join(", ");
  const first = days.find((d) => !days.includes((d + 6) % 7));
  if (first !== undefined && days.every((d) => (d - first + 7) % 7 < days.length))
    return names[first] + "–" + names[(first + days.length - 1) % 7];
  return days.length + " days";
}
function Chip({ label, text, locked, children, title }) {
  const panel = useRef(null),
    button = useRef(null),
    [show, set] = useState(false);
  function close() {
    panel.current?.hidePopover();
    set(false);
  }
  useEffect(() => {
    if (locked) close();
  }, [locked]);
  useEffect(() => {
    const p = panel.current;
    if (!show || !p) return;
    const align = () => {
      const a = button.current.getBoundingClientRect();
      const x = Math.max(6, Math.min(a.left, innerWidth - p.offsetWidth - 6));
      const y =
        a.bottom + 6 + p.offsetHeight < innerHeight
          ? a.bottom + 6
          : a.top > p.offsetHeight + 6
            ? a.top - p.offsetHeight - 6
            : innerHeight - p.offsetHeight - 6;
      p.style.left = x + "px";
      p.style.top = Math.max(6, y) + "px";
    };
    const stop = (e) => e.stopPropagation();
    p.addEventListener("wheel", stop, { passive: true });
    const observer = new ResizeObserver(align);
    observer.observe(p);
    window.addEventListener("resize", align);
    align();
    return () => {
      p.removeEventListener("wheel", stop);
      observer.disconnect();
      window.removeEventListener("resize", align);
    };
  }, [show]);
  return (
    <>
      <button
        type="button"
        ref={button}
        className="hc-chip"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={show}
        disabled={locked}
        title={title || label + ": " + text}
        onClick={() => {
          if (panel.current.matches(":popover-open")) return close();
          panel.current.showPopover({ source: button.current });
          set(true);
        }}
      >
        {text}
      </button>
      <div
        ref={panel}
        popover="auto"
        className="hc-quick-pop"
        role="dialog"
        aria-label={"Choose " + label.toLowerCase()}
        onToggle={(e) => {
          if (!e.currentTarget.matches(":popover-open")) set(false);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") {
            e.preventDefault();
            close();
            button.current.focus({ preventScroll: true });
          }
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {show && children(close)}
      </div>
    </>
  );
}
function Hours({ r, edit }) {
  const all = r.time === "00:00" && r.until === "23:59";
  const last = useRef(all ? { time: "09:00", until: "18:00" } : { time: r.time, until: r.until });
  const count =
    1 + Math.floor(((minutes(r.until) - minutes(r.time) + 1440) % 1440) / (60 * r.every));
  return (
    <>
      <div className="hc-picks">
        {["All day", "Between"].map((k, i) => (
          <button
            key={k}
            aria-pressed={all === (i === 0)}
            onClick={() => {
              if (i === 0 && !all) {
                last.current = { time: r.time, until: r.until };
                edit({ time: "00:00", until: "23:59" });
              } else if (i === 1 && all) edit(last.current);
            }}
          >
            {k}
          </button>
        ))}
      </div>
      {!all && (
        <div className="hc-clock-row">
          {[
            ["time", "Start time", "From"],
            ["until", "End time", "To"],
          ].map(([key, name, text]) => (
            <label key={key}>
              {text}
              <input
                type="time"
                aria-label={name}
                value={r[key]}
                onChange={(e) => e.target.value && edit({ [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
      )}
      <label className="hc-repeat">
        Repeat
        <select value={r.every} onChange={(e) => edit({ every: +e.target.value })}>
          {Array.from({ length: 24 }, (_, i) => (
            <option key={i} value={i + 1}>
              {i ? "Every " + (i + 1) + " hours" : "Every hour"}
            </option>
          ))}
        </select>
      </label>
      <small>
        {count} {count === 1 ? "run" : "runs"} per day{r.until < r.time ? " · Ends next day" : ""}
      </small>
    </>
  );
}
function Days({ r, edit, close }) {
  const weekly = r.unit === "week";
  return (
    <>
      {!weekly && (
        <div className="hc-picks">
          {Object.entries(sets).map(([k, v]) => (
            <button key={k} aria-pressed={dayLabel(r.days) === k} onClick={() => edit({ days: v })}>
              {k}
            </button>
          ))}
        </div>
      )}
      <div className="hc-dow">
        {allDays.map((d) => (
          <button
            key={d}
            aria-label={names[d]}
            aria-pressed={r.days.includes(d)}
            disabled={!weekly && r.days.length === 1 && r.days[0] === d}
            onClick={() => {
              if (weekly) {
                edit({ days: [d] });
                close();
              } else edit({ days: allDays.filter((x) => r.days.includes(x) !== (x === d)) });
            }}
          >
            {names[d]}
          </button>
        ))}
      </div>
    </>
  );
}
export function QuickSchedule({ flow, locked, scheduleEdit, openSchedule, nextRun }) {
  const s = flow.schedule,
    rules = rulesOf(s),
    r = rules[0],
    threads = threadsFlow(flow);
  const simple =
    rules.length === 1 &&
    r.active &&
    Object.hasOwn(kinds, r.unit) &&
    !r.jitter &&
    !r.ordinal &&
    !r.extra?.length &&
    (!r.start || r.unit === "once") &&
    !r.end &&
    (r.unit === "hour" ? r.every <= 24 : r.every === 1) &&
    (r.unit !== "week" || r.days.length === 1) &&
    (r.unit !== "year" || r.monthDay > 0);
  const edit = (patch) => {
    if (locked || !simple) return;
    const rule = { ...r, ...patch };
    const out = {
      ...s,
      frequency: "custom",
      rules: [rule],
      time: rule.time,
      enabled: false,
      event: false,
    };
    validateSchedule(out);
    scheduleEdit(out);
  };
  const today = stampKey(new Date(), s),
    [year, month, day] = today.slice(0, 10).split("-").map(Number);
  function choose(unit) {
    if (unit === r.unit) return;
    const once = unit === "once";
    const start = once
      ? new Date(Date.UTC(year, month - 1, day + (r.time <= today.slice(11) ? 1 : 0)))
          .toISOString()
          .slice(0, 10)
      : "";
    edit({
      unit,
      start,
      every: 1,
      days:
        unit === "week"
          ? [r.days.length === 7 ? new Date(Date.UTC(year, month - 1, day)).getUTCDay() : r.days[0]]
          : r.days,
      month,
      monthDay: day,
      ordinal: 0,
      ...(unit === "hour" ? { time: "09:00", until: "18:00" } : {}),
    });
  }
  const all = r.time === "00:00" && r.until === "23:59";
  const hourText = all ? "All day" : clock(r.time) + "–" + clock(r.until);
  const dateText =
    r.unit === "month"
      ? r.monthDay === -1
        ? "Last day"
        : "Day " + r.monthDay
      : r.unit === "once"
        ? new Date(r.start).toLocaleDateString("en-GB", {
            timeZone: "UTC",
            month: "short",
            day: "numeric",
            ...(r.start.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
          })
        : new Date(Date.UTC(2000, r.month - 1, r.monthDay)).toLocaleDateString("en-GB", {
            timeZone: "UTC",
            month: "short",
            day: "numeric",
          });
  return (
    <>
      <div className="hc-inline-time" title={describe(s)}>
        {simple ? (
          <>
            <Chip
              label="Frequency"
              text={r.unit === "hour" && r.every > 1 ? "Every " + r.every + "h" : kinds[r.unit]}
              locked={locked}
            >
              {(close) => (
                <div className="hc-kind-list">
                  {Object.entries({ ...kinds, custom: "Custom" }).map(([value, name]) => (
                    <button
                      key={value}
                      aria-pressed={r.unit === value}
                      onClick={() => {
                        close();
                        value === "custom" ? openSchedule() : choose(value);
                      }}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </Chip>
            {["hour", "day", "week"].includes(r.unit) ? (
              <Chip
                label="Days"
                text={dayLabel(r.days)}
                title={r.days.map((d) => names[d]).join(", ")}
                locked={locked}
              >
                {(close) => <Days {...{ r, edit, close }} />}
              </Chip>
            ) : (
              <Chip label="Date" text={dateText} locked={locked}>
                {(close) =>
                  r.unit === "month" ? (
                    <label>
                      Day of month
                      <select
                        value={r.monthDay}
                        onChange={(e) => {
                          edit({ monthDay: +e.target.value });
                          close();
                        }}
                      >
                        {Array.from({ length: 31 }, (_, i) => (
                          <option key={i} value={i + 1}>
                            {i + 1}
                          </option>
                        ))}
                        <option value={-1}>Last day</option>
                      </select>
                    </label>
                  ) : r.unit === "once" ? (
                    <label>
                      Run on
                      <input
                        type="date"
                        value={r.start}
                        onChange={(e) => e.target.value && edit({ start: e.target.value })}
                      />
                    </label>
                  ) : (
                    <div className="hc-clock-row">
                      <label>
                        Month
                        <select
                          value={r.month}
                          onChange={(e) =>
                            edit({
                              month: +e.target.value,
                              monthDay: Math.min(
                                r.monthDay,
                                new Date(Date.UTC(2000, +e.target.value, 0)).getUTCDate(),
                              ),
                            })
                          }
                        >
                          {Array.from({ length: 12 }, (_, i) => (
                            <option key={i} value={i + 1}>
                              {new Date(2000, i, 1).toLocaleString("en", { month: "long" })}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Day
                        <select
                          value={r.monthDay}
                          onChange={(e) => edit({ monthDay: +e.target.value })}
                        >
                          {Array.from(
                            { length: new Date(Date.UTC(2000, r.month, 0)).getUTCDate() },
                            (_, i) => (
                              <option key={i} value={i + 1}>
                                {i + 1}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                    </div>
                  )
                }
              </Chip>
            )}
            {r.unit === "hour" ? (
              <Chip label="Hours" text={hourText} locked={locked}>
                {() => <Hours {...{ r, edit }} />}
              </Chip>
            ) : (
              <Chip label="Time" text={clock(r.time)} locked={locked}>
                {() => (
                  <label>
                    Run at
                    <input
                      type="time"
                      value={r.time}
                      onChange={(e) => e.target.value && edit({ time: e.target.value })}
                    />
                  </label>
                )}
              </Chip>
            )}
          </>
        ) : (
          <button
            disabled={locked}
            className="hc-chip hc-full-time"
            aria-label="Edit schedule"
            onClick={openSchedule}
          >
            Custom · {describe(s)}
          </button>
        )}
      </div>
      <div className="hc-next-time">
        <small title={nextRun}>
          {s.enabled ? "Next" : "Preview"}: {nextRun || "No upcoming runs"}
          {s.zone ? " · " + s.zone : ""}
        </small>
        {threads && (
          <button disabled={locked} onClick={openSchedule}>
            {rules.filter((x) => x.active).every((x) => x.research) ? "Draft only" : "Can publish"}
          </button>
        )}
      </div>
    </>
  );
}

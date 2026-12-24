import { host } from "@hermes/plugin-sdk";
import { dispatch } from "./gateway.mjs";
import { planTime } from "./schedule-ai.mjs";
import { useEffect, useRef, useState, useMemo } from "react";
import {
  holidays,
  countDay,
  zoneDate,
  formatSlot,
  allDays,
  names,
  describe,
  validateSchedule,
  rulesOf,
  preview,
} from "./schedule.mjs";
const style = `.wf-shell .sx button[aria-pressed]{transition:none}.wf-shell .sx .row>label{margin:0}.wf-shell .sx button[aria-pressed=true]:hover:not(:disabled),.wf-shell .sx button[aria-pressed=true]:focus-visible{color:var(--paper);background:var(--ink)}.wf-shell .sx button[aria-pressed=false]:hover:not(:disabled){color:var(--ink);background:var(--wash)}.wf-shell .sx .row>label.check{min-width:94px}.wf-shell .sx details>summary{padding:3px 0}.wf-shell .sx section{background:var(--paper)}.wf-shell .wf-dialog.sx{width:min(720px,95%);max-height:90%;display:flex;flex-direction:column;gap:12px;padding:20px;text-align:left;overflow:hidden}.sx .scroll{min-height:0;overflow:auto;padding:2px 6px 2px 2px;display:grid;gap:12px;grid-auto-rows:max-content}.sx section,.sx details{border:1px solid var(--line);border-radius:13px;padding:14px;display:grid;gap:10px}.sx summary{cursor:pointer;font-weight:600}.sx .row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.sx .row>label{display:grid;gap:5px;flex:1;min-width:95px;font-size:12px}.sx .row :is(input:not([type=checkbox]),select){min-width:0;width:100%;height:34px}.sx .row>label.check{display:flex;align-items:center}.sx input[type=checkbox]{width:16px;height:16px;accent-color:var(--accent)}.sx .days button{flex:1;padding:7px 4px}.wf-shell .sx button[aria-pressed=true]{background:var(--ink);color:var(--paper);border-color:var(--ink)}.sx small,.sx .hint{color:var(--dim);font-size:12px}.sx .hint{padding:10px;background:var(--wash);border-radius:10px}.sx h2{font-size:18px;margin:0}.sx .space{flex:1}.sx .error{color:var(--bad)}.sx input,.sx button,.sx select{font-variant-numeric:tabular-nums}.sx button{white-space:normal}.sx .scroll details[open]>summary{margin-bottom:10px}`;
export function Panel({ title, close, children, footer }) {
  return (
    <div className="wf-overlay">
      <style>{style}</style>
      <div
        className="wf-dialog sx"
        role="dialog"
        aria-label={title}
        aria-modal="true"
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") close();
        }}
      >
        <div className="row">
          <h2>{title}</h2>
          <span className="space" />
          <button onClick={close} aria-label="Close panel">
            ×
          </button>
        </div>
        <div className="scroll">{children}</div>
        {footer}
      </div>
    </div>
  );
}
import { threadsFlow } from "./publication.mjs";
function Rule({ r, edit, idx, remove, threads }) {
  const interval = ["minute", "hour"].includes(r.unit),
    calendar = ["month", "year"].includes(r.unit),
    cron = r.unit === "cron";
  return (
    <section>
      <div className="row">
        <b>Rule {idx + 1}</b>
        {threads && (
          <label className="check">
            <input
              type="checkbox"
              checked={!!r.research}
              onChange={(e) => edit({ research: e.target.checked })}
            />
            Research and draft only
          </label>
        )}
        <span className="space" />
        <label className="check">
          <input
            type="checkbox"
            aria-label={"Rule " + (idx + 1) + " enabled"}
            checked={r.active}
            onChange={(e) => edit({ active: e.target.checked })}
          />
          Enabled
        </label>
        <button onClick={remove}>Remove rule</button>
      </div>
      <div className="row">
        {!cron && r.unit !== "once" && (
          <label>
            Every
            <input
              aria-label="Interval"
              type="number"
              min="1"
              value={r.every || ""}
              onChange={(e) => edit({ every: +e.target.value })}
            />
          </label>
        )}
        <label>
          Repeat unit
          <select
            aria-label="Repeat unit"
            value={r.unit}
            onChange={(e) =>
              edit({
                unit: e.target.value,
                every: 1,
                extra: [],
                jitter: 0,
                month: 1,
                monthDay: 1,
                ordinal: 0,
                weekday: 1,
                days: r.days.length ? r.days : allDays,
                cron: "0 9 * * 1-5",
              })
            }
          >
            {["minute", "hour", "day", "week", "month", "year", "once", "cron"].map((u) => (
              <option key={u} value={u}>
                {u === "cron" ? "Cron" : u === "once" ? "Once" : u + (r.every === 1 ? "" : "s")}
              </option>
            ))}
          </select>
        </label>
        {cron ? (
          <label>
            Cron expression
            <input value={r.cron} onChange={(e) => edit({ cron: e.target.value })} />
          </label>
        ) : (
          <label>
            {interval ? "Start time" : "Run at"}
            <input type="time" value={r.time} onChange={(e) => edit({ time: e.target.value })} />
          </label>
        )}
        {interval && (
          <label>
            End time
            <input type="time" value={r.until} onChange={(e) => edit({ until: e.target.value })} />
          </label>
        )}
      </div>
      {cron && (
        <small>
          Minute · hour · day of month · month · weekday (0 = Sun). Numbers, ranges, lists and
          steps.
        </small>
      )}
      {calendar && (
        <div className="row">
          {r.unit === "year" && (
            <label>
              Month
              <input
                type="number"
                min="1"
                max="12"
                value={r.month}
                onChange={(e) => edit({ month: +e.target.value })}
              />
            </label>
          )}
          <label>
            On
            <select
              aria-label="Monthly pattern"
              value={r.ordinal || 0}
              onChange={(e) => edit({ ordinal: +e.target.value })}
            >
              {["Date", "First", "Second", "Third", "Fourth", "Fifth", "Last"].map((x, i) => (
                <option key={x} value={i === 6 ? -1 : i}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          {r.ordinal ? (
            <label>
              Weekday
              <select value={r.weekday} onChange={(e) => edit({ weekday: +e.target.value })}>
                {names.map((k, i) => (
                  <option value={i} key={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              Day
              <select value={r.monthDay} onChange={(e) => edit({ monthDay: +e.target.value })}>
                {Array.from({ length: 31 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
                <option value="-1">Last day</option>
              </select>
            </label>
          )}
        </div>
      )}
      <div className="row">
        <label>
          Start date
          <input
            type="date"
            value={r.start || ""}
            onChange={(e) => edit({ start: e.target.value })}
          />
        </label>
        {r.unit !== "once" && (
          <label>
            End date
            <input
              type="date"
              value={r.end || ""}
              onChange={(e) => edit({ end: e.target.value })}
            />
          </label>
        )}
      </div>
      {!cron && !interval && r.unit !== "once" && (
        <div className="row">
          {r.extra?.map((t, j) => (
            <div key={j} className="row">
              <input
                type="time"
                aria-label="Additional time"
                style={{ width: 118 }}
                value={t}
                onChange={(e) =>
                  edit({ extra: r.extra.map((v, k) => (k === j ? e.target.value : v)) })
                }
              />
              <button
                aria-label="Remove time"
                onClick={() => edit({ extra: r.extra.filter((_, k) => k !== j) })}
              >
                ×
              </button>
            </div>
          ))}
          <button onClick={() => edit({ extra: [...(r.extra || []), ""] })}>Add time</button>
        </div>
      )}
      {!calendar && !cron && r.unit !== "once" && (
        <>
          <div className="row days">
            {allDays.map((d) => (
              <button
                key={d}
                aria-pressed={r.days.includes(d)}
                onClick={() =>
                  edit({ days: allDays.filter((x) => r.days.includes(x) !== (x === d)) })
                }
              >
                {names[d]}
              </button>
            ))}
          </div>
          <div className="row">
            {Object.entries({
              "Every day": allDays,
              Weekdays: allDays.slice(0, 5),
              Weekends: [6, 0],
              "Clear days": [],
            }).map(([k, v]) => (
              <button key={k} onClick={() => edit({ days: v })}>
                {k}
              </button>
            ))}
          </div>
        </>
      )}
      {interval && (
        <label>
          Vary by up to (minutes){" "}
          <input
            type="number"
            min="0"
            max="59"
            style={{ width: 72 }}
            value={r.jitter || 0}
            onChange={(e) => edit({ jitter: +e.target.value })}
          />
        </label>
      )}
      {interval && (
        <small>
          {r.until < r.time
            ? "Ends the following day. Select the days when the window starts."
            : "Includes the end time if the interval lands on it."}
        </small>
      )}
    </section>
  );
}
import { inert, checkPolicy } from "./timers.mjs";
function Options({ s, update, flow }) {
  const local = inert(flow);
  const choice = (k, label, opts) => (
    <label>
      {label}
      <select
        aria-label={label}
        value={s[k] || "skip"}
        onChange={(e) => update({ [k]: e.target.value })}
      >
        <option value="skip">Skip</option>
        {Object.entries(opts).map(([v, name]) => (
          <option key={v} disabled={!local} value={v}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
  const num = (k, label, max, step = 1) => (
    <label key={k}>
      {label}
      <input
        type="number"
        aria-label={label}
        min="0"
        max={max}
        step={step}
        value={s[k] || ""}
        placeholder="Off"
        onChange={(e) => update({ [k]: +e.target.value })}
      />
    </label>
  );
  return (
    <>
      <details>
        <summary>Execution behaviour</summary>
        <div className="row">
          {choice("overlap", "Already running", {
            queue: "Queue up to 24",
            wait: "Wait for latest",
          })}
          {choice("missed", "Missed runs", { latest: "Catch up latest" })}
          {choice("offline", "When offline", { wait: "Wait for connection" })}
        </div>
        <small>
          {local
            ? "Delayed work expires after 24 hours. Wait keeps the latest slot only."
            : "Delayed runs are disabled for tools, teams and external actions."}
        </small>
        <div className="row">
          {num("retries", "Safe retries", 3)}
          {num("failures", "Pause after failures", 100)}
          {num("approvalMinutes", "Approval expiry (min)", 525600)}
        </div>
        <small>
          Retry only tool-free connection failures before submission. Expiry stops the run, never
          approves it.
        </small>
      </details>
      <details>
        <summary>Limits and safety</summary>
        <div className="row">
          {num("maxDay", "Runs per day", 1440)}
          {num("maxWeek", "Runs per week", 10080)}
          {num("maxRuns", "Total runs", 1000000)}
        </div>
        <div className="row">
          {num("cooldown", "Cooldown (min)", 525600)}
          {num("duration", "Timeout (min)", 10080)}
          {num("tokens", "Tokens per run", 100000000)}
          {num("usd", "USD per day", 100000, 0.01)}
        </div>
        <small>
          Scheduled runs only. Totals include previous custom schedules for this workflow. Weeks
          start Monday. Usage checks happen between calls, not during generation. One call can
          exceed the threshold. Missing usage blocks the next call.
        </small>
        {threadsFlow(flow) && (
          <div className="hint">
            Identical Threads drafts are blocked. If two rules coincide, research only takes
            priority. Full runs can publish automatically.
          </div>
        )}
      </details>
    </>
  );
}
export function ScheduleEditor({ flow, close, save, agents }) {
  const [importError, report] = useState(""),
    [importVersion, bump] = useState(0);
  const [s, set] = useState(() => ({
    ...flow.schedule,
    rules:
      !flow.schedule.rules && !flow.schedule.enabled && threadsFlow(flow)
        ? rulesOf(flow.schedule).map((r) => ({ ...r, research: true }))
        : rulesOf(flow.schedule),
    enabled: false,
    event: false,
  }));
  const update = (patch) => set((x) => ({ ...x, ...patch }));
  const issue = useMemo(() => {
    try {
      checkPolicy({ ...flow, schedule: s });
      return "";
    } catch (e) {
      return e.message;
    }
  }, [s]);
  const upcoming = useMemo(() => (issue ? [] : preview(s)), [s, issue]);
  const first = upcoming[0];
  const notice = issue || (!first ? "No future runs. Check your date range." : "");
  return (
    <Panel
      title="Edit schedule"
      close={close}
      footer={
        <>
          <small>Saving turns scheduling off. Enable separately after review.</small>
          <div className="row">
            {notice && (
              <span role="alert" className="error">
                {notice}
              </span>
            )}
            <span className="space" />
            <button onClick={close}>Cancel</button>
            <button
              className="hot"
              disabled={!!notice}
              onClick={() =>
                save({ ...s, time: s.rules.find((r) => r.active).time, frequency: "custom" })
              }
            >
              Save schedule
            </button>
          </div>
        </>
      }
    >
      <Writer
        agents={agents}
        timing={s}
        apply={(patch) => {
          bump((v) => v + 1);
          update({
            ...patch,
            rules: threadsFlow(flow)
              ? patch.rules.map((r) => ({ ...r, research: true }))
              : patch.rules,
          });
        }}
      />
      {s.rules.map((r, i) => (
        <Rule
          threads={threadsFlow(flow)}
          key={i}
          r={r}
          idx={i}
          edit={(patch) =>
            update({ rules: s.rules.map((x, j) => (j === i ? { ...x, ...patch } : x)) })
          }
          remove={() => update({ rules: s.rules.filter((_, j) => j !== i) })}
        />
      ))}
      <button
        disabled={s.rules.length >= 12}
        onClick={() =>
          update({
            rules: [
              ...s.rules,
              {
                active: true,
                unit: "day",
                every: 1,
                time: "09:00",
                until: "22:00",
                days: allDays,
                research: threadsFlow(flow),
              },
            ],
          })
        }
      >
        Add schedule
      </button>
      <div className="row">
        <label>
          Time zone
          <input
            list="sx-zones"
            aria-label="Time zone"
            placeholder={Intl.DateTimeFormat().resolvedOptions().timeZone + " (system)"}
            value={s.zone || ""}
            onChange={(e) => update({ zone: e.target.value })}
          />
        </label>
        <datalist id="sx-zones">
          {["UTC", ...Intl.supportedValuesOf("timeZone")].map((z) => (
            <option value={z} key={z} />
          ))}
        </datalist>
        <label>
          Pause until
          <input
            type="datetime-local"
            value={s.pauseUntil || ""}
            onChange={(e) => update({ pauseUntil: e.target.value })}
          />
        </label>
      </div>
      <details>
        <summary>Excluded dates and holidays · {s.exclude?.length || 0}</summary>
        <small>
          Enter local dates including any holidays you want to skip. Separate dates by commas.
        </small>
        <label>
          Import a local holiday calendar (.ics)
          <input
            type="file"
            accept=".ics"
            aria-label="Holiday calendar"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                if (file.size > 1048576) throw Error("Limit: 1 MB");
                const dates = holidays(await file.text());
                set((v) => ({
                  ...v,
                  exclude: [...new Set([...(v.exclude || []), ...dates])].sort(),
                }));
                bump((v) => v + 1);
                report("");
              } catch (e) {
                report(e.message);
              }
            }}
          />
        </label>
        {importError && <small role="alert">{importError}</small>}
        <textarea
          key={importVersion}
          aria-label="Excluded dates"
          placeholder="2027-01-01, 2027-01-02"
          defaultValue={s.exclude?.join(", ") || ""}
          onChange={(e) => update({ exclude: e.target.value.split(/[,\s]+/).filter(Boolean) })}
        />
      </details>
      <Options s={s} update={update} flow={flow} />
      {!issue && <div className="hint">{describe(s)}</div>}
      <section>
        {first && (
          <small>
            {countDay(s, zoneDate(first, s))} scheduled on {zoneDate(first, s)} before limits
          </small>
        )}
        <b>Upcoming runs · {s.zone || "System time"}</b>
        {!upcoming.length ? (
          "No upcoming runs"
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))",
              gap: 7,
              fontSize: 12,
            }}
          >
            {upcoming.map((t) => (
              <time key={+t}>{formatSlot(t, s)}</time>
            ))}
          </div>
        )}
      </section>
    </Panel>
  );
}
function Writer({ agents, timing, apply }) {
  const [q, type] = useState(""),
    [a, pick] = useState(""),
    [busy, wait] = useState(false),
    [err, warn] = useState(""),
    [draft, set] = useState(null),
    ctrl = useRef();
  useEffect(() => () => ctrl.current?.abort(), []);
  async function generate() {
    if (busy) return;
    const c = (ctrl.current = new AbortController());
    wait(true);
    warn("");
    set(null);
    try {
      const result = await planTime(
        q,
        a || agents[0]?.targetProfile,
        (n, x) =>
          dispatch(
            host,
            { status: "running", flow: { name: "Schedule builder" } },
            n,
            x,
            {},
            () => {},
            c.signal,
          ),
        timing,
      );
      if (!c.signal.aborted) set(result);
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <details>
      <summary>Describe with AI</summary>
      <small>
        English or Bahasa Melayu. One tool-free request. Replaces timing rules only. Threads drafts
        default to research only.
      </small>
      <textarea
        aria-label="Schedule request"
        maxLength={2000}
        style={{ width: "100%" }}
        disabled={busy}
        value={q}
        onChange={(e) => {
          type(e.target.value);
          set(null);
        }}
        placeholder="Every two hours, 9am to 10pm, Monday and Thursday"
      />
      <div className="row">
        <select
          aria-label="Schedule planner"
          disabled={busy}
          style={{ width: "50%" }}
          value={a || agents[0]?.targetProfile || ""}
          onChange={(e) => pick(e.target.value)}
        >
          {agents.map((x) => (
            <option key={x.targetProfile}>{x.targetProfile}</option>
          ))}
        </select>
        <button disabled={busy || !q.trim() || !agents.length} onClick={generate}>
          {busy ? "Planning..." : "Generate schedule"}
        </button>
      </div>
      {err && <small role="alert">{err}</small>}
      {draft && (
        <div className="hint">
          {describe(draft)} · {draft.zone || "System time"}
          <p>
            {preview(draft, new Date(), 5)
              .map((t) => formatSlot(t, draft))
              .join(" · ")}
          </p>
          <button
            onClick={() => {
              apply({
                ...draft,
                exclude: [...new Set([...(timing.exclude || []), ...draft.exclude])],
              });
              set(null);
            }}
          >
            Use preview
          </button>
        </div>
      )}
    </details>
  );
}

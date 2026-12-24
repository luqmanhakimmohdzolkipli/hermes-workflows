import { useState, useRef, useEffect, createContext, useContext } from "react";
import { Glyph } from "./panels.jsx";
import { labels } from "./store.mjs";
import { approvalPreview } from "./engine.mjs";
import { Icon } from "./canvas.jsx";
export { cardCSS } from "./cards-v4.mjs";

const descriptions = {
  agent: "Give a task to an agent",
  condition: "Split the path by a result",
  approval: "Wait for a human decision",
  output: "Save or send the final result",
};
export function AddMenu({ add, close }) {
  const [q, set] = useState("");
  const choices = Object.keys(descriptions).filter((k) =>
    (k + " " + descriptions[k]).includes(q.toLowerCase().trim()),
  );
  return (
    <div className="wb-menu wb-add">
      <div className="wb-search">
        <Glyph name="search" />
        <input
          aria-label="Search steps"
          autoFocus
          value={q}
          placeholder="Search steps…"
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && choices.length === 1) add(choices[0]);
          }}
        />
        <button className="ghost" aria-label="Close step menu" onClick={close}>
          <Glyph name="close" />
        </button>
      </div>
      {(!q || "ai manager".includes(q.toLowerCase())) && (
        <button className="wb-option" onClick={() => add("manager")}>
          <Icon kind="agent" />
          <span>
            AI Manager<small>Coordinate a team</small>
          </span>
        </button>
      )}
      {choices.map((k) => (
        <button
          draggable
          key={k}
          className="wb-option"
          aria-label={labels[k]}
          onClick={() => add(k)}
          onDragStart={(e) => e.dataTransfer.setData("application/x-hermes-step", k)}
          onDragEnd={close}
        >
          <Icon kind={k} />
          <span>
            {labels[k]}
            <small>{descriptions[k]}</small>
          </span>
          <Glyph name="plus" />
        </button>
      ))}
      {!choices.length && <p>No matching steps.</p>}
    </div>
  );
}

const stop = (e) => e.stopPropagation();
const validAlias = (alias) => /^[a-zA-Z0-9_.:-]{1,96}$/.test(alias || "");
const services = {
  github: "GitHub",
  slack: "Slack",
  telegram: "Telegram",
  discord: "Discord",
  email: "Email",
};
const triggers = { manual: "Manual", schedule: "Schedule", webhook: "Webhook", ...services };
const targets = { local: "Local result", notify: "Notification", channel: "Channel", ...services };
const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function Services({ choices, available }) {
  return Object.entries(choices).map(([key, name]) => (
    <option key={key} value={key} disabled={!available.includes(key)}>
      {name}
      {available.includes(key) ? "" : " · unavailable"}
    </option>
  ));
}

function Action({ children, ...props }) {
  return (
    <button className="hc-run" {...props}>
      {children}
      <Glyph name="run" size={13} />
    </button>
  );
}

import { QuickSchedule } from "./quick-schedule.jsx";
function Trigger({ n, title, locked, change, flow, io, scheduleEdit, arm, nextRun, openSchedule }) {
  const schedule = flow.schedule || {};
  const kind = n.trigger || (schedule.enabled ? "schedule" : "manual");
  const frequency = schedule.frequency || "daily";
  const available = ["manual", "schedule", ...(io?.sources || [])];
  const timed = kind === "schedule";
  const event = !timed && kind !== "manual";
  const supported = available.includes(kind);
  const enabled = schedule.enabled;
  return (
    <>
      <select
        aria-label={"Trigger: " + title}
        value={kind}
        disabled={locked}
        onChange={(e) => change({ trigger: e.target.value, topic: "" })}
      >
        <Services choices={triggers} available={available} />
      </select>
      {kind !== "manual" && (
        <div className="hc-config hc-fill">
          {timed && openSchedule ? (
            <QuickSchedule {...{ flow, locked, scheduleEdit, openSchedule, nextRun }} />
          ) : timed ? (
            <>
              <div className="hc-row">
                <select
                  aria-label={"Frequency: " + title}
                  disabled={locked}
                  value={frequency}
                  onChange={(e) => scheduleEdit({ frequency: e.target.value })}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="weekdays">Weekdays</option>
                  <option value="hourly">Hourly</option>
                </select>
                {frequency === "weekly" && (
                  <select
                    aria-label={"Weekday: " + title}
                    disabled={locked}
                    value={schedule.weekday ?? 1}
                    onChange={(e) => scheduleEdit({ weekday: Number(e.target.value) })}
                  >
                    {days.map((d, i) => (
                      <option key={d} value={i}>
                        {d}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="hc-row">
                <input
                  type="time"
                  aria-label={"Time: " + title}
                  disabled={locked}
                  value={schedule.time ?? "09:00"}
                  onChange={(e) => scheduleEdit({ time: e.target.value })}
                />
                <small title={nextRun}>
                  {nextRun ||
                    (frequency === "hourly"
                      ? "Hourly at minute " + (schedule.time || "09:00").slice(-2)
                      : "Local time")}
                </small>
              </div>
            </>
          ) : (
            <>
              <input
                aria-label={"Event alias: " + title}
                maxLength={96}
                placeholder="Event alias"
                disabled={locked || !supported}
                value={n.topic || ""}
                onChange={(e) => change({ topic: e.target.value })}
              />
              <small>
                {supported ? "Listen for matching events" : "This event source is unavailable"}
              </small>
            </>
          )}
          <button
            className="hc-toggle"
            disabled={
              locked ||
              (!enabled &&
                ((timed && schedule.time === "") || !supported || (event && !validAlias(n.topic))))
            }
            onClick={() => arm()}
          >
            {enabled ? "Disable " : "Enable "}
            {timed ? "schedule" : "event"}
          </button>
        </div>
      )}
    </>
  );
}

export const AvatarKit = createContext({});
export function Avatar({ agent, size = 22 }) {
  const { AgentMark, AgentOrb } = useContext(AvatarKit);
  const [failed, fail] = useState("");
  const profile = agent?.targetProfile;
  const source = agent?.avatar && agent.avatar !== failed ? agent.avatar : "";

  const initials = agent?.targetProfile
    .split(/[\s_.-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  const photo = source ? (
    <img src={source} alt="" draggable={false} onError={() => fail(source)} />
  ) : null;
  const fallback = photo || initials || <Glyph name="search" size={12} />;
  const named = { profile, connectionId: "local", size };
  const customOrb =
    AgentOrb && profile && agent.shape ? (
      <AgentOrb {...named} shape={agent.shape} color={agent.color} image={null} />
    ) : null;
  return (
    <span
      className="hc-avatar"
      style={{ width: size, height: size }}
      aria-hidden="true"
      data-profile={profile}
    >
      {customOrb ||
        (AgentMark && profile ? <AgentMark {...named} fallback={fallback} /> : fallback)}
    </span>
  );
}

function AgentPicker({ n, agents = [], change, locked, title, judge = false }) {
  const popup = useRef(null);
  const [query, search] = useState("");
  // Canvas handles wheel natively before React's delegated events.
  useEffect(() => {
    const panel = popup.current;
    panel.addEventListener("wheel", stop, { passive: true });
    return () => panel.removeEventListener("wheel", stop);
  }, []);
  const selected = agents.find((a) => a.targetProfile === n.agent);
  const matches = agents.filter((a) =>
    [a.targetProfile, a.role, a.model].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  function choose(agent) {
    if (locked) return;
    change(judge ? { agent, model: "", provider: "" } : { agent });
    popup.current.hidePopover();
  }
  // The top layer stays legible even on a zoomed-out or clipped board.
  function open(e) {
    const panel = popup.current;
    const anchor = e.currentTarget.getBoundingClientRect();
    panel.showPopover();
    panel.style.left =
      Math.max(8, Math.min(anchor.left, innerWidth - panel.offsetWidth - 8)) + "px";
    panel.style.top =
      Math.max(8, Math.min(anchor.bottom + 5, innerHeight - panel.offsetHeight - 8)) + "px";
    panel.querySelector("input").focus({ preventScroll: true });
  }
  return (
    <div className="hc-row hc-picker">
      <button
        disabled={locked}
        aria-label={"Search agents: " + title}
        title="Search agents"
        onClick={open}
      >
        <Avatar agent={selected} />
        <Glyph name="search" size={13} />
      </button>
      <select
        className="wb-agent"
        disabled={locked}
        aria-label={(judge ? "Judge: " : "Agent: ") + title}
        title={selected?.role || n.agent}
        value={n.agent || ""}
        onChange={(e) => choose(e.target.value)}
      >
        <option value="">{judge ? "Select judge" : "Choose agent"}</option>
        {n.agent && !selected && <option value={n.agent}>{n.agent} (offline)</option>}
        {agents.map((a) => (
          <option key={a.targetProfile} value={a.targetProfile}>
            {a.targetProfile}
          </option>
        ))}
      </select>
      {!judge && <small title={selected?.model}>{selected?.model || "Profile model"}</small>}
      <div
        ref={popup}
        popover="auto"
        className="hc-pop"
        role="dialog"
        aria-label="Agent picker"
        onToggle={(e) => {
          if (!e.currentTarget.matches(":popover-open")) search("");
        }}
        onKeyDown={(e) => {
          stop(e);
          if (e.key === "Escape") popup.current.hidePopover();
        }}
      >
        <div className="hc-row">
          <Glyph name="search" />
          <input
            value={query}
            aria-label="Search agents"
            placeholder="Search agents"
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && matches.length) choose(matches[0].targetProfile);
            }}
          />
          <button aria-label="Close agent search" onClick={() => popup.current.hidePopover()}>
            <Glyph name="close" />
          </button>
        </div>
        <div className="hc-options">
          {matches.map((a) => (
            <button key={a.targetProfile} disabled={locked} onClick={() => choose(a.targetProfile)}>
              <Avatar agent={a} size={32} />
              <span>
                {a.targetProfile}
                {a.role && <small>{a.role}</small>}
                <small>{a.model || "Profile model"}</small>
              </span>
              {a === selected && <Glyph name="check" />}
            </button>
          ))}
          {!matches.length && <p>No matching agents.</p>}
        </div>
      </div>
    </div>
  );
}

function Copy({ text, title }) {
  const [feedback, set] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      set("Copied");
    } catch {
      set("Copy failed");
    }
  }
  return (
    <button
      aria-label={"Copy result: " + title}
      title={feedback || "Copy result"}
      onClick={copy}
      onBlur={() => set("")}
    >
      <span aria-live="polite">{feedback}</span>
      {!feedback && <Glyph name="copy" size={14} />}
    </button>
  );
}

import { hasAttempt } from "./publication.mjs";
function Result({ n, title, run, entries, inspect, stepHistory }) {
  const [chosen, select] = useState(null);
  const index = Math.max(
    0,
    entries.findIndex((e) => e.record.id === chosen),
  );
  const { record, step } = entries[index] || {};
  const running = step?.status === "running";
  const output = running
    ? step.progress || "Working…"
    : step?.error || (step?.output ?? step?.input);
  const heading =
    step?.status === "failed"
      ? "Failed"
      : step?.error
        ? "Error"
        : step?.receipt
          ? "Delivered"
          : "Result";
  const stamp = record?.started ? new Date(record.started).toLocaleString() : "";
  return (
    <div className="hc-result" data-error={!!step?.error} data-delivered={!!step?.receipt}>
      <div className="hc-row">
        <small className="grow" title={stamp}>
          {heading}
          {record?.origin === "test" ? " · Test" : ""}
        </small>
        {!run && entries.length > 1 && (
          <>
            <button
              disabled={index === entries.length - 1}
              aria-label={"Previous result: " + title}
              onClick={() => select(entries[index + 1].record.id)}
            >
              ‹
            </button>
            <small title={stamp}>
              {index + 1} / {entries.length}
            </small>
            <button
              disabled={index === 0}
              aria-label={"Next result: " + title}
              onClick={() => select(entries[index - 1].record.id)}
            >
              ›
            </button>
          </>
        )}
        {!!output && <Copy key={record.id} text={output} title={title} />}
      </div>
      {step ? (
        <button
          className="wb-result"
          title={"Open in Runs · " + stamp}
          onClick={() => (stepHistory ? stepHistory(record.id, n.id) : inspect(n.id, true))}
        >
          <span>{output || "No text"}</span>
        </button>
      ) : (
        <small>{run ? "Not reached" : "No result yet"}</small>
      )}
    </div>
  );
}

function Test({ n, title, locked, testStep, valid }) {
  return (
    <Action aria-label={"Test " + title} disabled={locked || !valid} onClick={() => testStep(n)}>
      Run step
    </Action>
  );
}

function LiveActivity({ step, stopAgent, chat }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 220);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="hc-fill" style={{ overflow: "auto", fontSize: 12, overflowWrap: "anywhere" }}>
      <strong>
        {step.progress || "Starting"} ·{" "}
        {Math.max(0, Math.floor((Date.now() - step.started) / 1000))}s
      </strong>
      {step.teamLog?.slice(-5).map((row, i) => (
        <div key={i}>
          {row.agent || "You"} · {row.status || "decision"}
        </div>
      ))}
      {step.activity?.slice(-3).map((a, i) => (
        <p key={i}>
          {a.phase}: {a.name}
        </p>
      ))}
      <p>{step.stream?.slice(-180)}</p>
      <details>
        <summary>Activity details</summary>
        {step.activity?.map((a, i) => (
          <div key={i}>
            {new Date(a.time).toLocaleTimeString()} {a.phase}: {a.name}
          </div>
        ))}
        {step.stream}
      </details>
      <button onClick={() => stopAgent(step.node)}>Stop agent</button>{" "}
      {step.session && <button onClick={() => chat(step)}>Open chat</button>}
    </div>
  );
}
function Agent(props) {
  const { n, title, locked, inspect, change, agents = [] } = props;
  if (n.manager && props.live?.at === n.id && props.live.managerQuestion)
    return (
      <>
        <p>{props.live.managerQuestion}</p>
        <button onClick={props.review}>Reply to manager</button>
      </>
    );
  const current = props.live?.steps?.find((s) => s.node === n.id && s.status === "running");
  if (current && props.live.id === props.run?.id) return <LiveActivity {...props} step={current} />;
  return (
    <>
      <div
        className="hc-task hc-fill"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) e.preventDefault();
        }}
        onDrop={(e) => {
          if (e.dataTransfer.files.length) {
            e.preventDefault();
            e.stopPropagation();
            if (!locked && !n.manager) props.dropFiles(n, e.dataTransfer.files);
          }
        }}
      >
        <textarea
          className="hc-fill"
          aria-label={"Task: " + title}
          value={n.text || ""}
          disabled={locked}
          maxLength={4000}
          placeholder="Give this agent a task…"
          onChange={(e) => change({ text: e.target.value })}
        />
        <AgentPicker {...props} />
        <div className="hc-row hc-fields">
          <button
            aria-label={"Result fields: " + title}
            onClick={() => inspect(n.id)}
            title={n.fields || "Configure result fields"}
          >
            <span>{"{}"}</span>
            <small>{n.fields || "Result fields"}</small>
          </button>
          {!n.manager && (
            <button aria-label={"Attach files: " + title} onClick={() => inspect(n.id)}>
              Files {n.assets?.length || ""}
            </button>
          )}
          {n.tools && <small>Tools on</small>}
        </div>
      </div>
      <Result {...props} />
      {props.run &&
      !hasAttempt(props.run) &&
      props.run.origin !== "test" &&
      props.entries[0]?.step &&
      ["done", "waiting", "paused", "interrupted", "failed", "stopped"].includes(
        props.run.status,
      ) ? (
        <button aria-label={"Review versions: " + title} onClick={() => inspect(n.id, true)}>
          {props.run.status === "waiting" ? "Review versions" : "Retry / run from here"}
        </button>
      ) : n.manager ? (
        <button onClick={() => inspect(n.id)}>Team · {n.team?.length} workers</button>
      ) : (
        <Test
          {...props}
          valid={n.text?.trim() && agents.some((a) => a.targetProfile === n.agent)}
        />
      )}
    </>
  );
}

function Approval({ n, title, change, locked, run, live, entries, vote, review, flow }) {
  const step = entries[0]?.step;
  const waiting =
    run?.id &&
    live?.id === run.id &&
    live.status === "waiting" &&
    live.at === n.id &&
    run.status === "waiting" &&
    run.at === n.id &&
    step?.status === "waiting";
  const paths = approvalPreview(run?.flow || flow, n.id);
  return (
    <>
      {run ? (
        <div className="hc-question wb-result" style={{ height: "auto", maxHeight: 71 }}>
          {step?.question || n.text || "Approve this input?"}
        </div>
      ) : (
        <textarea
          className="hc-question"
          aria-label={"Question: " + title}
          value={n.text || ""}
          disabled={locked}
          maxLength={4000}
          placeholder="What should be reviewed?"
          onChange={(e) => change({ text: e.target.value })}
        />
      )}
      <div className="hc-review hc-fill">
        <small>{run ? "Input" : step ? "Last input" : "Input for review"}</small>
        <div className="wb-result">
          {step?.input ||
            (step ? "No text" : run ? "Not reached" : "The workflow will pause here.")}
        </div>
      </div>
      {waiting || !run ? (
        <div key={run?.id} className="wb-result hc-fill" style={{ fontSize: 13, flex: 1.5 }} tabIndex={0}>
          {paths}
          {waiting && vote ? (
            <div className="hc-row hc-vote" style={{ marginTop: 5 }}>
              <button onClick={review}>More</button>
              <button aria-label="Reject on card" onClick={() => vote(false)}>
                Reject
              </button>
              <button aria-label="Approve on card" onClick={() => vote(true)}>
                <Glyph name="check" size={14} />
                Approve
              </button>
            </div>
          ) : waiting ? (
            <button onClick={review}>Review decision</button>
          ) : null}
        </div>
      ) : (
        <small className="hc-path">{step?.status || "Not reached"}</small>
      )}
    </>
  );
}

function Condition(props) {
  const {
    n,
    title,
    models = [],
    locked,
    change,
    agents = [],
    entries,
    stepHistory,
    inspect,
  } = props;
  const op = n.op || "ai";
  const ai = op === "ai";
  const model = models.findIndex((m) => m.model === n.model && m.provider === n.provider);
  const { record, step } = entries[0] || {};
  const valid =
    (op === "nonempty" || n.text?.trim()) &&
    (!ai || agents.some((a) => a.targetProfile === n.agent));
  const decision =
    step?.port === "yes" ? "Yes path taken" : step?.port === "no" ? "No path taken" : "";
  return (
    <>
      <select
        aria-label={"Rule: " + title}
        disabled={locked}
        value={op}
        onChange={(e) => change({ op: e.target.value })}
      >
        <option value="ai">AI decision</option>
        <option value="fields">Result fields</option>
        <option value="contains">Contains</option>
        <option value="equals">Equals</option>
        <option value="starts">Starts with</option>
        <option value="nonempty">Is not empty</option>
      </select>
      {op === "nonempty" ? (
        <p className="hc-fill hc-rule">Take the Yes path when the input contains text.</p>
      ) : (
        <textarea
          className="hc-fill"
          aria-label={"Value: " + title}
          disabled={locked}
          value={n.text || ""}
          placeholder={
            ai
              ? "When should this take the Yes path?"
              : op === "fields"
                ? "score >= 80 and ready"
                : "Comparison value"
          }
          maxLength={4000}
          onChange={(e) => change({ text: e.target.value })}
        />
      )}
      {ai && (
        <div className="hc-judge">
          <AgentPicker {...props} judge />
          <select
            aria-label={"Model: " + title}
            disabled={locked}
            value={n.model ? String(model) : ""}
            onChange={(e) =>
              change(
                e.target.value === ""
                  ? { model: "", provider: "" }
                  : {
                      model: models[e.target.value].model,
                      provider: models[e.target.value].provider,
                    },
              )
            }
          >
            <option value="">Judge’s default model</option>
            {model < 0 && n.model && (
              <option disabled value="-1">
                {n.model} · unavailable
              </option>
            )}
            {models.map((item, i) => (
              <option key={i} value={i}>
                {item.model} · {item.provider}
              </option>
            ))}
          </select>
        </div>
      )}
      {step ? (
        <button
          className="hc-branch wb-result"
          title={step.error || decision || step.status}
          onClick={() => (stepHistory ? stepHistory(record.id, n.id) : inspect(n.id, true))}
        >
          <small>{step.error || decision || step.progress || step.status}</small>
          <Glyph name="next" size={12} />
        </button>
      ) : (
        <small className="hc-branch">Yes / No</small>
      )}
      <Test {...props} valid={valid} />
    </>
  );
}

function Output(props) {
  const { n, title, locked, change, io } = props;
  const target = n.target || "local";
  const network = !["notify", "local"].includes(target);
  const available = ["local", "notify", ...(io?.targets || [])];
  const supported = available.includes(target);
  return (
    <>
      <div className="hc-row hc-target">
        <select
          aria-label={"Destination: " + title}
          title={n.failure ? "Failure output (local only)" : "Destination"}
          value={target}
          disabled={locked || !!n.failure}
          onChange={(e) => change({ target: e.target.value, topic: "" })}
        >
          <Services choices={targets} available={available} />
        </select>
        {network && (
          <input
            aria-label={"Destination alias: " + title}
            placeholder="Destination alias"
            value={n.topic || ""}
            disabled={locked || !supported}
            maxLength={96}
            onChange={(e) => change({ topic: e.target.value })}
          />
        )}
      </div>
      {target !== "local" && (
        <input
          aria-label={"Title: " + title}
          value={n.subject || ""}
          disabled={locked}
          maxLength={500}
          placeholder="Title"
          onChange={(e) => change({ subject: e.target.value })}
        />
      )}
      <textarea
        className="hc-fill"
        aria-label={"Message: " + title}
        value={n.message || ""}
        disabled={locked}
        maxLength={4000}
        placeholder="Uses the input when empty"
        onChange={(e) => change({ message: e.target.value })}
      />
      <Result {...props} />
      <Test {...props} valid={supported && (!network || validAlias(n.topic))} />
    </>
  );
}

export function Card(props) {
  const { n, inspect, patch, run, check } = props;
  const title = n.title || labels[n.kind];
  const status =
    run?.steps?.findLast((s) => s.node === n.id)?.status || (!run && check ? "Check" : "");
  const [show, toggle] = useState(false);
  const manual =
    n.kind === "start" &&
    (n.trigger || (props.flow.schedule?.enabled ? "schedule" : "manual")) === "manual";
  const records = run ? [run] : props.history || (props.prior ? [props.prior] : []);
  const entries = records
    .map((record) => ({ record, step: record.steps?.findLast((s) => s.node === n.id) }))
    .filter((e) => e.step);
  const context = {
    ...props,
    entries,
    title,
    locked: !!(props.locked || run),
    change: (delta) => patch(n, delta),
  };
  return (
    <>
      <div className="wb-head hc-head">
        {n.kind === "agent" && n.agent ? (
          <Avatar
            agent={
              props.agents?.find((a) => a.targetProfile === n.agent) || { targetProfile: n.agent }
            }
            size={24}
          />
        ) : (
          <Icon kind={n.kind} />
        )}
        {n.manager ? (
          <span className="hc-kind">Manager</span>
        ) : (
          title !== labels[n.kind] && <span className="hc-kind">{labels[n.kind]}</span>
        )}
        <span className="wf-title" title={title}>
          {title}
        </span>
        {status && (
          <span className="hc-state" title={check || status}>
            {status}
          </span>
        )}
        {n.kind === "start" && !manual && !run && !!entries.length && (
          <button
            aria-label={"Toggle previous result: " + title}
            aria-pressed={show}
            title={show ? "Back to setup" : "Last result"}
            onPointerDown={stop}
            onClick={() => toggle(!show)}
          >
            <Glyph name={show ? "edit" : "history"} size={14} />
          </button>
        )}
        <button
          aria-label={"Edit " + title}
          title={run ? "Inspect result" : "Step settings"}
          onPointerDown={stop}
          onClick={() => inspect(n.id)}
        >
          <Glyph name={run ? "history" : "more"} />
        </button>
      </div>
      <div className="hc-body" onPointerDown={stop} onDoubleClick={stop}>
        {n.kind === "start" && (
          <>
            {!manual && (run || (show && entries.length)) ? (
              <Result {...context} />
            ) : (
              <Trigger {...context} />
            )}
            <Action
              disabled={props.launchDisabled ?? context.locked}
              title={run && !props.live ? "Start a new run using the current workflow" : undefined}
              onClick={() => props.launch()}
            >
              {(props.launchKind ??
                n.trigger ??
                (props.flow.schedule?.enabled ? "schedule" : "manual")) === "manual"
                ? "Run workflow"
                : "Run now"}
            </Action>
          </>
        )}
        {n.kind === "agent" && <Agent {...context} />}
        {n.kind === "approval" && <Approval {...context} />}
        {n.kind === "condition" && <Condition {...context} />}
        {n.kind === "output" && <Output {...context} />}
      </div>
    </>
  );
}

function dispatchNotice(n) {
  if (n.kind === "output") {
    if (!n.target || n.target === "local")
      return "The result will be saved in Runs. Nothing is sent.";
    if (n.target === "notify") return "This sends a real notification on this device.";
    return `This test makes a real network delivery to ${targets[n.target]} (${n.topic}). Check the destination and message before continuing.`;
  }
  if (n.kind === "condition" && n.op && n.op !== "ai") {
    return n.op === "fields"
      ? "Enter a JSON object with the fields to check. This test runs locally."
      : "The rule checks this input locally. Neither branch will run.";
  }
  return `${n.agent} will receive this input in a new chat with tools off. This may use model credits.`;
}

export function Sample({ n, close, start, initial = "" }) {
  const [text, set] = useState(initial);
  if (!["agent", "condition", "output"].includes(n.kind)) return null;
  return (
    <div className="wf-overlay">
      <div className="wf-dialog" role="dialog" aria-label="Test step">
        <h2>Test {n.title || labels[n.kind]}</h2>
        <p>{dispatchNotice(n)} No other steps will run.</p>
        {n.kind === "output" && n.message && <p>Message template: {n.message}</p>}
        {initial && <p>Prefilled from a previous input. Edit it before running if needed.</p>}
        <label>
          Sample input
          <textarea
            aria-label="Sample input"
            autoFocus
            rows={5}
            maxLength={4000}
            placeholder="Enter sample input…"
            value={text}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        {text.length > 4000 && <p role="alert">Shorten this input to 4,000 characters.</p>}
        <div className="wf-row">
          <button onClick={() => close()}>Cancel</button>
          <span className="grow" />
          <button className="hot" disabled={text.length > 4000} onClick={() => start(text)}>
            Run this step
          </button>
        </div>
      </div>
    </div>
  );
}

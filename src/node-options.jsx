import { accept, types, persistFiles, savedFile } from "./media.mjs";
import { useState, useEffect } from "react";
import { events, targets } from "./engine.mjs";
export function Extras({ n, edit, io, agents, models, refresh, flow }) {
  const ready = io.connected;
  const seen = new Set([n.id]),
    fields = new Set(["input"]);
  function upstream(id) {
    for (const [a, , b] of flow.edges)
      if (b === id && !seen.has(a)) {
        seen.add(a);
        const src = flow.nodes.find((v) => v.id === a);
        for (const k of (src?.fields || "").split(/[,\n]/)) {
          const name = k.split(":")[0].trim();
          if (/^[a-zA-Z_][\w]*$/.test(name)) fields.add(name);
        }
        upstream(a);
      }
  }
  upstream(n.id);
  const insert = (key) => (
    <label>
      Insert field
      <select
        aria-label="Insert field"
        value=""
        onChange={(e) => edit({ [key]: (n[key] || "") + "{{" + e.target.value + "}}" })}
      >
        <option value="" disabled>
          Select an input…
        </option>
        {Array.from(fields).map((k) => (
          <option key={k} value={k}>
            {k}
          </option>
        ))}
      </select>
    </label>
  );
  const field = (label, key, placeholder = "", max = 500) => (
    <label>
      {label}
      <input
        value={n[key] || ""}
        placeholder={placeholder}
        maxLength={max}
        onChange={(e) => edit({ [key]: e.target.value })}
      />
    </label>
  );
  const bridge = (
    <>
      <small>
        {ready
          ? "Connected to local workflow bridge."
          : "External services are unavailable in this public beta. Choose a local result instead."}
      </small>
      <button type="button" onClick={refresh}>
        Refresh connections
      </button>
    </>
  );
  if (n.kind === "agent")
    return (
      <>
        {insert("text")}
        {field("Answer fields", "fields", "score:number, summary:text")}
        <small>
          Optional. Use text, number, boolean or list. Later steps can use {"{{summary}}"} or check
          score ≥ 80. An invalid answer stops the run.
        </small>
      </>
    );
  if (n.kind === "condition" && n.op === "ai")
    return (
      <>
        <label>
          Judge profile
          <select
            value={n.agent || ""}
            onChange={(e) => edit({ agent: e.target.value, model: "", provider: "" })}
          >
            <option value="">Choose a profile</option>
            {agents.map((a) => (
              <option key={a.targetProfile}>{a.targetProfile}</option>
            ))}
          </select>
        </label>
        <label>
          Decision model
          <select
            value={n.model ? JSON.stringify([n.provider, n.model]) : ""}
            onChange={(e) => {
              const [provider, model] = JSON.parse(e.target.value || '["",""]');
              edit({ provider, model });
            }}
          >
            <option value="">Profile default</option>
            {models.map((m) => (
              <option
                key={m.provider + ":" + m.model}
                value={JSON.stringify([m.provider, m.model])}
              >
                {m.model} · {m.provider}
              </option>
            ))}
          </select>
        </label>
        <p>
          Ask a yes/no question. The model gets the previous result with tools off. An unclear
          decision stops this run.
        </p>
      </>
    );
  if (n.kind === "start")
    return (
      <>
        <label>
          Start from
          <select
            value={n.trigger || "manual"}
            onChange={(e) => edit({ trigger: e.target.value, topic: "" })}
          >
            {["manual", "schedule", ...events].map((t) => (
              <option key={t} value={t}>
                {t}
                {events.includes(t) && !io.sources.includes(t) ? " · disconnected" : ""}
              </option>
            ))}
          </select>
        </label>
        {events.includes(n.trigger) && (
          <>
            {field("Event topic", "topic", "orders")}
            {bridge}
            <p>
              Only new events matching this topic are processed. Tool-enabled agents are blocked for
              event runs.
            </p>
          </>
        )}
      </>
    );
  if (n.kind === "output")
    return (
      <>
        <label>
          Destination
          <select
            disabled={!!n.failure}
            value={n.target || "local"}
            onChange={(e) => edit({ target: e.target.value, topic: "" })}
          >
            {targets.map((t) => (
              <option key={t} value={t}>
                {t === "local"
                  ? "Runs only"
                  : t === "notify"
                    ? "Notification"
                    : t + (io.targets.includes(t) ? "" : " · disconnected")}
              </option>
            ))}
          </select>
        </label>
        {n.target && !["local", "notify"].includes(n.target) && (
          <>
            {field("Destination alias", "topic", "team")}
            {bridge}
          </>
        )}
        {(!n.target || n.target === "local") && (
          <label className="wf-check">
            <input
              type="checkbox"
              checked={n.failure === true}
              onChange={(e) => edit({ failure: e.target.checked })}
            />
            Mark run as failed
          </label>
        )}
        {n.failure && <p>This local output stops the run and shows the message as the reason.</p>}
        {n.failure && n.failReasons?.length > 0 && (
          <details>
            <summary>Specific reasons (first match)</summary>
            {n.failReasons.map((r, i) => (
              <label key={i}>
                {r.when}
                <textarea
                  value={r.message}
                  onChange={(e) =>
                    edit({
                      failReasons: n.failReasons.map((v, j) =>
                        i === j ? { ...v, message: e.target.value } : v,
                      ),
                    })
                  }
                />
              </label>
            ))}
          </details>
        )}
        {field("Title or subject", "subject", "Workflow name")}
        <label>
          Output message
          <textarea
            aria-label="Output message"
            rows={4}
            value={n.message || ""}
            maxLength={4000}
            onChange={(e) => edit({ message: e.target.value })}
            placeholder="Leave empty to use the incoming result"
          />
        </label>
        <p>
          Use {"{{input}}"} or an answer field such as {"{{summary}}"}. The destination is fixed,
          never chosen by a model.
        </p>
        {insert("message")}
      </>
    );
  if (n.kind === "approval")
    return (
      <>
        {insert("text")}
        <p>
          {n.rejectStops
            ? "Approve passes the original input. Reject stops the entire run."
            : "Saved review. Check the rejection path below."}{" "}
          Use {"{{input}}"} or named fields in the question.
        </p>
      </>
    );
  return null;
}
export async function fileInputs(files) {
  if (files.length > 10 || files.reduce((s, f) => s + f.size, 0) > 25000000)
    throw Error("Choose up to 10 files totalling 25 MB per agent.");
  return Promise.all(
    files.map(async (f) => {
      const ext = f.name.split(".").pop().toLowerCase();
      const mime = Object.hasOwn(types, ext) ? types[ext] : f.type || "text/plain";
      if (
        !Object.values(types).includes(mime) &&
        !/^(image\/(jpeg|png|webp|gif)|text\/(plain|csv|markdown)|application\/(json|pdf))$/.test(
          mime,
        )
      )
        throw Error("Use text, CSV, JSON, PDF, PNG, JPEG or WebP files.");
      const data = await new Promise((ok, no) => {
        const reader = new FileReader();
        reader.onload = () => ok(reader.result);
        reader.onerror = () => no(Error("Cannot read attachment."));
        reader.readAsDataURL(f);
      });
      return { name: f.name, mime, data: data.replace(/^data:[^;,]*/, "data:" + mime) };
    }),
  );
}
function Preview({ asset }) {
  const [url, set] = useState("");
  useEffect(() => {
    savedFile(asset).then(
      (f) => set(f.data),
      () => set("missing"),
    );
  }, [asset.key]);
  if (url === "missing") return "Missing local file";
  if (!url) return null;
  const style = { maxWidth: "100%", maxHeight: 130 };
  return asset.mime.startsWith("image/") ? (
    <img style={style} src={url} alt={asset.name} />
  ) : asset.mime.startsWith("video/") ? (
    <video controls style={style} src={url} />
  ) : asset.mime.startsWith("audio/") ? (
    <audio controls style={style} src={url} />
  ) : null;
}
export function Assets({ n, edit, flow, disabled }) {
  const [error, fail] = useState("");
  const assets = n.assets || [];
  async function add(list) {
    if (disabled) return;
    try {
      if (assets.length + list.length > 10) throw Error("10 files maximum");
      const refs = await persistFiles(await fileInputs(Array.from(list)));
      edit({ assets: [...assets, ...refs] });
      fail("");
    } catch (e) {
      fail(e.message);
    }
  }
  return (
    <fieldset
      disabled={disabled}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        add(e.dataTransfer.files);
      }}
      style={{ minWidth: 0, border: "1px dashed var(--border)", borderRadius: 10 }}
    >
      <legend>Files and inputs</legend>
      <label>
        Save files with {n.title}
        <input type="file" multiple accept={accept} onChange={(e) => add(e.target.files)} />
      </label>
      <small>
        Drop here. Saved locally for full runs. Removing detaches a file but keeps local history.
      </small>
      {error && <p role="alert">{error}</p>}
      {assets.map((a) => (
        <div key={a.key}>
          <Preview asset={a} />
          <button onClick={() => edit({ assets: assets.filter((x) => x.key !== a.key) })}>
            Remove {a.name}
          </button>
        </div>
      ))}
      {flow.edges
        .filter((e) => e[2] === n.id)
        .map(([k, p]) => {
          const opt = n.receive?.[k] || {},
            set = (delta) => edit({ receive: { ...n.receive, [k]: { ...opt, ...delta } } });
          return (
            <div key={k + p}>
              <b>From {flow.nodes.find((a) => a.id === k)?.title}</b>
              <label>
                <input
                  type="checkbox"
                  checked={opt.text !== false}
                  onChange={(e) => set({ text: e.target.checked })}
                />
                Text
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={!!(opt.images ?? opt.files)}
                  onChange={(e) => set({ images: e.target.checked })}
                />
                Forward images
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={!!opt.files}
                  onChange={(e) =>
                    set({ files: e.target.checked, images: !!(opt.images ?? opt.files) })
                  }
                />
                Forward other files
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={opt.structured !== false}
                  onChange={(e) => set({ structured: e.target.checked })}
                />
                Structured fields
              </label>
              <small>Turn off Text as well to exclude the raw response.</small>
              <label>
                Fields (comma separated, blank for all)
                <input
                  disabled={opt.structured === false}
                  value={opt.fields || ""}
                  onChange={(e) => set({ fields: e.target.value })}
                />
              </label>
            </div>
          );
        })}
    </fieldset>
  );
}

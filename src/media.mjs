export const accept =
  ".txt,.md,.json,.csv,.pdf,.png,.jpg,.jpeg,.gif,.webp,.docx,.xlsx,.pptx,.mp4,.mov,.webm,.mp3,.wav,.m4a";
const office = "application/vnd.openxmlformats-officedocument.";
export const types = {
  docx: office + "wordprocessingml.document",
  xlsx: office + "spreadsheetml.sheet",
  pptx: office + "presentationml.presentation",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
};
export function binaryType(name, mime, data) {
  const ext = name.split(".").pop().toLowerCase();
  if (!Object.hasOwn(types, ext) || types[ext] !== mime) return "";
  const h = atob(data.slice(0, 32));
  if (
    !(mime.startsWith(office)
      ? h.startsWith("PK\x03\x04")
      : ext === "mp3"
        ? h.startsWith("ID3") || h.charCodeAt(0) === 255
        : ext === "wav"
          ? h.startsWith("RIFF") && h.includes("WAVE")
          : ext === "webm"
            ? h.startsWith("\x1aE\xdf\xa3")
            : h.slice(4, 8) === "ftyp")
  )
    throw Error("Invalid media or Office signature.");
  return ext;
}
async function dbOp(key, file) {
  const db = await new Promise((ok, no) => {
    const q = indexedDB.open("hermes-workflow-files", 1);
    q.onupgradeneeded = () => q.result.createObjectStore("files");
    q.onsuccess = () => ok(q.result);
    q.onerror = () => no(q.error);
  });
  try {
    return await new Promise((ok, no) => {
      const tx = db.transaction("files", file === undefined ? "readonly" : "readwrite"),
        store = tx.objectStore("files"),
        q =
          file === undefined
            ? store.get(key)
            : file === null
              ? store.delete(key)
              : store.put(file, key);
      tx.oncomplete = () => ok(q.result);
      tx.onabort = () => no(tx.error);
    });
  } finally {
    db.close();
  }
}
export async function persistFiles(files) {
  return Promise.all(
    files.map(async (f) => {
      const key = crypto.randomUUID();
      await dbOp(key, f);
      return { name: f.name, key, mime: f.mime };
    }),
  );
}
export async function savedFile(ref) {
  const f = await dbOp(ref.key);
  if (!f || f.name !== ref.name) throw Error("Reattach missing file: " + ref.name);
  return f;
}
export function routed(n, inputs) {
  const texts = [],
    fields = {};
  for (const s of inputs) {
    const opt = n.receive?.[s.node] || {};
    if (opt.text !== false) texts.push(s.output);
    if (opt.structured === false) continue;
    const allowed = opt.fields?.trim() ? opt.fields.split(",").map((k) => k.trim()) : null;
    for (const [k, v] of Object.entries(s.context || {}))
      if (!allowed || allowed.includes(k)) fields[k] = v;
  }
  return {
    input:
      texts.length === 1 ? texts[0] : texts.map((s, i) => `Input ${i + 1}:\n\n${s}`).join("\n\n"),
    fields,
  };
}
export function incoming(r, n) {
  return r.flow.edges
    .filter((e) => e[2] === n.id)
    .map(([id, p]) =>
      r.steps.findLast(
        (s) => s.node === id && s.port === p && ["done", "approved"].includes(s.status),
      ),
    )
    .filter(Boolean);
}
export function forwards(opt, mime) {
  return !!(mime?.startsWith("image/") ? (opt?.images ?? opt?.files) : opt?.files);
}
export async function collect(r, n, uploads) {
  const result = [],
    seen = new Set(),
    included = new Set();
  async function visit(x, img = true, other = true) {
    if (!x || !(img || other)) return;
    const label = JSON.stringify([x.id, img, other]);
    if (seen.has(label)) return;
    seen.add(label);
    const accepts = (f) => (f.mime?.startsWith("image/") ? img : other);
    if (r.fileTargets?.includes(x.id) && !uploads?.[x.id])
      throw Error("Run attachments expired after reload. Start again with the files.");
    for (const f of uploads?.[x.id] || [])
      if (accepts(f) && !included.has(f)) {
        included.add(f);
        result.push(f);
      }
    for (const ref of x.assets || [])
      if (accepts(ref) && !included.has(ref.key)) {
        included.add(ref.key);
        result.push(await savedFile(ref));
      }
    for (const s of incoming(r, x)) {
      const opt = x.receive?.[s.node];
      if (!opt) continue;
      for (const ref of s.artifacts || [])
        if (accepts(ref) && forwards(opt, ref.mime) && !included.has(ref.key)) {
          included.add(ref.key);
          result.push(await savedFile(ref));
        }
      await visit(
        r.flow.nodes.find((a) => a.id === s.node),
        img && forwards(opt, "image/png"),
        other && !!opt.files,
      );
    }
  }
  await visit(n);
  if (
    result.length > 10 ||
    result.reduce((t, x) => t + (x.data?.split(",").pop()?.length || 0), 0) >
      4 * Math.ceil(25000000 / 3)
  )
    throw Error("Reduce combined attachments to 10 files and 25 MB.");
  return result;
}

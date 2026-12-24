const safe = (k) =>
  /^[A-Za-z_][a-zA-Z0-9_]{0,39}$/.test(k) &&
  !["__proto__", "prototype", "constructor", "input"].includes(k);
export function spec(text = "") {
  if (!text.trim()) return [];
  const names = new Set();
  return text.split(/[,\n]/).map((item) => {
    const [name, type = "text", ...tail] = item.split(":").map((x) => x.trim());
    if (
      !safe(name) ||
      names.has(name) ||
      tail.length ||
      !["text", "string", "number", "boolean", "list"].includes(type)
    )
      throw Error("Use unique fields like score:number, summary:text, ready:boolean, tags:list.");
    names.add(name);
    return { name, type };
  });
}
export function readFields(s, raw) {
  const fields = spec(s);
  if (!fields.length) return {};
  let obj;
  try {
    obj = JSON.parse(
      raw
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, ""),
    );
  } catch {
    throw Error("Expected a JSON answer with the configured fields.");
  }
  return Object.fromEntries(
    fields.map(({ name, type }) => {
      const v = obj?.[name];
      if (
        !(type === "list"
          ? Array.isArray(v) && v.every((x) => typeof x === "string")
          : type === "number"
            ? Number.isFinite(v)
            : typeof v === (type === "text" ? "string" : type))
      )
        throw Error("Missing or invalid " + type + " field: " + name);
      return [name, v];
    }),
  );
}
export function render(text, fields, input) {
  return (text || "").replace(/\{\{\s*([a-zA-Z_][\w]*)\s*\}\}/g, (_, name) => {
    if (name === "input") return input;
    if (!Object.hasOwn(fields, name)) throw Error("Unresolved field: " + name);
    return String(fields[name]);
  });
}
// No eval. Tokenize operators only outside quotes.
export function rule(expr) {
  const groups = [[]];
  let token = "",
    quote = "";
  function term() {
    const part = token.trim();
    token = "";
    const m = part.match(
      /^(not\s+)?([a-z_][\w]*)(?:\s*(>=|<=|!=|==|=|>|<|\s+contains\s+|\s+is not\s+|\s+is\s+)\s*(.+))?$/i,
    );
    if (!m || !safe(m[2]) || (m[1] && m[3]))
      throw Error("Invalid field check. Try score >= 80 and ready.");
    const op = m[3]?.trim().toLowerCase(),
      raw = m[4]?.trim() ?? "";
    if (op && !raw) throw Error("Missing comparison value.");
    groups
      .at(-1)
      .push({
        key: m[2],
        op: op || (m[1] ? "unset" : "set"),
        value: raw.replace(/^(["'])(.*)\1$/, "$2"),
      });
  }
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i];
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") quote = c;
    else if (/\s/.test(c)) {
      const split = /^\s+(and|or)(?=\s|$)/i.exec(expr.slice(i));
      if (split) {
        term();
        if (split[1].toLowerCase() === "or") groups.push([]);
        i += split[0].length - 1;
        continue;
      }
    }
    token += c;
  }
  if (quote) throw Error("Close the quote in your condition.");
  term();
  return groups;
}
export function checkFields(expr, data) {
  return rule(expr).some((g) =>
    g.every(({ key, op, value }) => {
      const x = Object.hasOwn(data, key) ? data[key] : undefined;
      const set = Array.isArray(x) ? !!x.length : typeof x === "string" ? !!x.trim() : !!x;
      if (op === "set") return set;
      if (op === "unset") return !set;
      if (x == null) return false;
      const v = value.toLowerCase();
      const a = (Array.isArray(x) ? x : [x]).map((t) => String(t).trim().toLowerCase());
      if (op === "contains") return a.some((t) => t.includes(v));
      if (typeof x === "boolean" && !["true", "yes", "false", "no"].includes(v))
        throw Error(`Invalid boolean comparison for ${key}. Use true, yes, false or no.`);
      const eq =
        typeof x === "number"
          ? x === Number(value)
          : typeof x === "boolean"
            ? x === ["true", "yes"].includes(v)
            : a.includes(v);
      if (["=", "==", "is"].includes(op)) return eq;
      if (["!=", "is not"].includes(op)) return !eq;
      const left = Array.isArray(x) ? x.length : Number(x),
        right = Number(value);
      if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
      return op === ">"
        ? left > right
        : op === "<"
          ? left < right
          : op === ">="
            ? left >= right
            : left <= right;
    }),
  );
}

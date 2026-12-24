export const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  allDays = [1, 2, 3, 4, 5, 6, 0];
const minute = 60000,
  day = 86400000,
  iso = (n) => new Date(n).toISOString().slice(0, 10),
  clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(-2));
export function legacy(s) {
  const hour = s.frequency === "hourly";
  return {
    active: true,
    unit: hour ? "hour" : "day",
    every: 1,
    days:
      s.frequency === "weekly"
        ? [s.weekday ?? 1]
        : s.frequency === "weekdays"
          ? allDays.slice(0, 5)
          : allDays,
    time: hour ? "00:" + s.time.slice(-2) : s.time || "09:00",
    until: "23:59",
  };
}
export const rulesOf = (s) => s.rules ?? [legacy(s)];
export function validateSchedule(s) {
  if (!s.rules) return;
  if (s.zone) formatter(s.zone);
  if (
    s.exclude &&
    (!Array.isArray(s.exclude) ||
      s.exclude.length > 730 ||
      s.exclude.some((x) => !Number.isFinite(Date.parse(x)) || iso(Date.parse(x)) !== x))
  )
    throw Error("Use YYYY-MM-DD for excluded dates.");
  if (
    !Array.isArray(s.rules) ||
    !s.rules.length ||
    s.rules.length > 12 ||
    !s.rules.some((r) => r.active)
  )
    throw Error("Enable at least one rule.");
  for (const r of s.rules) {
    if (
      typeof r.active !== "boolean" ||
      (r.research !== undefined && typeof r.research !== "boolean") ||
      new Set(r.days).size !== r.days.length
    )
      throw Error("Check enabled rules.");
    if (!r.active) continue;
    if (r.unit === "cron") parseCron(r.cron);
    if (
      r.jitter != null &&
      (!Number.isInteger(r.jitter) ||
        r.jitter < 0 ||
        r.jitter > 59 ||
        (r.jitter > 0 &&
          (!["minute", "hour"].includes(r.unit) ||
            r.jitter >= r.every * (r.unit === "hour" ? 60 : 1))))
    )
      throw Error("Variation must be less than the interval and below 60 minutes.");
    if (["month", "year"].includes(r.unit)) {
      if (r.unit === "year" && (!Number.isInteger(r.month) || r.month < 1 || r.month > 12))
        throw Error("Choose a month.");
      if (
        r.unit === "year" &&
        !r.ordinal &&
        r.monthDay > new Date(Date.UTC(2000, r.month, 0)).getUTCDate()
      )
        throw Error("That date is not in the selected month.");
      if (
        r.ordinal
          ? !([-1, 1, 2, 3, 4, 5].includes(r.ordinal) && allDays.includes(r.weekday))
          : !(
              r.monthDay === -1 ||
              (Number.isInteger(r.monthDay) && r.monthDay >= 1 && r.monthDay <= 31)
            )
      )
        throw Error("Choose a day of the month.");
    }
    const validDate = (v) =>
      /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && iso(Date.parse(v)) === v;
    if (
      (r.start && !validDate(r.start)) ||
      (r.end && !validDate(r.end)) ||
      (r.end && r.start && r.end < r.start)
    )
      throw Error("Check start and end dates.");
    if (
      (r.unit === "once" || (["day", "week", "month", "year"].includes(r.unit) && r.every > 1)) &&
      !r.start
    )
      throw Error("Choose a start date.");
    if (
      r.extra &&
      (!Array.isArray(r.extra) || r.extra.length > 23 || r.extra.some((t) => !clock.test(t)))
    )
      throw Error("Check additional times.");
    if (
      !["hour", "minute", "day", "once", "week", "month", "year", "cron"].includes(r.unit) ||
      !Number.isInteger(r.every) ||
      r.every < 1 ||
      r.every > 1440 ||
      !clock.test(r.time) ||
      !clock.test(r.until)
    )
      throw Error("Choose a valid interval and times.");
    if (!Array.isArray(r.days) || !r.days.length || r.days.some((d) => !allDays.includes(d)))
      throw Error("Choose at least one day.");
  }
}
function wall(t, s) {
  const d = new Date(t);
  if (!s.zone)
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes());
  const p = Object.fromEntries(
    formatter(s.zone)
      .formatToParts(d)
      .map((o) => [o.type, +o.value]),
  );
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
}
function instant(w, s) {
  const d = new Date(w);
  if (!s.zone)
    return new Date(
      d.getUTCFullYear(),
      d.getUTCMonth(),
      d.getUTCDate(),
      d.getUTCHours(),
      d.getUTCMinutes(),
    ).getTime();
  for (const delta of [-day, 0, day]) {
    const t = w + (w + delta - wall(w + delta, s));
    if (wall(t, s) === w) return t;
  }
  return NaN;
}
function times(r, date) {
  const dateKey = iso(date),
    wd = new Date(date).getUTCDay();
  if (!r.active || (r.start && dateKey < r.start) || (r.end && dateKey > r.end)) return [];
  if (r.unit === "once") return r.start === dateKey ? [mins(r.time)] : [];
  const dateObj = new Date(date);
  if (r.unit === "cron") return parseCron(r.cron)(dateObj);
  if (r.unit === "month" || r.unit === "year") {
    const m = dateObj.getUTCMonth(),
      y = dateObj.getUTCFullYear(),
      a = new Date(r.start || date),
      diff = y - a.getUTCFullYear(),
      dom = dateObj.getUTCDate(),
      last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    if (
      r.unit === "year"
        ? diff % r.every || r.month !== m + 1
        : (diff * 12 + m - a.getUTCMonth()) % r.every
    )
      return [];
    if (
      r.ordinal
        ? wd !== r.weekday ||
          (r.ordinal === -1 ? dom + 7 <= last : Math.ceil(dom / 7) !== r.ordinal)
        : r.monthDay === -1
          ? dom !== last
          : dom !== r.monthDay
    )
      return [];
    return [mins(r.time), ...(r.extra || []).map(mins)];
  }
  if (!r.days.includes(wd)) return [];
  const elapsed = r.start ? (date - Date.parse(r.start)) / day : 0;
  if (
    (r.unit === "day" && elapsed % r.every) ||
    (r.unit === "week" &&
      Math.floor((elapsed + ((new Date(r.start || date).getUTCDay() + 6) % 7)) / 7) % r.every)
  )
    return [];
  const start = mins(r.time);
  if (["day", "week"].includes(r.unit)) return [start, ...(r.extra || []).map(mins)];
  const step = r.every * (r.unit === "hour" ? 60 : 1);
  const end = mins(r.until);
  const slots = [];
  for (let m = start; m <= (end < start ? end + 1440 : end); m += step) slots.push(m);
  return slots;
}
function candidates(s, date) {
  if (s.exclude?.includes(iso(date))) return [];
  const slots = new Set();
  for (const r of s.rules)
    for (const offset of [0, -1])
      for (const m of s.exclude?.includes(iso(date + offset * day))
        ? []
        : varied(r, date + offset * day)) {
        const n = m + offset * 1440;
        if (n >= 0 && n < 1440) slots.add(n);
      }
  return [...slots].sort((a, b) => a - b).map((m) => date + m * minute);
}
const key = (w) => new Date(w).toISOString().slice(0, 16);
export function match(s, d) {
  try {
    validateSchedule(s);
    const w = wall(d, s);
    return !blocked(s, w) &&
      instant(w, s) === Math.floor(+d / minute) * minute &&
      candidates(s, Math.floor(w / day) * day).includes(w)
      ? key(w)
      : null;
  } catch {
    return null;
  }
}
function blocked(s, w) {
  return s.last === key(w) || s.skip === key(w) || (s.pauseUntil && key(w) < s.pauseUntil);
}
export function preview(s, now = new Date(), count = 10, through = Infinity) {
  validateSchedule(s);
  const w = wall(now, s),
    baseDay = Math.floor(w / day) * day,
    first = Math.max(
      baseDay,
      Math.min(...s.rules.filter((r) => r.active).map((r) => Date.parse(r.start) || baseDay)),
    ),
    out = [];
  const last = Math.min(
    through,
    first + day * 366 * 12,
    Math.max(
      ...s.rules
        .filter((r) => r.active)
        .map((r) =>
          r.unit === "once" ? Date.parse(r.start) : r.end ? Date.parse(r.end) + day : Infinity,
        ),
    ),
  );
  for (let date = first; date <= last; date += day) {
    for (const slot of candidates(s, date)) {
      if (slot <= w || blocked(s, slot)) continue;
      const t = instant(slot, s);
      if (t > now && wall(t, s) === slot) out.push(new Date(t));
      if (out.length === count) return out;
    }
  }
  return out;
}
export function describe(s) {
  return rulesOf(s)
    .filter((r) => r.active)
    .map((r) => summary(r) + (r.research ? " · Research only" : ""))
    .join(" / ");
}
const formatters = new Map();
function formatter(zone) {
  if (!formatters.has(zone)) {
    if (formatters.size > 32) formatters.clear();
    formatters.set(
      zone,
      new Intl.DateTimeFormat("en-GB", {
        timeZone: zone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }),
    );
  }
  return formatters.get(zone);
}
export function zoneDate(t, s) {
  return iso(wall(t, s));
}
export function stampKey(t, s) {
  return key(wall(t, s));
}
export function formatSlot(t, s) {
  return t
    ? t.toLocaleString("en-GB", {
        timeZone: s.zone || undefined,
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
    : "No upcoming runs";
}
const cronCache = new Map();
function parseCron(expr = "") {
  if (cronCache.has(expr)) return cronCache.get(expr);
  const fields = expr.trim().split(/\s+/);
  if (fields.length !== 5 || expr.length > 120) throw Error("Use five numeric cron fields.");
  const parts = fields.map((str, i) => {
    const min = [0, 0, 1, 1, 0][i],
      max = [59, 23, 31, 12, 7][i],
      vals = new Set();
    for (const piece of str.split(",")) {
      const m = /^(\*|\d{1,2})(?:-(\d{1,2}))?(?:\/(\d{1,2}))?$/.exec(piece);
      if (!m || (m[1] === "*" && m[2])) throw Error("Check cron syntax.");
      const a = m[1] === "*" ? min : +m[1],
        b = m[2] ? +m[2] : m[1] === "*" || m[3] ? max : a,
        k = +(m[3] ?? 1);
      if (a < min || a > b || b > max || !k) throw Error("Cron value out of range.");
      for (let v = a; v <= b; v += k) vals.add(i === 4 && v === 7 ? 0 : v);
    }
    return vals;
  });
  const [mi, h, dom, mon, dow] = parts;
  const minutes = [...h].flatMap((x) => [...mi].map((y) => x * 60 + y));
  const fn = (d) => {
    const a = dom.has(d.getUTCDate()),
      b = dow.has(d.getUTCDay());
    return mon.has(d.getUTCMonth() + 1) &&
      (fields[2] === "*" || fields[4] === "*" ? a && b : a || b)
      ? minutes
      : [];
  };
  if (cronCache.size > 64) cronCache.clear();
  cronCache.set(expr, fn);
  return fn;
}
function varied(r, date) {
  const raw = times(r, date);
  if (!r.jitter) return raw;
  const limit = mins(r.until) + (r.until < r.time ? 1440 : 0);
  return raw.map((m) => {
    let h = ((date / day) * 1440 + m) | 0;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    return m + (Math.abs(h) % (1 + Math.min(r.jitter, limit - m)));
  });
}
export function summary(r) {
  const dates = [r.start && "from " + r.start, r.end && "through " + r.end]
      .filter(Boolean)
      .join(" "),
    days = r.days.length === 7 ? "Every day" : r.days.map((d) => names[d]).join(", "),
    at = [r.time, ...(r.extra || [])].join(", ");
  const every = "Every " + (r.every === 1 ? r.unit : r.every + " " + r.unit + "s");
  if (r.unit === "once") return `${r.start} · ${r.time}`;
  if (r.unit === "cron") return "Cron " + r.cron + " " + dates;
  if (["month", "year"].includes(r.unit))
    return [
      every,
      r.unit === "year" ? "month " + r.month : "",
      r.ordinal
        ? `${r.ordinal === -1 ? "Last" : r.ordinal} ${names[r.weekday]}`
        : r.monthDay === -1
          ? "Last day"
          : "Day " + r.monthDay,
      at,
      dates,
    ]
      .filter(Boolean)
      .join(" · ");
  return [
    days,
    ["hour", "minute"].includes(r.unit)
      ? `${every} · ${r.time} to ${r.until}`
      : (r.every > 1 ? every + " · " : "") + at,
    dates,
    r.jitter ? "up to +" + r.jitter + " min" : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

export function countDay(s, date) {
  const t = Date.parse(date);
  return candidates({ ...s, rules: rulesOf(s) }, t).filter(
    (w) =>
      s.skip !== key(w) &&
      (!s.pauseUntil || key(w) >= s.pauseUntil) &&
      Number.isFinite(instant(w, s)),
  ).length;
}
export function holidays(body) {
  if (typeof body !== "string" || body.length > 1048576)
    throw Error("Use a holiday calendar up to 1 MB.");
  const dates = new Set();
  const date = (str) => {
    const key = str.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
    const ms = Date.parse(key);
    if (!Number.isFinite(ms) || iso(ms) !== key) throw Error("Invalid holiday date.");
    return ms;
  };
  const raw = body.replace(/\r?\n[ \t]/g, "").replace(/\r/g, "");
  if (/^(RRULE|RDATE|EXDATE|RECURRENCE-ID)[;:]/im.test(raw))
    throw Error("Export recurring holidays as individual all-day events.");
  for (const [block] of raw.matchAll(/^BEGIN:VEVENT\n[\s\S]*?^END:VEVENT$/gim)) {
    if (/^STATUS:CANCELLED$/im.test(block)) continue;
    const from = block.match(/^DTSTART(?:;VALUE=DATE)?:(\d{8})$/im),
      end = block.match(/^DTEND(?:;VALUE=DATE)?:(\d{8})$/im);
    if (!from || /^DURATION[:;]/im.test(block) || (!end && /^DTEND[:;]/im.test(block)))
      throw Error("Use all-day holiday events only.");
    const a = date(from[1]),
      b = end ? date(end[1]) : a + day;
    if (b <= a || b - a > day * 366) throw Error("Invalid holiday span.");
    for (let t = a; t < b; t += day) {
      dates.add(iso(t));
      if (dates.size > 730) throw Error("Limit: 730 dates.");
    }
  }
  if (!dates.size) throw Error("No all-day events found.");
  return [...dates].sort();
}

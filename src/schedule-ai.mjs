import { validateSchedule, preview, zoneDate } from "./schedule.mjs";
const instruction = `Translate the owner's scheduling request (English or Bahasa Melayu) into a timing draft only. Never perform the task. Return JSON only. Example: {"rules":[{"active":true,"unit":"hour","every":1,"days":[1,2,3,4,5,6,0],"time":"09:00","until":"22:00"}]}. Each rule requires active=true, unit=minute|hour|day|week|month|year|once, every positive integer, days (Sunday=0), time and until HH:mm inclusive (use 23:59 if not applicable). Sat through Wed = [6,0,1,2,3]. Optional fields start,end are YYYY-MM-DD inclusive, extra is a list of HH:mm for multiple daily times, month 1-12, monthDay 1-31 or -1 last, ordinal 1-5 or -1 with weekday 0-6. Use a start date for once or intervals longer than one day/week/month/year. Optional root zone is an IANA name, exclude is an array of explicit dates only. Do not invent holidays. If unclear return {"question":"one short question"}.`;
const only = (o, keys) =>
  o &&
  typeof o === "object" &&
  !Array.isArray(o) &&
  Object.keys(o).every((k) => keys.split(" ").includes(k));
export async function planTime(goal, agent, ask, current = {}) {
  if (!agent || !goal?.trim() || goal.length > 2000)
    throw Error("Choose an agent and describe the timing.");
  if (/public holidays?|bank holidays?|cuti (?:umum|awam)/i.test(goal) && !current.exclude?.length)
    throw Error("Add local holiday dates under Exceptions first.");
  const raw = await ask(
    {
      kind: "agent",
      agent,
      tools: false,
      requireNoTools: true,
      title: "Schedule planner",
      text: instruction,
    },
    JSON.stringify({
      goal,
      today: zoneDate(new Date(), current),
      zone: current.zone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  );
  let data;
  try {
    data = JSON.parse(
      raw
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/```$/, ""),
    );
  } catch {
    throw Error("Expected a JSON schedule. Try simpler wording.");
  }
  if (typeof data?.question === "string") throw Error(data.question.slice(0, 240));
  if (
    !only(data, "rules zone exclude") ||
    !Array.isArray(data.rules) ||
    (data.zone != null && typeof data.zone !== "string") ||
    (data.exclude && !Array.isArray(data.exclude)) ||
    data.rules.some(
      (r) =>
        !only(
          r,
          "active unit every days time until start end extra month monthDay ordinal weekday",
        ) ||
        r.active !== true ||
        r.unit === "cron",
    )
  )
    throw Error("Unexpected draft. Only timing rules are accepted.");
  const draft = {
    enabled: false,
    rules: data.rules,
    zone: data.zone || current.zone || "",
    exclude: [...new Set([...(current.exclude || []), ...(data.exclude || [])])],
  };
  validateSchedule(draft);
  if (!preview(draft, new Date(), 1).length) throw Error("No future dates in this draft.");
  return draft;
}

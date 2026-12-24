// Only the Threads publication contract has this post -> verify pair.
export function threadsFlow(flow) {
  const nodes = flow?.nodes || [];
  return (
    nodes.some((n) => n.id === "publish" && n.kind === "agent") &&
    nodes.some((n) => n.id === "verify" && n.kind === "agent") &&
    nodes.some((n) => n.id === "posted" && n.kind === "condition") &&
    nodes.some((n) => n.id === "verified" && n.kind === "condition")
  );
}
export function canonicalPost(link, account) {
  if (
    typeof link !== "string" ||
    typeof account !== "string" ||
    !/^@[A-Za-z0-9_.]{1,30}$/.test(account)
  )
    return false;
  try {
    const parsed = new URL(link);
    const pieces = parsed.pathname.split("/");
    return (
      parsed.origin === "https://www.threads.com" &&
      pieces.length === 4 &&
      pieces[1] === account &&
      pieces[2] === "post" &&
      /^[A-Za-z0-9_-]{1,64}$/.test(pieces[3]) &&
      link === parsed.origin + parsed.pathname
    );
  } catch {
    return false;
  }
}
export function publication(run) {
  if (run?.origin === "verification") {
    const p = run.postProof;
    return p?.copy?.trim() && canonicalPost(p.link, p.account) ? p : null;
  }
  if (!threadsFlow(run?.flow) || run.origin === "test") return null;
  const step = run.steps.find((s) => s.node === "publish");
  if (
    !step ||
    step.status !== "done" ||
    step.fields?.state !== "POSTED" ||
    !step.fields?.receipt?.trim()
  )
    return null;
  const { link } = step.fields;
  const { account, copy, ready } = step.prior || {};
  if (ready !== true || !copy?.trim() || !canonicalPost(link, account)) return null;
  const gate = run.flow.nodes.find((n) => n.id === "posted");
  if (!gate.text.includes("https://www.threads.com/" + account + "/post/")) return null;
  return { link, copy, account };
}

// The public build does not dispatch the private verification workflow.
export function verificationCall() {
  throw Error("Legacy publication workflows are unavailable here. Do not repost.");
}

export function hasAttempt(r) {
  return (
    r?.origin === "verification" ||
    (!!r && r.origin !== "test" && threadsFlow(r.flow) && r.steps.some((s) => s.node === "publish"))
  );
}
export function outcome(r) {
  if (
    !hasAttempt(r) ||
    !["failed", "interrupted", "stopped", "published_warning", "unknown"].includes(r.status)
  )
    return r;
  if (["published_warning", "unknown"].includes(r.status)) return r;
  const pub = r.steps.find((s) => s.node === "publish");
  const desc = (r.error || "").trim();
  if (publication(r)) {
    const details = r.steps.findLast((s) => s.node === "verify")?.fields?.verification || desc;
    const why = details.includes("URL targets a private or internal address")
      ? "The browser blocked the independent check."
      : details;
    return {
      ...r,
      status: "published_warning",
      error: ("Do not repost. Independent verification was not completed. " + why)
        .trim()
        .slice(0, 500),
    };
  }
  if (!pub || ["BLOCKED", "DUPLICATE", "FAILED"].includes(pub.fields?.state)) return r;
  if (pub.fields?.state || pub.submitting || pub.session || pub.status === "done")
    return {
      ...r,
      status: "unknown",
      error: ("Publication not confirmed. Do not retry until you check Threads. " + desc).slice(
        0,
        500,
      ),
    };
  return r;
}

export function canRecheck() { return false; }
export function readbackGraph() { return verificationCall(); }

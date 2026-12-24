// The optional, private connector install replaces the marker in its local bundle only.
export function createIO(host, key = "WF_LOCAL_PAIRING_V4", request = globalThis.fetch) {
  async function call(path, body, signal) {
    if (!key || key.startsWith("WF_LOCAL_"))
      throw Error("Connect the local workflow bridge first.");
    const timeout = AbortSignal.timeout(body ? 45000 : 4500);
    try {
      const r = await request("http://127.0.0.1:18746/v1/" + path, {
        headers: {
          Authorization: "Bearer " + key,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        method: body ? "POST" : "GET",
        body: body ? JSON.stringify(body) : undefined,
        redirect: "error",
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (!r.ok) throw Error();
      return await r.json();
    } catch {
      throw Error(
        body
          ? "Delivery not confirmed. Check the destination before another run."
          : "Workflow bridge unavailable. Check the local connection.",
      );
    }
  }
  return {
    background: (body) =>
      call("background", body).catch(() => {
        throw Error(
          "Background connector unavailable in this beta.",
        );
      }),
    status: () => call("status"),
    read: (source, topic, after) => call("events?" + new URLSearchParams({ source, topic, after })),
    async deliver(job, signal) {
      if (signal?.aborted) throw Error("Run stopped");
      if (job.target === "notify") {
        host.notify({ kind: "info", message: job.subject + " · " + job.text });
        return { ok: true, receipt: "Hermes notification" };
      }
      const ack = await call("send", job, signal);
      if (ack?.ok !== true || !ack.receipt)
        throw Error("Delivery not confirmed. Check the destination before another run.");
      return ack;
    },
  };
}

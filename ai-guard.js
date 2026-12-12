// Who may spend the server's Anthropic key through /api/ai, and on what.
//
// Every request through the proxy is paid for with the server's own key, so it
// takes only the requests the planner page makes — from a page on this site, a
// few short text messages — at the pace one person planning their week would
// go. Kept apart from server.js as plain values in and out, like
// daily-meal-plan.js, so the rules can be tested without a socket or the API.

const MAX_MESSAGES = 8;
const MAX_TEXT = 8000;
const MAX_SYSTEM = 2000;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/**
 * The request to send upstream, rebuilt rather than forwarded: the client picks
 * the prompt, not the model, the token budget, the effort, or any header.
 *
 * @returns {{payload: object} | {error: string}}
 */
export function aiPayload(body, model) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Invalid request body." };
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!messages.length) return { error: "No messages to send." };
  if (messages.length > MAX_MESSAGES) return { error: "Too many messages." };
  const textOnly = messages.every((m) => m && (m.role === "user" || m.role === "assistant")
    && typeof m.content === "string" && m.content && m.content.length <= MAX_TEXT);
  if (!textOnly) return { error: "Each message must be a short piece of text." };
  if (body.system !== undefined && (typeof body.system !== "string" || body.system.length > MAX_SYSTEM)) {
    return { error: "The system prompt must be a short piece of text." };
  }
  const payload = {
    model,
    // The model thinks before it answers and that counts against max_tokens, so the
    // ceiling leaves room for both; low effort keeps short planning answers cheap.
    max_tokens: Math.min(Math.max(Number(body.max_tokens) || 4000, 1), 8000),
    output_config: { effort: "low" },
    messages: messages.map(({ role, content }) => ({ role, content })),
  };
  if (body.system) payload.system = body.system;
  return { payload };
}

/**
 * Whether a request was sent by a page on this same site. Browsers always send
 * Origin on a POST, so this keeps other sites from spending the key through
 * their visitors' browsers; a script can forge it, which is what the rate
 * limit below is for.
 */
export function sameOrigin(headers) {
  const host = headers["x-forwarded-host"] || headers.host;
  try { return !!host && new URL(headers.origin).host === host; } catch { return false; }
}

/**
 * The address a request came from. Behind a proxy that is the last entry the
 * proxy appended to X-Forwarded-For; a client can add entries of its own in
 * front, but not after it. Where nothing sits in front of the server, a client
 * could send that header itself, which is why there is also a daily cap.
 */
export function clientAddress(request) {
  const forwarded = String(request.headers["x-forwarded-for"] || "").split(",").map((v) => v.trim()).filter(Boolean);
  return forwarded.at(-1) || request.socket?.remoteAddress || "unknown";
}

/**
 * A per-address hourly limit and a cap on the whole server's requests per UTC
 * day, which bounds what the key can be made to spend whoever is asking.
 */
export function createAiLimiter({ perHour = 20, perDay = 200, now = () => Date.now() } = {}) {
  const clients = new Map();
  let day = null;
  let dayCount = 0;
  return function allow(client) {
    const t = now();
    const today = Math.floor(t / DAY);
    if (today !== day) { day = today; dayCount = 0; }
    if (dayCount >= perDay) return { ok: false, error: "The planner's AI allowance for today is used up. Try again tomorrow." };
    for (const [id, entry] of clients) if (t - entry.start >= HOUR) clients.delete(id);
    const entry = clients.get(client) || { start: t, count: 0 };
    if (entry.count >= perHour) return { ok: false, error: "Too many AI requests from here. Try again in a little while." };
    entry.count++;
    clients.set(client, entry);
    dayCount++;
    return { ok: true };
  };
}

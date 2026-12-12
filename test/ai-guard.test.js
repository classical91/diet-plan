import test from "node:test";
import assert from "node:assert/strict";
import { aiPayload, clientAddress, createAiLimiter, sameOrigin } from "../ai-guard.js";

const model = "claude-test";
const ask = { max_tokens: 1200, system: "Be brief.", messages: [{ role: "user", content: "Plan my week." }] };

test("the planner's own requests are rebuilt with the server's model and a capped budget", () => {
  const { payload, error } = aiPayload({ ...ask, model: "something-pricier", max_tokens: 99999, output_config: { effort: "max" }, tools: [{}] }, model);
  assert.equal(error, undefined);
  assert.deepEqual(payload, { model, max_tokens: 8000, output_config: { effort: "low" }, system: "Be brief.", messages: ask.messages });
});

test("anything other than a few short text messages is refused", () => {
  const long = "x".repeat(8001);
  for (const body of [
    null, [], {},
    { messages: [] },
    { messages: Array(9).fill(ask.messages[0]) },
    { messages: [{ role: "system", content: "hi" }] },
    { messages: [{ role: "user", content: [{ type: "image" }] }] },
    { messages: [{ role: "user", content: long }] },
    { ...ask, system: long },
  ]) assert.ok(aiPayload(body, model).error, JSON.stringify(body)?.slice(0, 60));
});

test("only a page on this site may call the proxy", () => {
  assert.equal(sameOrigin({ host: "nutrimind.app", origin: "https://nutrimind.app" }), true);
  assert.equal(sameOrigin({ host: "internal:8080", "x-forwarded-host": "nutrimind.app", origin: "https://nutrimind.app" }), true);
  assert.equal(sameOrigin({ host: "nutrimind.app", origin: "https://elsewhere.example" }), false);
  assert.equal(sameOrigin({ host: "nutrimind.app" }), false);
  assert.equal(sameOrigin({ host: "nutrimind.app", origin: "null" }), false);
});

test("a client is known by the address the last proxy saw", () => {
  assert.equal(clientAddress({ headers: { "x-forwarded-for": "6.6.6.6, 1.2.3.4" }, socket: { remoteAddress: "10.0.0.1" } }), "1.2.3.4");
  assert.equal(clientAddress({ headers: {}, socket: { remoteAddress: "10.0.0.1" } }), "10.0.0.1");
});

test("each address gets an hourly allowance, and the whole server a daily one", () => {
  let t = Date.UTC(2026, 0, 5, 9);
  const allow = createAiLimiter({ perHour: 2, perDay: 3, now: () => t });
  assert.equal(allow("a").ok, true);
  assert.equal(allow("a").ok, true);
  assert.equal(allow("a").ok, false);
  assert.equal(allow("b").ok, true);
  // Three requests today: nobody gets a fourth, however new their address.
  assert.match(allow("c").error, /today/);
  t += 24 * 60 * 60 * 1000;
  assert.equal(allow("a").ok, true);
});

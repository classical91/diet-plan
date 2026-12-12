import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { createDinnerSync, hashSyncCode, normalizePlan, sslFor } from "../dinner-sync.js";

const code = "desktop-mobile-private-code-123";
const plan = { selectedDay: "tue", days: { tue: { dinner: { name: "Salmon rice" } } }, foodLists: { night: ["Salmon rice", "Salmon rice", "  "] } };

function request(method, body, syncCode = code) {
  const stream = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  stream.method = method;
  stream.headers = { "x-sync-code": syncCode };
  return stream;
}

function capture() {
  const output = {};
  return { output, sendJson(_response, status, payload) { output.status = status; output.payload = payload; } };
}

test("normalizes planner data without duplicating food-list entries", () => {
  const value = normalizePlan(plan);
  assert.equal(value.selectedDay, "tue");
  assert.equal(value.days.tue.dinner.name, "Salmon rice");
  assert.deepEqual(value.foodLists.night, ["Salmon rice"]);
  assert.deepEqual(value.foodLists.morning, []);
});

test("carries the week-fill settings across devices", () => {
  const gen = { batch: "2", lunch: true };
  assert.deepEqual(normalizePlan({ ...plan, gen }).gen, gen);
  assert.equal(normalizePlan({ ...plan, gen: "simple" }).gen, undefined);
});

test("carries the reader's own dinner list across devices", () => {
  const dinners = [{ id: "pizza", name: "Frozen pizza", sides: [], on: [] }, { id: "d1", name: "Curry", sides: ["rice"], on: ["rice"] }];
  assert.deepEqual(normalizePlan({ ...plan, dinners, v: 4 }).dinners, dinners);
  assert.equal(normalizePlan({ ...plan, dinners, v: 4 }).v, 4);
  // A plan saved before the lists became editable carries no dinner list at all.
  assert.equal(normalizePlan(plan).dinners, undefined);
  assert.equal(normalizePlan(plan).v, undefined);
});

test("drops dinner entries that are not objects and caps the list", () => {
  assert.deepEqual(normalizePlan({ ...plan, dinners: ["Curry", null, 7, ["x"]] }).dinners, []);
  assert.equal(normalizePlan({ ...plan, dinners: Array.from({ length: 250 }, (_, i) => ({ name: "d" + i })) }).dinners.length, 100);
  assert.equal(normalizePlan({ ...plan, dinners: "Curry" }).dinners, undefined);
});

test("hashes private sync codes before database lookup", () => {
  assert.equal(hashSyncCode(code).length, 64);
  assert.equal(hashSyncCode(code), hashSyncCode(code));
  assert.notEqual(hashSyncCode(code), code);
});

test("reports sync as unconfigured without DATABASE_URL", () => {
  assert.equal(createDinnerSync({ databaseUrl: "" }).configured, false);
});

test("first-device import inserts revision one", async () => {
  const calls = [];
  const pool = { async query(sql, values) { calls.push({ sql, values }); return calls.length === 1 ? { rowCount: 0 } : { rowCount: 1, rows: [{ revision: "1", updated_at: new Date() }] }; } };
  const sync = createDinnerSync({ pool });
  const result = capture();
  await sync.handle(request("PUT", { plan, revision: 0 }), {}, result.sendJson);
  assert.equal(result.output.status, 200);
  assert.equal(result.output.payload.revision, 1);
  assert.equal(calls[1].values[0], hashSyncCode(code));
  assert.equal(calls[1].values[2], 0);
});

test("second device receives the existing remote plan", async () => {
  const pool = { async query(sql) { return sql.startsWith("CREATE") ? {} : { rowCount: 1, rows: [{ plan, revision: "4", updated_at: new Date() }] }; } };
  const sync = createDinnerSync({ pool });
  const result = capture();
  await sync.handle(request("GET"), {}, result.sendJson);
  assert.equal(result.output.status, 200);
  assert.equal(result.output.payload.revision, 4);
  assert.equal(result.output.payload.plan.days.tue.dinner.name, "Salmon rice");
});

test("stale optimistic revision returns conflict instead of overwriting", async () => {
  let calls = 0;
  const pool = { async query() { calls += 1; return calls === 1 ? {} : { rowCount: 0, rows: [] }; } };
  const sync = createDinnerSync({ pool });
  const result = capture();
  await sync.handle(request("PUT", { plan, revision: 2 }), {}, result.sendJson);
  assert.equal(result.output.status, 409);
});

test("rejects missing identity and malformed JSON", async () => {
  const pool = { async query() { return {}; } };
  const sync = createDinnerSync({ pool });
  let result = capture();
  await sync.handle(request("GET", undefined, "short"), {}, result.sendJson);
  assert.equal(result.output.status, 401);

  const bad = Readable.from([Buffer.from("{")]);
  bad.method = "PUT";
  bad.headers = { "x-sync-code": code };
  result = capture();
  await sync.handle(bad, {}, result.sendJson);
  assert.equal(result.output.status, 400);
});

test("reading a plan hashes the code, and separates no plan from a bad code", async () => {
  const calls = [];
  const pool = { async query(sql, values) { calls.push({ sql, values }); return sql.startsWith("CREATE") ? {} : { rowCount: 1, rows: [{ plan, revision: "4", updated_at: new Date() }] }; } };
  const sync = createDinnerSync({ pool });

  const stored = await sync.readPlan(code);
  assert.equal(stored.revision, 4);
  assert.equal(stored.plan.days.tue.dinner.name, "Salmon rice");
  assert.equal(calls[1].values[0], hashSyncCode(code));
  assert.equal(calls[1].values.includes(code), false, "the raw sync code reached the database");

  // A code that has simply never saved anything is not an error — the card
  // reading this has to be able to say "nothing synced yet".
  const empty = createDinnerSync({ pool: { async query(sql) { return sql.startsWith("CREATE") ? {} : { rowCount: 0, rows: [] }; } } });
  assert.equal(await empty.readPlan(code), null);

  await assert.rejects(() => sync.readPlan("short"), (error) => error.status === 401);
  await assert.rejects(() => sync.readPlan(undefined), (error) => error.status === 401);
});

test("a database that was unreachable at first is tried again on the next request", async () => {
  let calls = 0;
  const pool = { async query() {
    calls++;
    if (calls === 1) throw new Error("connect ECONNREFUSED");
    return { rowCount: 0, rows: [] };
  } };
  const sync = createDinnerSync({ pool });
  await assert.rejects(sync.readPlan(code), /ECONNREFUSED/);
  assert.equal(await sync.readPlan(code), null);
});

test("the database certificate is checked once its CA is configured", () => {
  const remote = "postgres://u:p@db.example.com:5432/app";
  assert.equal(sslFor("postgres://u:p@127.0.0.1/app", "CA"), false);
  assert.deepEqual(sslFor(remote, undefined), { rejectUnauthorized: false });
  assert.deepEqual(sslFor(remote, "-----BEGIN CERTIFICATE-----\\nabc\\n-----END CERTIFICATE-----"),
    { ca: "-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----", rejectUnauthorized: true });
});

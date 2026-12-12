import { createHash } from "node:crypto";
import pg from "pg";
import { normalizeSupplementPlan } from "./supplement-plan.js";

const { Pool } = pg;
const MAX_BODY = 256 * 1024;
const CODE_RE = /^[A-Za-z0-9_-]{20,128}$/;
const DAY_IDS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

export function normalizePlan(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const days = {};
  for (const id of DAY_IDS) {
    const day = input.days?.[id];
    if (day && typeof day === "object" && !Array.isArray(day)) days[id] = day;
  }
  const foodLists = {};
  for (const slot of ["morning", "afternoon", "night"]) {
    foodLists[slot] = Array.isArray(input.foodLists?.[slot])
      ? [...new Set(input.foodLists[slot].map(String).map((v) => v.trim()).filter(Boolean))].slice(0, 200)
      : [];
  }
  const value = { selectedDay: DAY_IDS.includes(input.selectedDay) ? input.selectedDay : "mon", days, foodLists };
  // The planner's week-fill settings (bulk cooking, leftover lunches) ride along.
  if (input.gen && typeof input.gen === "object" && !Array.isArray(input.gen)) value.gen = input.gen;
  // So does the reader's own dinner list, and the marker saying their lists have been seeded.
  if (Array.isArray(input.dinners)) {
    value.dinners = input.dinners
      .filter((dinner) => dinner && typeof dinner === "object" && !Array.isArray(dinner))
      .slice(0, 100);
  }
  if (Number.isSafeInteger(input.v)) value.v = input.v;
  return value;
}

// A database on this machine is reached without TLS; any other goes over it.
function isLocal(databaseUrl) {
  try { return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(databaseUrl).hostname); }
  catch { return false; }
}

/**
 * TLS settings for the database connection. With DATABASE_CA_CERT set (the
 * database's CA certificate, PEM) the server's certificate is checked against
 * it, so nothing between here and the database can read or change the plans.
 * Without it the connection is still encrypted but the certificate is not
 * checked, because managed hosts such as Railway serve self-signed ones.
 */
export function sslFor(databaseUrl, ca = process.env.DATABASE_CA_CERT) {
  if (isLocal(databaseUrl)) return false;
  return ca ? { ca: ca.replace(/\\n/g, "\n"), rejectUnauthorized: true } : { rejectUnauthorized: false };
}

export function hashSyncCode(code) {
  return createHash("sha256").update(code).digest("hex");
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error("Request body too large"), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("Invalid JSON"), { status: 400 }); }
}

export function createDinnerSync({ databaseUrl = process.env.DATABASE_URL, pool: suppliedPool, kind = "dinner" } = {}) {
  if (!["dinner", "supplements"].includes(kind)) throw new Error("Unknown sync store.");
  const table = kind === "supplements" ? "supplement_plans" : "dinner_plans";
  const normalize = kind === "supplements" ? normalizeSupplementPlan : normalizePlan;
  if (!databaseUrl && !suppliedPool) return { configured: false };
  const pool = suppliedPool || new Pool({ connectionString: databaseUrl, ssl: sslFor(databaseUrl) });
  let ready;
  // A failed attempt is forgotten so the next request tries again: a database that was
  // briefly unreachable must not leave sync broken until the server restarts.
  const ensure = () => ready ||= pool.query(`CREATE TABLE IF NOT EXISTS ${table} (
    identity_hash TEXT PRIMARY KEY, plan JSONB NOT NULL, revision BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`)
    .catch((error) => { ready = undefined; throw error; });
  return {
    configured: true,
    async close() { if (!suppliedPool) await pool.end(); },
    /**
     * The stored plan for a sync code, or null when that code has never saved one.
     *
     * The sync code is the only key there is, so an unreadable one is refused
     * here rather than turned into a lookup that cannot match: a bad code and a
     * code with no plan yet are different answers, and a reader acting on them
     * — /api/daily-meal-plan — has to be able to tell them apart.
     */
    async readPlan(code) {
      if (typeof code !== "string" || !CODE_RE.test(code)) {
        throw Object.assign(new Error("A valid sync code is required."), { status: 401 });
      }
      await ensure();
      const result = await pool.query(`SELECT plan, revision, updated_at FROM ${table} WHERE identity_hash = $1`, [hashSyncCode(code)]);
      if (!result.rowCount) return null;
      const row = result.rows[0];
      return { plan: row.plan, revision: Number(row.revision), updatedAt: row.updated_at };
    },
    async handle(request, response, sendJson) {
      const code = request.headers["x-sync-code"];
      if (typeof code !== "string" || !CODE_RE.test(code)) return sendJson(response, 401, { error: "A valid sync code is required." });
      await ensure();
      const identity = hashSyncCode(code);
      if (request.method === "GET") {
        const result = await pool.query(`SELECT plan, revision, updated_at FROM ${table} WHERE identity_hash = $1`, [identity]);
        if (!result.rowCount) return sendJson(response, 404, { error: "No synced plan yet." });
        const row = result.rows[0];
        return sendJson(response, 200, { plan: row.plan, revision: Number(row.revision), updatedAt: row.updated_at });
      }
      if (request.method !== "PUT") return sendJson(response, 405, { error: "Use GET or PUT." });
      let body;
      try { body = await readJson(request); }
      catch (error) { return sendJson(response, error.status || 400, { error: error.message }); }
      if (!body || typeof body !== "object" || Array.isArray(body)) return sendJson(response, 400, { error: "Invalid plan or revision." });
      const plan = normalize(body.plan);
      const revision = Number(body.revision);
      if (!plan || !Number.isSafeInteger(revision) || revision < 0) return sendJson(response, 400, { error: "Invalid plan or revision." });
      const result = await pool.query(`INSERT INTO ${table} (identity_hash, plan, revision) VALUES ($1, $2::jsonb, 1)
        ON CONFLICT (identity_hash) DO UPDATE SET plan = EXCLUDED.plan, revision = ${table}.revision + 1, updated_at = NOW()
        WHERE ${table}.revision = $3 RETURNING revision, updated_at`, [identity, JSON.stringify(plan), revision]);
      if (!result.rowCount) return sendJson(response, 409, { error: "The plan changed on another device. Refresh before saving." });
      return sendJson(response, 200, { revision: Number(result.rows[0].revision), updatedAt: result.rows[0].updated_at });
    }
  };
}

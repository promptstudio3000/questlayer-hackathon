// NEAR AI half of the Plzeň walk batch (docs/WALKS.md, "Who wrote it").
//
// The owner asked (11 Dec 2026) for about 500 new walk stops around Plzeň,
// half written by Claude and half by NEAR AI, so the two can be compared.
// The research (places, Czech Wikipedia text, Commons photos) is the same for
// both; only the writing differs. The NEAR AI key lives only in the game
// server's runtime.env, so the NEAR AI half is written here, on the server:
// when a request file is shipped (server/walks/authoring/<batch>.json) and
// NEAR AI is active, a background job sends each walk's dossier with the
// shared brief (scripts/quests/walks500/AUTHORING.md) and keeps the reply.
// GET /api/walk-authoring?batch=<id> returns the replies (text only, no key,
// no player data) so a developer can validate them and build the pack.
//
// Bounded: one call at a time, a hard call cap per batch, each walk once.
// WALK_AUTHORING=off switches it off.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ensureModuleVersion, registerModuleSchema } from "../schema-compatibility.mjs";
import { nearAiConfiguration, nearAiJson } from "./near-ai.mjs";

const DIR = process.env.WALK_AUTHORING_DIR || join(dirname(fileURLToPath(import.meta.url)), "..", "walks", "authoring");
export const MAX_CALLS_PER_BATCH = 400;

export const WALK_AUTHORING_SCHEMA = registerModuleSchema({
  name: "walk-authoring",
  version: 1,
  sql: `CREATE TABLE IF NOT EXISTS walk_authoring(batch TEXT NOT NULL,walk_id TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('done','failed')),output TEXT,chat_id TEXT,model TEXT,error TEXT,created_at INTEGER NOT NULL,PRIMARY KEY(batch,walk_id))`,
});

const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    theme: { type: "string" },
    teaser: { type: "string" },
    stops: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          look: { type: "string" },
          fact: { type: "object", properties: { text: { type: "string" }, en: { type: "string" } }, required: ["text", "en"] },
          game: {
            type: ["object", "null"],
            properties: { prompt: { type: "string" }, options: { type: "array", items: { type: "string" } }, answer: { type: "string" } },
          },
        },
        required: ["id", "look", "fact"],
      },
    },
    finale: {
      type: "object",
      properties: {
        prompt: { type: "string" },
        options: { type: "array", items: { type: "string" } },
        answer: { type: "string" },
        from: { type: "integer" },
      },
    },
  },
  required: ["title", "theme", "teaser", "stops", "finale"],
};

/** Request files shipped with the release: { batch, brief, walks: [{ id, stops: [{ id, name, type, source }] }] }. */
export function authoringBatches(dir = DIR) {
  if (process.env.WALK_AUTHORING === "off" || !existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      try {
        const b = JSON.parse(readFileSync(join(dir, f), "utf8"));
        return b && typeof b.batch === "string" && typeof b.brief === "string" && Array.isArray(b.walks) ? b : null;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function ensure(db) {
  ensureModuleVersion(db, WALK_AUTHORING_SCHEMA);
}

/** The dossier text the model reads for one walk. */
export function walkPrompt(walk) {
  const parts = [`Walk ${walk.id}${walk.area ? ` (${walk.area})` : ""}. Stops in order:`];
  walk.stops.forEach((s, i) => {
    parts.push(`\n### Stop ${i} — id: ${s.id}\nName: ${s.name}\nType: ${s.type}\nSource (Czech Wikipedia):\n${s.source}`);
  });
  return parts.join("\n");
}

export async function runAuthoringBatch(db, batch, { env = process.env, log = () => {}, call = nearAiJson } = {}) {
  ensure(db);
  const c = nearAiConfiguration(env);
  if (!c.active) return { batch: batch.batch, skipped: "near-ai-inactive" };
  const have = new Set(db.prepare("SELECT walk_id FROM walk_authoring WHERE batch=? AND status='done'").all(batch.batch).map((r) => r.walk_id));
  let calls = db.prepare("SELECT COUNT(*) n FROM walk_authoring WHERE batch=?").get(batch.batch).n;
  let done = 0,
    failed = 0;
  for (const walk of batch.walks) {
    if (have.has(walk.id)) continue;
    if (calls >= MAX_CALLS_PER_BATCH) break;
    calls++;
    try {
      const { value, receipt } = await call(
        { baseUrl: c.baseUrl, model: c.model, apiKey: c.apiKey, timeoutMs: 120_000 },
        { system: batch.brief, user: walkPrompt(walk), schema: OUTPUT_SCHEMA, maxTokens: 2600, temperature: 0.5, name: "walk" },
      );
      db.prepare(
        "INSERT OR REPLACE INTO walk_authoring(batch,walk_id,status,output,chat_id,model,error,created_at) VALUES (?,?,?,?,?,?,NULL,?)",
      ).run(batch.batch, walk.id, "done", JSON.stringify(value), receipt?.chatId || null, receipt?.model || c.model, Date.now());
      done++;
    } catch (error) {
      db.prepare(
        "INSERT OR IGNORE INTO walk_authoring(batch,walk_id,status,output,chat_id,model,error,created_at) VALUES (?,?,'failed',NULL,NULL,?,?,?)",
      ).run(batch.batch, walk.id, c.model, String(error?.message || error).slice(0, 200), Date.now());
      failed++;
    }
  }
  log({ event: "walk-authoring", batch: batch.batch, done, failed });
  return { batch: batch.batch, done, failed };
}

/** Replies so far for one batch (public: the walks' text only). */
export function authoringResults(db, batchId) {
  ensure(db);
  const batch = authoringBatches().find((b) => b.batch === batchId);
  const rows = db.prepare("SELECT walk_id,status,output,chat_id,model,error,created_at FROM walk_authoring WHERE batch=? ORDER BY created_at").all(batchId);
  return {
    batch: batchId,
    total: batch ? batch.walks.length : null,
    done: rows.filter((r) => r.status === "done").length,
    failed: rows.filter((r) => r.status === "failed").length,
    results: rows.map((r) => ({
      walkId: r.walk_id,
      status: r.status,
      output: r.output ? JSON.parse(r.output) : null,
      chatId: r.chat_id,
      model: r.model,
      error: r.error,
      at: r.created_at,
    })),
  };
}

/** Starts the job a minute after boot, one batch after another, never on a request path. */
export function startWalkAuthoring(db, { env = process.env, log = (e) => console.log(JSON.stringify(e)) } = {}) {
  if (env.WALK_AUTHORING === "off" || !nearAiConfiguration(env).active) return null;
  const batches = authoringBatches();
  if (!batches.length) return null;
  const timer = setTimeout(async () => {
    for (const b of batches) {
      try {
        await runAuthoringBatch(db, b, { env, log });
      } catch (error) {
        log({ event: "walk-authoring", batch: b.batch, outcome: "failed", reason: String(error?.message || error).slice(0, 200) });
      }
    }
  }, 60_000);
  timer.unref?.();
  return { stop: () => clearTimeout(timer) };
}

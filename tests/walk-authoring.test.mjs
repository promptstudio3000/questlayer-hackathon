// NEAR AI half of the Plzeň walk batch (server/ai/walk-authoring.mjs): each
// walk is asked once, replies are kept and served as text only.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDatabase } from "../server/database.mjs";

const dir = mkdtempSync(join(tmpdir(), "walk-authoring-"));
process.env.WALK_AUTHORING_DIR = dir;
writeFileSync(
  join(dir, "b1.json"),
  JSON.stringify({
    batch: "b1",
    brief: "Write a walk.",
    walks: [
      { id: "w1", area: "Plzeň", stops: [{ id: "wd:Q1", name: "Kostel", type: "kostel", source: "Kostel byl postaven roku 1400." }] },
      { id: "w2", area: "Plzeň", stops: [{ id: "wd:Q2", name: "Hrad", type: "hrad", source: "Hrad stojí na skále." }] },
    ],
  }),
);
const { authoringResults, runAuthoringBatch, authoringBatches, walkPrompt } = await import("../server/ai/walk-authoring.mjs");

test("walk authoring asks each walk once and serves the replies", async () => {
  const db = openDatabase(":memory:");
  const env = { NEAR_AI_ENABLED: "1", NEAR_AI_API_KEY: "test-key" };
  const asked = [];
  const call = async (_c, { user }) => {
    asked.push(user);
    if (user.includes("w2")) throw Error("provider-unavailable (503)");
    return { value: { title: "T", theme: "town", teaser: "x", stops: [], finale: {} }, receipt: { chatId: "chat-1", model: "m" } };
  };
  const [batch] = authoringBatches();
  assert.match(walkPrompt(batch.walks[0]), /Kostel byl postaven roku 1400/);
  const first = await runAuthoringBatch(db, batch, { env, call });
  assert.deepEqual([first.done, first.failed], [1, 1]);
  await runAuthoringBatch(db, batch, { env, call });
  assert.equal(asked.filter((u) => u.includes("w1")).length, 1, "a done walk is not asked again");
  const view = authoringResults(db, "b1");
  assert.equal(view.total, 2);
  assert.equal(view.done, 1);
  assert.equal(view.results.find((r) => r.walkId === "w1").output.title, "T");
  assert.ok(!JSON.stringify(view).includes("test-key"));
});

test("walk authoring does nothing without an active NEAR AI key", async () => {
  const db = openDatabase(":memory:");
  const [batch] = authoringBatches();
  const r = await runAuthoringBatch(db, batch, { env: {}, call: async () => assert.fail("called") });
  assert.equal(r.skipped, "near-ai-inactive");
});

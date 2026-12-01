import test from "node:test";
import assert from "node:assert/strict";
import {
  chainBackoffKind,
  chainBackoffMs,
  pausingTransport,
} from "../server/native/reward-worker.mjs";
import { cachedNearProvider } from "../server/near-provider.mjs";
import { storedNativeManifest } from "../server/native/reward-manifest.mjs";
import { hash } from "../server/domain.mjs";

test("an exhausted key or a rate limit pauses worker sends with growing, jittered backoff", async () => {
  let t = 0,
    calls = 0,
    fail = Object.assign(new Error("Not enough allowance for access key"), {
      name: "AccessKeyNotEnoughAllowanceActionError",
    });
  const base = async () => {
    calls += 1;
    if (fail) throw fail;
    return "tx";
  };
  base.payouts = true;
  const state = { kind: null, failures: 0, until: 0 };
  const send = pausingTransport(base, state, () => t, () => 1);
  assert.equal(send.payouts, true);
  await assert.rejects(send("publish_day", {}), /allowance/);
  assert.equal(state.kind, "allowance");
  assert.equal(state.until, 5 * 60000);
  // Paused: no RPC call at all.
  await assert.rejects(send("publish_day", {}), (e) => e.workerPaused === true);
  assert.equal(calls, 1);
  t = state.until;
  await assert.rejects(send("publish_day", {}), /allowance/);
  assert.equal(state.until - t, 10 * 60000);
  t = state.until;
  fail = null;
  assert.equal(await send("publish_day", {}), "tx");
  assert.equal(state.failures, 0);

  assert.equal(chainBackoffKind(new Error("Rate limit exceeded, retry after 1 seconds")), "rate-limit");
  assert.equal(chainBackoffKind(new Error("publish_day: Exceeded 3 providers to execute request")), "rate-limit");
  assert.equal(chainBackoffKind(new Error("The native worker transaction failed: publish_day abc {\"ActionError\":{}}")), "failed");
  assert.equal(chainBackoffKind(new Error("WebAssembly trap: An `unreachable` opcode was executed.")), "failed");
  assert.equal(chainBackoffKind(new Error("Day exists")), null);
  assert.equal(chainBackoffMs("failed", 20, () => 1), 30 * 60000);
  assert.equal(chainBackoffMs("rate-limit", 1, () => 0), 15000);
  assert.equal(chainBackoffMs("rate-limit", 20, () => 1), 10 * 60000);
  assert.equal(chainBackoffMs("allowance", 20, () => 1), 60 * 60000);
});

test("consecutive 429s double the read pause and a success resets it", async () => {
  let t = 0,
    fail = null;
  const base = {
    query: async () => {
      if (fail) throw fail;
      return { t };
    },
  };
  const waits = [];
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => {
    waits.push(ms);
    t += ms;
    return realSetTimeout(fn, 0);
  };
  try {
    const p = cachedNearProvider(base, {
      ttlMs: 0,
      staleMs: 0,
      rps: 0,
      burst: 1,
      concurrency: 0,
      cooldownMs: 100,
      maxCooldownMs: 1000,
      clock: () => t,
      random: () => 0,
    });
    const view = (n) => ({ request_type: "call_function", account_id: "a", method_name: String(n), args_base64: "", finality: "final" });
    fail = Object.assign(new Error("Too Many Requests"), { cause: 429 });
    await assert.rejects(p.query(view(1)));
    await assert.rejects(p.query(view(2)));
    await assert.rejects(p.query(view(3)));
    assert.deepEqual(waits, [100, 200]);
    fail = null;
    t = 10_000;
    await p.query(view(4));
    fail = Object.assign(new Error("Too Many Requests"), { cause: 429 });
    await assert.rejects(p.query(view(5)));
    await assert.rejects(p.query(view(6)));
    assert.equal(waits.at(-1), 100);
  } finally {
    globalThis.setTimeout = realSetTimeout;
  }
});

test("a stored native manifest is verified once and cached frozen until its row changes", () => {
  const body = { id: "d1", day: "2026-12-01", coins: [{ lat: 1 }] };
  const h = hash(JSON.stringify(body));
  const row = { id: "d1", day: "2026-12-01", hash: h, body: JSON.stringify({ ...body, hash: h }) };
  const a = storedNativeManifest(row);
  assert.equal(storedNativeManifest({ ...row }), a);
  assert.ok(Object.isFrozen(a.coins[0]));
  assert.throws(() => storedNativeManifest({ ...row, body: row.body.replace('"lat":1', '"lat":2') }), /integrity/);
});

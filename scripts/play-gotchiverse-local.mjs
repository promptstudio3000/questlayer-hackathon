// Local-only MetaLayer preview, with an explicit environment allowlist and
// loopback-only server fetch. No developer .env, signer or public RPC is used.
// Launch the local Gotchiverse edition after building it.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";
import assert from "node:assert/strict";

const root = resolve(import.meta.dirname, "..");
assert(!existsSync(join(root, ".env")), "Use the isolated local Gotchiverse project.");
assert(existsSync(join(root, "dist/index.html")), "Build the game before launch.");
const port = Number(process.env.GOTCHI_PORT ?? "4319");
assert(Number.isInteger(port) && port >= 1024 && port <= 65535);
const origin = `http://127.0.0.1:${port}`;
const state = resolve(process.env.GOTCHI_STATE ?? join(root, ".gotchiverse-local"));
mkdirSync(state, {recursive:true, mode:0o700});
const guard = join(state, "loopback.mjs");
writeFileSync(guard, `const original=globalThis.fetch;globalThis.fetch=(input,options)=>{const u=new URL(typeof input==='string'||input instanceof URL?input:input.url);if(!['127.0.0.1','localhost','[::1]'].includes(u.hostname))return Promise.reject(Error('Local preview permits loopback only'));return original(input,options);};`);
const child = spawn(process.execPath, ["server/index.mjs"], {
  cwd: root,
  env: {
    PATH: dirname(process.execPath) + ":/usr/bin:/bin", PORT: String(port), HOST: "127.0.0.1",
    APP_ORIGIN: origin, DATABASE_PATH: join(state, "preview.sqlite"),
    DISABLE_NATIVE_ATTESTATIONS: "1", DISABLE_BACKGROUND_WORKERS: "1", DISABLE_RELAYER: "1",
    ACTORS_ENABLED: "1", CREATOR_COMMUNITY_ENABLED: "1", CREATOR_XP_COMMITMENT: "100", CREATOR_POLICY_VERSION: "local-v1", CREATOR_MODERATORS: "local-mod", CREATOR_COMPLETION_AUTHORITIES: "local-authority", QGOLD_ESCROW_WORKER: "0",
    NPC_TRADER_ENABLED: "0", QGOLD_KEEPER_ENABLED: "0", QGOLD_KEEPER_EXECUTE: "0",
    NEAR_RPC_URL: "http://127.0.0.1:9", NODE_ENV: "test", LAYER_ENABLED: "1", LAYER_DEMO_ACTORS: "0", GOTCHIVERSE_LOCAL: "1", POI_DB_PATH: "off", AUTO_CITIES_DIR: "off", NODE_OPTIONS: `--import=${pathToFileURL(guard).href}`,
  }, stdio: ["ignore", "inherit", "inherit"],
});
console.log("Gotchiverse · QuestLayer", origin + "/?lang=cs");
console.log("Local player saves:", state);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill("SIGTERM"));
child.on("exit", code => process.exit(code ?? 0));

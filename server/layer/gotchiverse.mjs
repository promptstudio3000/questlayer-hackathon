// Virtual position evidence is the row written by the native voxel collision and speed validator.
import { randomBytes, createHash } from "node:crypto";
import { atomic } from "../database.mjs";
import { assert } from "../domain.mjs";
import {
  fieldSites,
  SOUTH_CAMP,
  SOUTH_DOCK,
  frontierBiome,
} from "./gotchiverse-world.mjs";
import { DEFAULT_LAYER, layerById } from "./layers.mjs";
import {
  questAction,
  questView,
  playerScene,
  forgetExpedition,
} from "./gotchiverse-quests.mjs";

import { regionTrialAction, regionTrialView } from "./region-trials.mjs";
import { workshopAction, workshopView } from "./authored-scenes.mjs";
import { courtLanding, altarLanding, altarGate, altarDesk, courtGate, atAltarStop } from "./great-altar.mjs";
import { fieldJpeg } from "./gotchiverse-photo.mjs";
import { BLOCK, EQUATOR_Z } from "./world.mjs";
import { fieldPatrol } from "./gotchiverse-patrol.mjs";
import { naturalExpeditionBlock } from "./expedition-world.mjs";
import { simulatedRewardSource } from "./reward-source.mjs";
import { DAILY_FINDS, FIND_REACH, MAGNET_REACH, TIDE_MS, findById, rainCoins, tideOf } from "./gotchiverse-finds.mjs";
import { economyAction, economyView, settleOfferings } from "./gotchiverse-economy.mjs";
import { estateAction, estateView } from "./gotchiverse-estate.mjs";
import { portalAction, portalView } from "./gotchiverse-portals.mjs";
import { parcelAt } from "./realm-estate.mjs";
import { bonk, errandProgress, wildAction, wildView } from "./gotchiverse-wild.mjs";
import { gameAction, gamesView } from "./gotchiverse-games.mjs";
import { bankedOf, huntBonked, huntSpot, huntStep, huntView, huntingGround, pouchAction, pouchView, reclaim, settlePouch } from "./gotchiverse-pouch.mjs";
import { battleAction, battleView, fundBattle, fundShareOf, settleBattle } from "./gotchiverse-battle.mjs";
import { journeyAction, journeyView, streetSparkAction, streetSparkView } from "./gotchiverse-journey.mjs";

const lifetime = 48 * 3600_000;
const date = (now) => new Date(now).toISOString().slice(0, 10);
const scopeOf = (g) => (g ? "gv-" + g.code + "-" + g.leg : DEFAULT_LAYER);
// Slots are funded once per local simulation day. Creating another landscape only points at an existing slot.
function pool(w, now, source) {
  const day = date(now);
  if (w.days[day]?.slots) return rain(w.days[day]);
  // The budget is the layer's own share of the treasury's yield (LAYER_SHARE); nothing of it is held back.
  // The fund of the Great Battle takes its tenth first (gotchiverse-battle.mjs), then coins, treasures, the altar and rain.
  const total = source.dailyBudget(day),
    defence = fundShareOf(total),
    slots = {};
  let free = total - defence;
  fundBattle(w, defence);
  for (const [kind, count, amount] of [
    ["coin", 5, 2],
    ["treasure", 3, 12],
  ])
    for (let i = 0; i < count; i++)
      if (free >= amount) {
        slots[kind + i] = amount;
        free -= amount;
      }
  return rain(w.days[day] = {
    total,
    defence,
    free,
    slots,
    claimed: w.days[day]?.claimed ?? {},
  });
}
// What the quest slots leave of the day's budget is shared between the Great Altar's
// offering pot and QGOLD rain: single coins that anyone may find in the open world.
function rain(budget) {
  if (budget.rain !== undefined) return budget;
  budget.offeringPot = Math.floor(budget.free * 0.4);
  budget.rain = budget.free - budget.offeringPot;
  for (let i = 0; i < budget.rain; i++) budget.slots["rain" + i] = 1;
  budget.free = 0;
  return budget;
}
function slot(g, kind) {
  if (!g) return "coin0";
  const n = parseInt(g.code.slice(0, 6), 16) + g.leg;
  return kind === "coin" ? "coin" + (1 + (n % 4)) : "treasure" + (n % 3);
}
export function createGotchiverse(db, now = Date.now, source = simulatedRewardSource()) {
  const databases = db.prepare("PRAGMA database_list").all();
  if (!databases.some((d) => d.name === "gv")) {
    const file = databases.find((d) => d.name === "main")?.file;
    db.prepare("ATTACH DATABASE ? AS gv").run(
      file ? file + ".gotchiverse" : ":memory:",
    );
  }
  db.exec(
    "CREATE TABLE IF NOT EXISTS gv.gv_local_state (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL)",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS gv.gv_local_mutations (player TEXT NOT NULL,request TEXT NOT NULL,digest TEXT NOT NULL,message TEXT NOT NULL,PRIMARY KEY(player,request))",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS gv.homes (player TEXT PRIMARY KEY,slot INTEGER UNIQUE NOT NULL,x0 INTEGER NOT NULL,z0 INTEGER NOT NULL)",
  );
  db.exec(
    "CREATE TABLE IF NOT EXISTS gv.photos(id TEXT PRIMARY KEY,scope TEXT NOT NULL,job TEXT NOT NULL,worker TEXT NOT NULL,jpeg BLOB NOT NULL,UNIQUE(scope,job,worker))",
  );
  const homeFor = db.prepare("SELECT slot,x0,z0 FROM gv.homes WHERE player=?");
  const prior = db.prepare(
    "SELECT digest,message FROM gv.gv_local_mutations WHERE player=? AND request=?",
  );
  const record = db.prepare(
    "INSERT INTO gv.gv_local_mutations VALUES(?,?,?,?)",
  );
  const read = db.prepare("SELECT body FROM gv.gv_local_state WHERE id=1");
  const save = db.prepare(
    "INSERT OR REPLACE INTO gv.gv_local_state VALUES(1,?)",
  );
  const row = db.prepare(
    "SELECT x,y,z,seen_at FROM ml_explorers WHERE layer=? AND player_id=?",
  );
  const spawn = db.prepare(
    "INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at",
  );
  function put(id, scope, spot) {
    spawn.run(scope, id, spot.x, spot.y, spot.z, now());
  }
  function clearLeg(w, g) {
    db.prepare("DELETE FROM gv.photos WHERE scope=?").run(scopeOf(g));
    forgetExpedition(w, scopeOf(g), g.leg);
    for (const table of [
      "ml_explorers",
      "ml_blocks",
      "ml_atlas",
      "ml_receipts",
      "ml_mining",
      "ml_actions",
      "ml_story",
      "ml_story_world",
      "layer_beacons",
    ])
      db.prepare("DELETE FROM " + table + " WHERE layer=?").run(scopeOf(g));
  }
  // Deeds of the land register as last saved, for the block-edit rule (which runs outside run()).
  let deeds = null;
  const RING_CLOSED = "The lift through the Ring is still being raised.";
  /**
   * The Day half is a lasting part of the charted world: the Night half mirrored across the equator,
   * in the same layer, reached only by the lift. Set to false to close the way through the Ring again.
   */
  const DAY_OPEN = true;
  /** The charted world for portals and estate: a voyage (g) has neither. The half is read from where the explorer stands. */
  const realm = (h, g) => ({ ...h, code: g?.code ?? null });
  /** Portal view; with the Day half closed, the way to the other half is listed with its reason. */
  function portalWays(w, p, h, r) {
    const view = portalView(w, p, h, r);
    if (DAY_OPEN) return view;
    return { ...view, ways: view.ways.map((way) => (way.to === "twin" ? { to: way.to, label: way.label, note: RING_CLOSED, open: false } : way)) };
  }
  /** Which half of the charted world an explorer stands on; a voyage is neither. */
  const halfOf = (g, r) => (g ? null : r && r.z >= EQUATOR_Z ? "day" : "night");
  function run(actor, fn, { touch = false } = {}) {
    return atomic(db, () => {
      const previous = read.get();
      const w = previous
        ? JSON.parse(previous.body)
        : { players: {}, parties: {}, days: {}, receipts: [] };
      for (const [code, g] of Object.entries(w.parties)) {
        if (now() - g.last <= lifetime) continue;
        for (const id of g.members) {
          w.players[id].firstPassage = true;
          w.players[id].trip = null;
          put(id, DEFAULT_LAYER, SOUTH_DOCK);
        }
        clearLeg(w, g);
        delete w.parties[code];
      }
      const p = (w.players[actor.id] ??= {
        id: actor.id,
        name: actor.name,
        balance: 0,
        bag: {},
        trip: null,
        mutations: {},
      });
      p.name = actor.name;
      p.alchemica ??= { fud: 0, fomo: 0, alpha: 0, kek: 0 };
      p.kit ??= {};
      p.seen ??= {};
      settlePouch(p);
      settleOfferings(w, date(now()), source);
      settleBattle(w, now(), source);
      // Existing local saves already have a durable receipt for their first crossing.
      p.firstPassage ??= Boolean(p.trip || p.bag?.["Expedition seal"] ||
        Object.values(p.mutations ?? {}).some(r => r?.message === "Crossed the equator.") ||
        db.prepare("SELECT 1 FROM gv.gv_local_mutations WHERE player=? AND message=? LIMIT 1")
          .get(actor.id, "Crossed the equator."));
      const g = w.parties[p.trip] ?? null;
      if (g && (touch || now() - g.last > 5 * 60_000)) g.last = now();
      const res = fn(w, p, g);
      // Whatever was spent came out of the pouch first, then the bank.
      settlePouch(p);
      deeds = w.estate?.parcels ?? {};
      const body = JSON.stringify(w);
      if (body !== previous?.body) save.run(body);
      return res;
    });
  }
  const summary = (g) => {
    const { id, seed } = layerById(scopeOf(g));
    return {
      id,
      seed,
      south: !!g,
      code: g?.code ?? null,
      leg: g?.leg ?? 0,
      name: g ? frontierBiome(seed).name : "The Citaadel",
    };
  };
  function snap(w, p, g, message = "") {
    const h = summary(g),
      r = row.get(h.id, p.id);
    const s = {
      ...h,
      fins: h.south ? frontierBiome(h.seed).fins : 3,
      prismVisible: (Math.floor(now() / 45000) + (h.seed % 3)) % 3 === 0,
      points: [
        ...fieldSites(h.seed, h.south),
        ...fieldPatrol(h.seed, h.south, now() / 1000),
      ].map((t) => ({ ...t, y: t.z })),
    };
    p.x = r?.x ?? Infinity;
    p.y = r?.z ?? Infinity;
    const sites = playerScene(w, p, s).points;
    const quests = questView(w, p, s);
    const budget = pool(w, now(), source),
      available = (kind) => {
        const k = slot(g, kind);
        return !!budget.slots[k] && !budget.claimed[k];
      };
    const funding = {
      coin: available("coin"),
      treasure: !!g && available("treasure"),
      surveyed: !!g?.surveyed.includes(p.id),
    };
    return {
      world: halfOf(g, r) === "day" ? { ...h, day: true } : h,
      firstPassage: p.firstPassage,
      home: homeFor.get(p.id) ?? null,
      funding,
      sites: sites.map(({ y, ...t }) =>
        t.kind === "signal"
          ? { ...t, description: "Inspect the fins on the signal lamp." }
          : t,
      ),
      quests,
      altar: {lit: Boolean(p.altarLit), position:r ? {x:r.x,y:r.y,z:r.z} : null},
      workshop: workshopView(w,p,h,r),
      trials: regionTrialView(db,p,h,r,quests.equipped,now(),funding.surveyed),
      crew: (g?.members ?? []).map((k) => w.players[k]?.name ?? "Explorer"),
      balance: p.balance,
      alchemica: p.alchemica,
      economy: economyView(w, p, h, r, budget, source, date(now())),
      estate: estateView(w, p, realm(h, g), r),
      portals: portalWays(w, p, realm(h, g), r),
      wild: wildView(w, p, h, r, wildCtx(p)),
      games: gamesView(w, p, h, r, wildCtx(p)),
      pouch: pouchView(w, p, h, r),
      battle: battleView(w, p, h, r, now(), source),
      hunt: huntView(p, huntCtx(p, h), now()),
      journey: journeyView(p),
      bridge: streetSparkView(db, p, date(now())),
      bag: p.bag,
      receipts: w.receipts.filter((r) => r.player === p.id).slice(-10),
      message,
    };
  }
  /** Today's shard count of an explorer; the tally starts again every UTC day. */
  function tally(p) {
    const day = date(now());
    if (p.finds?.day !== day) p.finds = { day, count: 0, taken: {} };
    // A shard id starts with its tide; older tides can no longer be collected.
    const oldest = tideOf(now()) - 1;
    for (const id of Object.keys(p.finds.taken)) if (Number(id.split(":")[0]) < oldest) delete p.finds.taken[id];
    return p.finds;
  }
  /** Everything the world view needs to draw finds: the tide, the wallet and the day's coins. */
  function finds(actor) {
    return run(actor, (w, p, g) => {
      const h = summary(g), budget = pool(w, now(), source), t = tally(p), tier = source.tierOf(p);
      // QGOLD rain falls on the Night half: a voyage and the Day half show none, so no compass points across the equator.
      const coins = h.south || halfOf(g, row.get(h.id, p.id)) === "day" ? [] : rainCoins(h.seed, date(now()), budget.rain, true)
        .map((c) => ({ ...c, amount: budget.slots[c.id] ?? 0, claimed: !!budget.claimed[c.id] }))
        .filter((c) => c.amount > 0);
      return {
        scope: h.id, seed: h.seed, south: h.south, tide: tideOf(now()), nextTideAt: (tideOf(now()) + 1) * TIDE_MS,
        tier, simulated: !source.live, cap: DAILY_FINDS[tier] + (p.kit.pockets ?? 0) * 40, count: t.count, taken: Object.keys(t.taken),
        magnet: p.kit.magnet ?? 0, compass: !!p.kit.compass, alchemica: p.alchemica, banked: bankedOf(p), balance: p.balance, coins,
      };
    });
  }
  /** What the living land needs to know of an explorer: the clock, the tier and room in today's satchel. */
  function wildCtx(p) {
    const tier = source.tierOf(p);
    return {
      now: now(), day: date(now()), tide: tideOf(now()), tier,
      // A hunting Lickquidator stands where the hunt took it; a bonk throws it back; a banished one gives back what it swallowed.
      spot: (lick, hits) => huntSpot(p, lick, now(), hits),
      bonked: (lick) => huntBonked(p, lick.id, now()),
      banished: (lick) => reclaim(p, lick.id, tideOf(now())),
      room() {
        const t = tally(p);
        if (t.count >= DAILY_FINDS[tier] + (p.kit.pockets ?? 0) * 40) return false;
        t.count++;
        return true;
      },
    };
  }
  /** What the hunt needs to know of an explorer: the land, the tide, the tier and the bonks of this tide. */
  const huntCtx = (p, h) => ({ seed: h.seed, tide: tideOf(now()), tier: source.tierOf(p), marks: p.wild?.licks ?? {} });
  /** Explorers with a Lickquidator on their heels: their samples are read even off the hunting ground. */
  const hunted = new Set();
  /**
   * One position sample from the presence check (store.mjs), for the Lickquidators who hunt in Tier 2 and 3
   * land (gotchiverse-pouch.mjs). Null when nothing hunts here. A fall sets the explorer down in the nearest ward.
   */
  function hunt(actor, layerId, position, at = now()) {
    const charted = layerById(DEFAULT_LAYER);
    if (layerId !== DEFAULT_LAYER || (!hunted.has(actor.id) && !huntingGround(charted.seed, position.x, position.z))) return null;
    return run(actor, (w, p, g) => {
      const h = summary(g);
      if (g || h.id !== layerId) { hunted.delete(actor.id); return null; }
      const ctx = huntCtx(p, h), step = huntStep(p, { x: position.x, z: position.z, at }, ctx);
      if (step.fell) put(p.id, h.id, step.fell.wake);
      if (Object.keys(p.hunt.hunters).length) hunted.add(actor.id); else hunted.delete(actor.id);
      return { ...huntView(p, ctx, at), licks: step.licks, fell: step.fell, alchemica: p.alchemica, banked: bankedOf(p), wake: step.fell?.wake ?? null };
    });
  }
  /** Dwellers, errands and Lickquidators as the world view draws them. */
  function wild(actor) {
    return run(actor, (w, p, g) => {
      const h = summary(g), r = row.get(h.id, p.id), ctx = wildCtx(p);
      return { scope: h.id, seed: h.seed, south: h.south, tier: ctx.tier, alchemica: p.alchemica, balance: p.balance, ...wildView(w, p, h, r, ctx) };
    });
  }
  /** One bonk on a Lickquidator; like a pick-up it answers lightly and may be repeated safely. */
  function bonkLick(actor, input) {
    return run(actor, (w, p, g) => {
      const h = summary(g);
      assert(input?.scope === h.id, "The expedition changed. Reopen your field journal.", 409);
      const r = row.get(h.id, p.id);
      assert(r && now() - r.seen_at < 15_000, "Reconnect to the voxel world first.", 409);
      const reply = bonk(p, h, r, String(input?.id ?? ""), wildCtx(p));
      return { ...reply, count: tally(p).count, errand: p.wild?.errand ?? null };
    }, { touch: true });
  }
  /** Portals in sight and the land nearby, for the world view (cheaper than the whole state). */
  function realmView(actor) {
    return run(actor, (w, p, g) => {
      const h = summary(g), r = row.get(h.id, p.id);
      return { scope: h.id, estate: estateView(w, p, realm(h, g), r), portals: portalWays(w, p, realm(h, g), r) };
    });
  }
  /** Picks up one shard or one coin. Idempotent: a second call for the same find changes nothing. */
  function collect(actor, input) {
    return run(actor, (w, p, g) => {
      const h = summary(g), id = String(input?.id ?? "");
      assert(input?.scope === h.id, "The expedition changed. Reopen your field journal.", 409);
      const r = row.get(h.id, p.id);
      assert(r && now() - r.seen_at < 15_000, "Reconnect to the voxel world first.", 409);
      const reach = FIND_REACH + (p.kit.magnet ?? 0) * MAGNET_REACH;
      const near = (f) => Math.hypot(r.x - f.x, r.z - f.z) <= reach && Math.abs(r.y - f.ground) <= 7;
      const tier = source.tierOf(p), budget = pool(w, now(), source), day = date(now());
      const reply = (gained, message) => ({ id, gained, message, alchemica: p.alchemica, balance: p.balance, count: tally(p).count });
      if (id.startsWith("rain")) {
        assert(!h.south, "QGOLD rain falls north of the equator.", 409);
        const coin = rainCoins(h.seed, day, budget.rain, true).find((c) => c.id === id);
        assert(coin && budget.slots[id], "That coin is not part of today’s rain.", 404);
        assert(near(coin), "Walk up to the coin.", 409);
        // The same explorer asking again (a lost reply) gets a quiet "already yours".
        if (budget.claimed[id] === p.id) return reply(null, "Already collected.");
        assert(!budget.claimed[id], "Another explorer reached this coin first.", 409);
        budget.claimed[id] = p.id;
        const amount = budget.slots[id];
        source.credit(p, amount, { id: "rain:" + day + ":" + id, source: "rain" });
        w.receipts.push({ id: "rain:" + day + ":" + id, player: p.id, amount, source: "rain", date: day, status: source.live ? "confirmed" : "confirmed locally" });
        return reply({ qgold: amount }, amount + " QGOLD from today’s rain.");
      }
      const find = findById(h.seed, id, !h.south), tide = tideOf(now());
      assert(find && Number(id.split(":")[0]) >= tide - 1, "That shard has washed away.", 404);
      assert(near(find), "Walk up to the shard.", 409);
      const t = tally(p);
      if (t.taken[id]) return reply(null, "Already collected.");
      assert(tier >= find.tier, "This land answers to Tier " + find.tier + " explorers. Its shards stay sealed for now.", 403);
      const cap = DAILY_FINDS[tier] + (p.kit.pockets ?? 0) * 40;
      assert(t.count < cap, "Your satchel hums with today’s Alchemica. The tide returns tomorrow.", 409);
      t.taken[id] = 1;
      t.count++;
      p.alchemica[find.kind] += find.amount;
      p.seen[find.zone] ??= now();
      const errand = errandProgress(p, "gather");
      return reply({ [find.kind]: find.amount }, "+" + find.amount + " " + find.kind.toUpperCase() + (errand ? ". " + errand.message : ""));
    }, { touch: true });
  }
  function action(actor, input) {
    return run(actor, (w, p, g) => {
      const h = summary(g),
        key = String(input.requestId ?? "");
      assert(/^[0-9a-f-]{36}$/i.test(key), "Missing action receipt.");
      const cmd = input.action,
        a = input.payload ?? {};
      const digest = createHash("sha256")
        .update(JSON.stringify([input.scope, cmd, a]))
        .digest("hex");
      const replay = prior.get(p.id, key) ?? p.mutations?.[key];
      if (replay) {
        assert(
          replay.digest === digest,
          "Receipt does not match this action.",
          409,
        );
        return snap(w, p, g, replay.message);
      }
      assert(
        input.scope === h.id,
        "The expedition changed. Reopen your field journal.",
        409,
      );
      const r = row.get(h.id, p.id);
      assert(
        r && now() - r.seen_at < 15_000,
        "Reconnect to the voxel world first.",
        409,
      );
      const at = (q, position = r) =>
        Math.hypot(position.x - q.x, position.z - q.z) <= 6 &&
        Math.abs(position.y - 15) <= 5;
      const s = {
        ...h,
        fins: h.south ? frontierBiome(h.seed).fins : 3,
        prismVisible: (Math.floor(now() / 45000) + (h.seed % 3)) % 3 === 0,
        points: [
          ...fieldSites(h.seed, h.south),
          ...fieldPatrol(h.seed, h.south, now() / 1000),
        ].map((t) => ({ ...t, y: t.z })),
      };
      p.x = r.x;
      p.y = r.z;
      let next = g,
        message = "";
      const day = date(now());
      const budget = pool(w, now(), source);
      function pay(ids, id, amount) {
        assert(!budget.claimed[id], "Already collected today.", 409);
        assert(
          budget.slots[id] === amount,
          "Today’s simulated reward pool is empty.",
          409,
        );
        budget.claimed[id] = true;
        const sorted = [...new Set(ids)].sort();
        sorted.forEach((id, index) => {
          const value =
            Math.floor(amount / sorted.length) +
            (index < amount % sorted.length ? 1 : 0);
          source.credit(w.players[id], value, { id: key + ":" + id, source: cmd });
          w.receipts.push({
            id: key + ":" + id,
            player: id,
            amount: value,
            source: cmd,
            date: day,
            status: source.live ? "confirmed" : "confirmed locally",
          });
        });
      }
      if (cmd === "depart" || cmd === "join") {
        assert(!g && at(SOUTH_DOCK), "Walk to South Beach Ferry.", 409);
        if (cmd === "depart") {
          let code;
          do {
            code = randomBytes(5).toString("hex");
          } while (w.parties[code]);
          next = w.parties[code] = {
            code,
            leg: 1,
            last: now(),
            members: [],
            surveyed: [],
          };
        } else {
          const code = String(a.code ?? "")
            .trim()
            .toLowerCase();
          assert(
            /^[a-f0-9]{10}$/.test(code) && Object.hasOwn(w.parties, code),
            "Crew invitation not found.",
            404,
          );
          next = w.parties[code];
          assert(next.members.length < 4, "The crew is full.", 409);
        }
        next.members.push(p.id);
        next.last = now();
        p.trip = next.code;
        p.firstPassage = true;
        put(p.id, scopeOf(next), SOUTH_CAMP);
        message = "Crossed the equator.";
      } else if (cmd === "continue" || cmd === "return") {
        assert(g && at(SOUTH_CAMP), "Return to the expedition camp.", 409);
        if (cmd === "continue") {
          assert(
            g.members.every((id) => {
              const member = row.get(h.id, id);
              return member && at(SOUTH_CAMP, member);
            }),
            "Gather the crew at camp first.",
            409,
          );
          clearLeg(w, g);
          g.leg++;
          for (const id of g.surveyed) {
            w.players[id].bag["Signal lamp plan"] = 1;
            w.players[id].bag["Expedition seal"] = 1;
          }
          g.surveyed = [];
          for (const id of g.members) put(id, scopeOf(g), SOUTH_CAMP);
          message = "A new frontier opens.";
        } else {
          g.members = g.members.filter((id) => id !== p.id);
          p.trip = null;
          next = null;
          put(p.id, DEFAULT_LAYER, SOUTH_DOCK);
          if (g.surveyed.includes(p.id)) {
            p.bag["Signal lamp plan"] = 1;
            p.bag["Expedition seal"] = 1;
          }
          g.surveyed = g.surveyed.filter((id) => id !== p.id);
          if (!g.members.length) {
            clearLeg(w, g);
            delete w.parties[g.code];
          }
          message = "Home at South Beach.";
        }
      } else if (cmd === "coin" || cmd === "survey-signal") {
        const target = s.points.find((t) => t.id === "signal");
        assert(at(target), "Approach the signal.", 409);
        if (cmd === "coin") {
          pay([p.id], slot(g, "coin"), 2);
          message = "2 simulated QGOLD confirmed.";
        } else {
          assert(g, "Sail south first.");
          if (!g.surveyed.includes(p.id)) g.surveyed.push(p.id);
          message = "Signal bearing recorded.";
        }
      } else if (cmd === "altar-cross") {
        const origin = a.from === courtGate.id ? courtGate : a.from === altarGate.id ? altarGate : null;
        assert(!h.south && origin && atAltarStop(r,origin), "Stand at the arch to cross.", 409);
        put(p.id, h.id, origin === courtGate ? altarLanding : courtLanding);
        message = "Crossed the Citaadel arch.";
      } else if (cmd === "altar-light") {
        assert(!h.south && atAltarStop(r,altarDesk), "Approach the offering stone.",409);
        if (a.sigil === "crescent") p.altarLit = true;
        message = p.altarLit ? "Your lantern shines in the crown." : "The reflection goes dark. Look at the brass relief above the stone.";
      } else if (typeof cmd === "string" && cmd.startsWith("economy-")) {
        message = economyAction(w, p, h, r, budget, source, day, cmd, a);
      } else if (typeof cmd === "string" && cmd.startsWith("wild-")) {
        message = wildAction(w, p, h, r, cmd, a, wildCtx(p));
      } else if (typeof cmd === "string" && cmd.startsWith("pouch-")) {
        message = pouchAction(w, p, h, r, cmd, a);
        if (cmd === "pouch-bank") (p.journey ??= { claimed: {} }).banked = true;
      } else if (typeof cmd === "string" && cmd.startsWith("battle-")) {
        message = battleAction(w, p, h, r, cmd, a, now(), source);
      } else if (typeof cmd === "string" && cmd.startsWith("game-")) {
        message = gameAction(w, p, h, r, cmd, a, wildCtx(p));
      } else if (typeof cmd === "string" && cmd.startsWith("journey-")) {
        message = journeyAction(p, cmd, a);
      } else if (typeof cmd === "string" && cmd.startsWith("bridge-")) {
        message = streetSparkAction(db, p, day, cmd);
      } else if (typeof cmd === "string" && cmd.startsWith("estate-")) {
        message = estateAction(w, p, realm(h, g), r, cmd, a, day);
      } else if (typeof cmd === "string" && cmd.startsWith("portal-")) {
        assert(DAY_OPEN || a.to !== "twin", RING_CLOSED, 409);
        // Both halves of the charted world live in this layer; only the lift crosses the equator.
        message = portalAction(w, p, realm(h, g), r, cmd, a, (spot, half) => {
          put(p.id, h.id, spot);
          if (half === "day") (p.journey ??= { claimed: {} }).visitedDay = true;
        });
      } else if (typeof cmd === "string" && cmd.startsWith("regional-")) {
        message = regionTrialAction(db,p,h,r,questView(w,p,s).equipped,now(),cmd,a,!!g?.surveyed.includes(p.id));
      } else if (typeof cmd==="string" && cmd.startsWith("scene-")) {
        message=workshopAction(db,w,p,h,r,cmd,a);
      } else if (cmd === "claim-home") {
        assert(
          !g && at(s.points.find((t) => t.id === "home")),
          "Visit Lantern Court.",
          409,
        );
        assert(!homeFor.get(p.id), "You already hold a homestead.", 409);
        const n = db
          .prepare("SELECT COALESCE(MAX(slot),-1)+1 AS n FROM gv.homes")
          .get().n;
        db.prepare("INSERT INTO gv.homes VALUES(?,?,?,?)").run(
          p.id,
          n,
          48 + 16 * Math.floor(n / 3),
          16 * (n % 3),
        );
        message = "Homestead registered. Track your plot in the field kit.";
      } else if (cmd === "place-signal-lamp") {
        const home = homeFor.get(p.id);
        assert(
          !g && home && p.bag["Signal lamp plan"],
          "Bring the expedition plan to your homestead.",
          409,
        );
        const x = home.x0 + 5,
          z = home.z0 + 5;
        assert(
          Math.hypot(r.x - x - 0.5, r.z - z - 0.5) <= 6,
          "Approach your plot marker.",
          409,
        );
        assert(
          !p.bag["Mounted signal lamp"],
          "Your lamp is already mounted.",
          409,
        );
        let y = 57;
        while (y > 0 && naturalExpeditionBlock(h.seed, x, y, z,!h.south) === BLOCK.air)
          y--;
        assert(Math.abs(r.y - y) < 6, "Stand at the plot marker.", 409);
        assert(
          !db
            .prepare(
              "SELECT 1 FROM ml_explorers WHERE layer=? AND seen_at>=? AND abs(x-?)<.9 AND abs(z-?)<.9",
            )
            .get(h.id, now() - 15000, x + 0.5, z + 0.5),
          "Step aside from the lamp base.",
          409,
        );
        const blocks = [BLOCK.brick, BLOCK.glass, BLOCK.lantern];
        const used = db.prepare(
          "SELECT block FROM ml_blocks WHERE layer=? AND x=? AND y=? AND z=?",
        );
        const write = db.prepare(
          "INSERT OR REPLACE INTO ml_blocks(layer,x,y,z,block,renew_at,author) VALUES(?,?,?,?,?,NULL,?)",
        );
        blocks.forEach((b, i) => {
          assert(
            !used.get(h.id, x, y + 1 + i, z)?.block,
            "Clear the lamp base first.",
            409,
          );
          write.run(h.id, x, y + i + 1, z, b, p.id);
        });
        p.bag["Mounted signal lamp"] = 1;
        message = "Your signal lamp now lights the homestead.";
      } else if (cmd === "share-treasure") {
        assert(
          g && at(SOUTH_CAMP) && g.surveyed.includes(p.id),
          "Visit the signal and return to camp.",
          409,
        );
        pay(
          g.surveyed.filter((id) => g.members.includes(id)),
          slot(g, "treasure"),
          12,
        );
        message = "Reserved treasure shared among contributors.";
      } else {
        assert(
          Math.abs(r.y - 15) <= 7,
          "Return to ground level to interact.",
          409,
        );
        try {
          if (cmd === "submit-field-photo") {
            const job = questView(w, p, s).jobs.find((j) => j.id === a.job);
            assert(job?.type === "photo", "Choose a photo commission.");
            const jpeg = fieldJpeg(a.image);
            const photo = createHash("sha256")
              .update(JSON.stringify([h.id, p.id, a.job]))
              .digest("hex");
            message = questAction(w, p, s, "do-job", {
              job: a.job,
              proof: "Field photograph",
              fieldPhoto: photo,
            });
            db.prepare("INSERT INTO gv.photos VALUES(?,?,?,?,?)").run(
              photo,
              h.id,
              a.job,
              p.id,
              jpeg,
            );
          } else {
            assert(!Object.hasOwn(a, "fieldPhoto"), "Use the field camera.");
            message = questAction(w, p, s, cmd, a);
          }
        } catch (err) {
          assert(false, err.message, 409);
        }
      }
      record.run(p.id, key, digest, message);
      return snap(w, p, next, message);
    }, { touch: true });
  }
  return {
    photo(actor, id) {
      return run(actor, (w, p, g) => {
        const state = snap(w, p, g);
        assert(
          state.quests.jobs.some((j) => j.photos.some((f) => f.id === id)),
          "Photo unavailable.",
          404,
        );
        const row = db
          .prepare("SELECT jpeg FROM gv.photos WHERE scope=? AND id=?")
          .get(state.world.id, id);
        assert(row, "Photo unavailable.", 404);
        return Buffer.from(row.jpeg);
      });
    },
    /** x0, z0: the 16-block homestead corner; x, z: the exact column, for parcels of the land register. */
    ownsLand(actor, x0, z0, x, z) {
      const home = homeFor.get(actor.id);
      if (home && home.x0 === x0 && home.z0 === z0) return true;
      if (x === undefined) return false;
      deeds ??= JSON.parse(read.get()?.body ?? "{}").estate?.parcels ?? {};
      const parcel = parcelAt(x, z);
      return !!parcel && deeds[parcel.id]?.owner === actor.id;
    },
    workshop: actor => run(actor,(w,p,g)=>{const h=summary(g);return workshopView(w,p,h,row.get(h.id,p.id))}),
    status: (actor) => run(actor, (w, p, g) => {
      // The Day half is the same layer as the Night half, so the world view is told apart by this flag alone.
      const h = summary(g);
      return halfOf(g, row.get(h.id, p.id)) === "day" ? { ...h, day: true } : h;
    }),
    state: (actor) => run(actor, (w, p, g) => snap(w, p, g)),
    finds,
    realm: realmView,
    wild,
    bonk: bonkLick,
    hunt,
    collect,
    action,
    allow(actor, layer) {
      return run(actor, (w, p, g) =>
        assert(
          (layer ?? DEFAULT_LAYER) === scopeOf(g),
          "This world belongs to a different expedition.",
          403,
        ),
      );
    },
  };
}

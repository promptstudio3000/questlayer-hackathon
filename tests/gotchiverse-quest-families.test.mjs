import assert from "node:assert/strict";
import {
  questAction,
  questView,
  playerScene,
} from "../server/layer/gotchiverse-quests.mjs";
import { fieldSites } from "../server/layer/gotchiverse-world.mjs";
function sceneFor(id, leg = 0) {
  const seed = id ? 17011 : 334462;
  return {
    seed,
    leg,
    south: !!id,
    points: fieldSites(seed, !!id).map((p) => ({ ...p, y: p.z })),
  };
}
const s = sceneFor(),
  world = { players: {}, receipts: [] };
const make = (id) =>
  (world.players[id] = { id, name: id, x: 0, y: 0, balance: 10, bag: {} });
const p = make("Tern"),
  other = make("Finch");
const move = (p, id, scene = s) =>
  Object.assign(
    p,
    (({ x, y }) => ({ x, y }))(scene.points.find((t) => t.id === id)),
  );
const act = (action, payload = {}, actor = p, scene = s) =>
  questAction(world, actor, scene, action, payload);
const view = (actor = p, scene = s) => questView(world, actor, scene);
const at = (id, action, payload = {}, actor = p) => {
  move(actor, id);
  return act(action, payload, actor);
};
let clock = Date.now();
const realNow = Date.now;
Date.now = () => clock;
function winDuel(actor,scene=s){
  const f=actor.questBook.scenes.north.fight;
  while(view(actor,scene).fight){
    const pick=f.duel.picks[f.step],counter={strike:1,guard:2,trick:0}[pick];
    act("move-rune",{value:counter},actor,scene);clock=f.pulseAt;
    act("duel-tap",{},actor,scene);
  }
}
function win(kind, id) {
  if (id === "wisp") {
    assert.ok(!playerScene(world, p, s).points.some((t) => t.id === "wisp"));
    move(p, id);
    act("investigate-glint");
    assert.ok(playerScene(world, p, s).points.some((t) => t.id === "wisp"));
  }
  if (id === "boss") clock += 31000;
  at(id, "encounter", { kind, id });
  const f = p.questBook.scenes.north.fight;
  if (kind === "quiz")
    for (const q of f.questions)
      act("move-rune", { value: q.options.indexOf(q.answer) });
  if (kind === "memory") {
    clock += 2500;
    for (const value of f.seq) act("move-rune", { value });
  }
  if (kind === "duel")
    winDuel(p);
  if (kind === "rhythm")
    for (let i = 0; i < 6; i++) {
      clock += 700;
      act("move-rune", { value: 0 });
    }
  if (kind === "trace") {
    const nodes = f.seq.map((n) => [
        ((n % 3) + 0.5) / 3,
        (Math.floor(n / 3) + 0.5) / 3,
      ]),
      samples = [nodes[0]];
    for (let i = 1; i < nodes.length; i++)
      for (let j = 1; j <= 12; j++)
        samples.push(
          nodes[i].map(
            (n, k) => nodes[i - 1][k] + ((n - nodes[i - 1][k]) * j) / 12,
          ),
        );
    act("draw-runes", { samples });
  }
  assert.equal(view().fight, null);
}
assert.throws(() => act("field-step", { id: "visit" }), /closer/);
for (const [i, kind] of ["quiz", "rhythm", "trace", "memory", "duel"].entries())
  win(kind, ["guardian", "gate", "vent1", "wisp", "boss"][i]);
win("quiz", "boss");
win("duel", "boss");
assert.ok(view().auras.includes("Hull Crest"));
for (const q of view().maps) {
  let current = q;
  while (!current.done) {
    const site = current.targets.at(-1);
    move(p, site);
    act("field-step", {
      id: q.id,
      target: site,
      answer: s.points.find((t) => t.id === "signal").description,
    });
    current = view().maps.find((x) => x.id === q.id);
  }
}
at("market", "speak", { id: "market" });
at("camp", "discover");
act("daily");
assert.throws(() => act("daily"));
at("market", "trade");
at("altar", "craft");
act("wear", { item: "Beacon Crown" });
act("roll");
assert.throws(() => act("roll"));
for (const type of view().types) {
  move(other, "market");
  act(
    "post-job",
    {
      type,
      title: "Verify " + type,
      target: "gate",
      answer: "gold",
      amount: type === "answer" ? 2 : 0,
    },
    other,
  );
  const job = view().jobs.at(-1).id;
  if (type === "deliver" || type === "chain") at("market", "do-job", { job });
  if (type === "meet") at("gate", "check-in", {}, other);
  if (type === "recurring") {
    at("gate", "do-job", { job });
    assert.throws(() => act("do-job", { job }));
    clock += 31000;
  }
  at("gate", "do-job", { job, answer: "gold", proof: "Local evidence sketch" });
  if (["photo", "create"].includes(type))
    act("do-job", { job, worker: p.id, decision: "approve" }, other);
  assert.ok(view().jobs.find((j) => j.id === job).done, type);
  assert.throws(() => act("do-job", { job, answer: "gold" }));
}
assert.equal(p.balance, 12);
assert.equal(other.balance, 8);
assert.equal(world.receipts.length, 1);
for (const kind of ["visit", "trail", "chest"]) {
  let ids = kind === "trail" ? ["home", "dock"] : ["signal"];
  act("post-route", { kind, title: "Field route", ids }, other);
  let route = view().routes.at(-1).id;
  assert.throws(() => act("walk-route", { id: route }));
  act("review-route", { id: route, decision: "approve" });
  for (const stop of ids) at(stop, "walk-route", { id: route });
  assert.ok(view().routes.at(-1).done);
}
at(
  "home",
  "add-secret",
  { title: "Glass chart", text: "Blue glass", target: "home", via: "gate" },
  other,
);
const secret = view().secrets.at(-1);
at("gate", "seek-secret", { id: secret.id });
at("home", "seek-secret", { id: secret.id });
assert.equal(view().secrets.at(-1).reveal, "Blue glass");
at(
  "home",
  "add-secret",
  {
    kind: "private",
    title: "Private chart",
    text: "Hidden foundry",
    target: "home",
  },
  other,
);
const hidden = view(other).secrets.at(-1);
assert.ok(hidden.code);
assert.ok(!view().secrets.some((t) => t.id === hidden.id));
assert.throws(() => act("seek-secret", { id: hidden.id }));
assert.throws(() => act("unlock-secret", { code: "no key" }));
act("unlock-secret", { code: hidden.code });
at("home", "seek-secret", { id: hidden.id });
assert.equal(view().secrets.at(-1).code, undefined);
at(
  "home",
  "add-secret",
  {
    kind: "sponsored",
    prize: 2,
    slots: 2,
    title: "Sponsored chart",
    text: "The red glass vein",
    target: "home",
  },
  other,
);
const paid = view().secrets.at(-1);
assert.equal(other.balance, 4);
act("seek-secret", { id: paid.id });
assert.equal(p.balance, 14);
assert.throws(() => act("seek-secret", { id: paid.id }));
act("close-secret", { id: paid.id }, other);
assert.equal(other.balance, 6);
assert.equal(world.receipts.length, 2);
const south = sceneFor("southern-test", 1);
const extra = south.points.filter((p) => /^vent/.test(p.id)).slice(-3);
for (const q of extra) {
  move(p, q.id, south);
  act("field-step", { id: "hunt", target: q.id }, p, south);
}
assert.ok(view(p, south).maps.find((q) => q.id === "hunt").done);
// A new UTC week restores the sentinel. Different contributors share the crest.
clock += 7 * 24 * 3600 * 1000;
assert.equal(view().boss, 3);
for (const actor of [other, p, other]) {
  clock += 31000;
  at("boss", "encounter", { kind: "duel", id: "boss" }, actor);
  const f = actor.questBook.scenes.north.fight;
  winDuel(actor);
}
assert.equal(view().boss, 0);
assert.ok(view(other).auras.includes("Hull Crest"));
assert.equal(
  view(other).jobs.filter((j) => j.id.startsWith("guild-")).length,
  10,
);
const movedScene = {
  ...s,
  points: [
    ...s.points,
    {
      id: "roamer1",
      x: 2,
      y: 2,
      name: "Tread",
      description: "A rolling machine",
    },
  ],
};
Object.assign(p, { x: 2, y: 2 });
act("encounter", { id: "roamer1", kind: "duel" }, p, movedScene);
movedScene.points.at(-1).x = 5;
winDuel(p,movedScene);
assert.equal(view(p, movedScene).fight, null);
// Independent appeal, best-entry selection, paid chart and two refund paths.
const referee = make("Referee"),
  entrant = make("Robin");
act("invite-curator", { explorer: referee.id });
at(
  "market",
  "post-job",
  {
    type: "create",
    target: "gate",
    title: "Draw the crest",
    mode: "review",
    amount: 2,
  },
  other,
);
let reviewed = view().jobs.at(-1).id;
at("gate", "do-job", { job: reviewed, proof: "Seal drawing" }, p);
act("do-job", { job: reviewed, worker: p.id, decision: "reject" }, other);
assert.throws(() => act("cancel-job", { job: reviewed }, other));
act(
  "do-job",
  { job: reviewed, appeal: "The original artwork shows the crest." },
  p,
);
assert.throws(() =>
  act("do-job", { job: reviewed, worker: p.id, ruling: "overturn" }, p),
);
assert.throws(() =>
  act("do-job", { job: reviewed, worker: p.id, ruling: "overturn" }, other),
);
const awarded = p.balance;
act("do-job", { job: reviewed, worker: p.id, ruling: "overturn" }, referee);
assert.equal(p.balance, awarded + 2);
assert.throws(() =>
  act("do-job", { job: reviewed, worker: p.id, ruling: "overturn" }, referee),
);

act(
  "post-job",
  {
    type: "photo",
    target: "gate",
    title: "Choose the best gate portrait",
    mode: "best",
    amount: 3,
  },
  other,
);
let contest = view().jobs.at(-1).id;
at("gate", "do-job", { job: contest, proof: "Gate portrait at dawn" }, p);
at("gate", "do-job", { job: contest, proof: "Gate portrait at dusk" }, entrant);
const starting = entrant.balance;
act("do-job", { job: contest, worker: entrant.id, decision: "approve" }, other);
assert.equal(entrant.balance, starting + 3);
assert.equal(view().jobs.at(-1).status, "not selected");
assert.throws(() =>
  act("do-job", { job: contest, worker: p.id, decision: "approve" }, other),
);

at(
  "home",
  "add-secret",
  {
    kind: "paid",
    price: 10,
    title: "A secret inscription",
    text: "At the doorstep: turn north.",
    target: "home",
  },
  other,
);
const chart = view().secrets.at(-1).id;
assert.equal(view().secrets.at(-1).target, undefined);
const buyerStart = p.balance,
  sellerStart = other.balance;
act("buy-secret", { id: chart });
assert.equal(p.balance, buyerStart - 10);
assert.equal(other.balance, sellerStart);
assert.equal(view().secrets.at(-1).target, "home");
assert.throws(() => act("buy-secret", { id: chart }));
at("home", "seek-secret", { id: chart });
assert.equal(other.balance, sellerStart + 9);
assert.equal(world.localMarketFees, 1);
assert.throws(() => act("seek-secret", { id: chart }));
const beforeRefund = entrant.balance;
act("buy-secret", { id: chart }, entrant);
act("dispute-secret", { id: chart, reason: "Inscription unreadable" }, entrant);
assert.throws(() =>
  act(
    "resolve-secret",
    { id: chart, buyer: entrant.id, ruling: "refund" },
    other,
  ),
);
act(
  "resolve-secret",
  { id: chart, buyer: entrant.id, ruling: "refund" },
  referee,
);
assert.equal(entrant.balance, beforeRefund);
assert.throws(() =>
  act(
    "resolve-secret",
    { id: chart, buyer: entrant.id, ruling: "refund" },
    referee,
  ),
);
const held = referee.balance;
act("buy-secret", { id: chart }, referee);
act("close-secret", { id: chart }, other);
assert.equal(referee.balance, held);
assert.throws(() => act("close-secret", { id: chart }, other));
assert.equal(other.balance, sellerStart + 9);
Date.now = realNow;
console.log(
  "PASS: seven map templates, errand, five challenge formats, all ten commission types, shared boss, lore, crafts, dailies, creator routes, Secrets, checks and funded replay.",
);

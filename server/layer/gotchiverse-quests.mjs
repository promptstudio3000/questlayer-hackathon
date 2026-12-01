// Local virtual-world evidence. All checks run against the persisted player position.
import { randomInt, randomUUID, randomBytes, createHash } from "node:crypto";

import {fieldQuestions} from "./gotchiverse-quiz.mjs";
import {createDuel,duelRound,duelStart,duelOver,duelVerdict,STANCES} from "../actors/challenges/duel.mjs";

const maps = [
  [
    "visit",
    "First footsteps",
    "Reach the gate and record the passage.",
    ["gate"],
  ],
  [
    "trail",
    "The keeper’s rounds",
    "Follow the signal from the keeper through the market to the dock.",
    ["keeper", "market", "dock"],
  ],
  [
    "return",
    "Borrowed compass",
    "Carry a compass to the gate, then the dock, and return it to the keeper.",
    ["keeper", "gate", "dock", "keeper"],
  ],
  [
    "chest",
    "Behind the ward",
    "Win an encounter with the guardian, then inspect the chest.",
    ["chest"],
  ],
  [
    "poi",
    "A light on the water",
    "Find the signal station and inspect its mechanism.",
    ["signal"],
  ],
  [
    "hunt",
    "Three signatures",
    "Survey three different vents in any order.",
    ["vent1", "vent2", "vent3"],
  ],
  [
    "clue",
    "A landmark remembered",
    "Inspect the signal station, then recall the site description.",
    ["signal"],
  ],
  [
    "errand",
    "Market delivery",
    "Take Copper’s lens to Skiff. Once home again, sign the market ledger.",
    ["market", "dock", "market"],
  ],
];
const actors = [
  [
    "home",
    "Sable",
    "Storyteller",
    "The Citaadel shelters the Great Portal. Beyond its walls, some old machines still follow orders.",
  ],
  ["market", "Copper", "Trader", "I exchange two shards for a signal lens."],
  [
    "keeper",
    "Orra",
    "Keeper",
    "Keep your field notes. A completed survey can never be lost at sea.",
  ],
  [
    "dock",
    "Skiff",
    "Quest giver",
    "The port needs a runner. Look for Market delivery on the board.",
  ],
  [
    "signal",
    "Prism",
    "Wandering rare",
    "My signal is clearest between storms. Look carefully at this station.",
  ],
  ["gate", "Tread", "Roamer", "The rolling machine pivots toward the gate."],
  ["vent1", "Dire Tire", "Roamer", "Tracks circle the vent."],
  [
    "guardian",
    "Brassjaw",
    "Guardian",
    "A heavy ward links this guardian to the chest.",
  ],
  ["vent2", "Beam Eye", "Guardian", "A single lens snaps into focus."],
  [
    "wisp",
    "Pocket Wisp",
    "Hidden encounter",
    "A glint in the dust. Reach it and listen.",
  ],
  [
    "boss",
    "Keelbreaker",
    "Shared boss",
    "Each winning encounter breaks one hull plate.",
  ],
];
const foes = new Set(["gate", "vent1", "guardian", "vent2", "wisp", "boss"]);
foes.add("roamer1");
foes.add("roamer2");
function actorsIn(scene) {
  return actors.filter(([id])=>id!=="signal" || scene.prismVisible!==false).map(([id, ...details]) => {
    const roaming = { gate: "roamer1", vent1: "roamer2" }[id];
    return [roaming && by(scene, roaming) ? roaming : id, ...details];
  });
}
const formats = ["quiz", "rhythm", "trace", "memory", "duel"];
const types = [
  "go",
  "photo",
  "deliver",
  "meet",
  "collect",
  "event",
  "answer",
  "create",
  "recurring",
  "chain",
];
const hash = (v) =>
  createHash("sha256").update(v.trim().toLowerCase()).digest("hex");
const day = () => new Date().toISOString().slice(0, 10);
const scope = (s) => (s.south ? "expedition:" + (s.id ?? s.seed) + ":" + s.leg : "north");
const by = (s, id) => s.points.find((p) => p.id === id);
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const near = (p, q) => q && dist(p, q) <= 5;
const need = (ok, m) => {
  if (!ok) throw Error(m);
};
const point = (s, p, id) => {
  const q = by(s, id);
  need(near(p, q), "Move closer to " + (q?.name ?? "the site") + ".");
  return q;
};
const shuffle = (a) => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    let j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
function seedBoard(shared) {
  const author = "harbour-guild";
  const seeds = [
    ["go", "Inspect the cracked tide gate", "gate"],
    ["photo", "Document the mark on the keeper’s crest", "keeper"],
    ["deliver", "Bring a market parcel to the ferry", "dock"],
    ["meet", "Meet another cartographer at camp", "camp"],
    ["collect", "Bring a shard to the foundry", "altar"],
    ["event", "Report after the sentinel watch", "boss"],
    ["answer", "How many arches guard Tide Gate? Spell the number.", "gate"],
    ["create", "Draw the sail emblem for the ferry crew", "dock"],
    ["recurring", "Record two watch changes", "signal"],
    [
      "chain",
      "Collect a shipping order and log it at the keeper’s steps",
      "keeper",
    ],
  ];
  shared.jobs.push(
    ...seeds.map(([type, title, target]) => ({
      id: "guild-" + type,
      title,
      type,
      target,
      author,
      authorName: "Harbour Guild",
      amount: 0,
      remaining: 0,
      key: type === "answer" ? hash("two") : null,
      proofs: {},
    })),
  );
  shared.routes ??= [];
  shared.routes.push(
    ...[
      ["visit", "Copper on the wind", ["market"]],
      ["trail", "Last ferry inspection", ["keeper", "signal", "dock"]],
      ["chest", "The harbour archive", ["chest"]],
    ].map(([kind, title, ids]) => ({
      id: "harbour-" + kind,
      kind,
      title,
      ids,
      author,
      status: "published",
    })),
  );
  shared.secrets.push({
    id: "first-chart",
    title: "The old tide marks",
    text: "A line in the keeper’s ledger still matches the worn tide mark at the ferry.",
    via: "keeper",
    target: "dock",
    kind: "route",
    author,
  });
  shared.seeded = true;
}
function state(w, p, s) {
  p.questBook ??= {
    xp: 0,
    log: [],
    scenes: {},
    daily: {},
    auras: [],
    shards: 0,
    tickets: 0,
    claims: {},
  };
  const b = p.questBook,
    key = scope(s);
  const local = (b.scenes[key] ??= {
    runs: {},
    wins: {},
    talk: [],
    finds: [],
    taskRuns: {},
    secrets: {},
  });
  const d = (b.daily[day()] ??= {
    explore: false,
    talk: false,
    win: false,
    paid: false,
  });
  w.questWorld ??= { scenes: {} };
  const shared = (w.questWorld.scenes[key] ??= {
    jobs: [],
    secrets: [],
    boss: { day: "", hp: 3, hits: {} },
    art: [],
  });
  if (!s.south && !shared.seeded) seedBoard(shared);
  const monday = new Date(Date.now());
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const week = monday.toISOString().slice(0, 10);
  if (shared.boss.week !== week)
    shared.boss = { week, hp: 3, hits: {}, last: {} };
  w.localCurators ??= [Object.keys(w.players ?? {})[0] ?? p.id];
  return { b, local, d, shared };
}
function log(b, text, xp = 0) {
  b.xp += xp;
  b.log.unshift(text);
  b.log = b.log.slice(0, 30);
  return text;
}
function ring(b, id) {
  if (!b.auras.includes(id)) b.auras.push(id);
}
const freshRun = () => ({ i: 0, seen: [], done: false });
function dataFor(s, id) {
  const original = maps.find((q) => q[0] === id);
  const southCopy = {
    visit:["Under the broken arch","Read the weather marks on the expedition arch."],
    trail:["Supply caravan","Log the keeper, caravan and return mooring in order."],
    return:["A surveyor’s compass","Read the arch and mooring bearings, then return to the keeper."],
    chest:["A buried lockbox","Defeat the shield crawler to open its cache."],
    poi:["Signal from the frontier","Reach the station beyond camp."],
    hunt:["Three field samples","Choose three different survey sites from the five on this frontier."],
    clue:["Read the beacon","Count the fins on this expedition’s signal lamp."],
    errand:["A boatman's stores","Take supplies from the caravan to the mooring, then return for the boatman’s mark."]
  };
  const row=original&&s.south?[id,...southCopy[id],original[3]]:original;
  if (!row || !row[3].every((t) => by(s, t))) return;
  if (id === "hunt")
    return [
      ...row.slice(0, 3),
      s.points
        .filter((p) => p.kind === "vent" || /^vent[0-9]+$/.test(p.id))
        .map((p) => p.id),
    ];
  return row;
}
function landmarkQuestion(s) {
  if(s.fins)return {prompt:"How many fins surround this beacon?",choices:["2","3","4","5"]};
  let q = by(s, "signal"),
    other = s.points.filter(
      (p) => p.id !== q.id && p.description && p.description !== q.description,
    );
  return {
    prompt: "Which observation belongs to " + q.name + "?",
    choices: [...new Set([q.description, ...other.map((p) => p.description)])]
      .slice(0, 4)
      .sort(),
  };
}
function finishFight(b, l, d, world, won, players) {
  const f = l.fight;
  delete l.fight;
  if (!won) return log(b, "Challenge missed. Read the pattern and try again.");
  d.win = true;
  const id = f.foe;
  if (id === "boss") {
    const boss = world.boss;
    if (boss.hp <= 0) return "The boss was already defeated.";
    boss.hp--;
    boss.hits[f.player] = (boss.hits[f.player] ?? 0) + 1;
    boss.last[f.player] = Date.now();
    if (!boss.hp)
      for (const id of Object.keys(boss.hits)) {
        const book = players?.[id]?.questBook;
        if (book) ring(book, "Hull Crest");
      }
    return log(b, "Hull struck. " + boss.hp + " plates remain.", 2);
  }
  if (l.wins[id] === day())
    return log(
      b,
      "Practice complete. Today’s encounter prize was already claimed.",
    );
  l.wins[id] = day();
  b.shards += 2;
  if (id === "wisp") b.tickets++;
  return log(
    b,
    id === "guardian"
      ? "Ward released. Open the chest nearby."
      : id === "wisp"
        ? "Wisp ticket found. Use it in your field kit."
        : "Won two element shards.",
    10,
  );
}
function startFight(p, s, id, kind, l, world) {
  const site = point(s, p, id);
  need(
    actorsIn(s).some((actor) => actor[0] === id),
    "That encounter has moved.",
  );
  need(foes.has(id) && formats.includes(kind), "Unknown encounter.");
  need(id !== "wisp" || l.wispFound, "Investigate the glint first.");
  need(
    id !== "boss" || world.boss.hp > 0,
    "The shared boss is down for this week.",
  );
  if (id === "boss" && world.boss.last[p.id])
    need(
      Date.now() - world.boss.last[p.id] >= 30000,
      "The sentinel is braced. Return after 30 seconds or let a crew member strike.",
    );
  const f = {
    anchor: { x: site.x, y: site.y },
    foe: id,
    player: p.id,
    kind,
    step: 0,
    score: 0,
    start: Date.now(),
    seq: Array.from({ length: kind === "trace" ? 5 : 6 }, () => randomInt(4)),

  };
  if(kind==="quiz")f.questions=fieldQuestions(s,id);
  if(kind==="duel"){
    const archetype=id==="wisp"?"lurker":["guardian","vent2","boss"].includes(id)?"guardian":"roamer";
    f.duel=createDuel(randomUUID(),{archetype});
    f.round=duelStart(f.duel);f.level=1;
    delete l.duelResult;
  }
  if (kind === "trace")
    f.seq = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, 5);
  l.fight = f;
  return "Challenge started.";
}
function playFight(p, s, z, input, players) {
  const { b, local: l, d, shared: w } = z,
    f = l.fight;
  need(f, "Choose a challenge first.");
  need(near(p, f.anchor ?? by(s, f.foe)), "Return to the encounter site.");
  const val = Number(input);
  need(Number.isInteger(val) && val >= 0, "Invalid move.");
  if (f.kind === "quiz") {
    need(val < 4, "Pick an answer.");
    if(Date.now()-f.start>65000)return finishFight(b,l,d,w,false,players);
    const q = f.questions[f.step];
    if (q.options[val] === q.answer) f.score++;
    if (++f.step === 3) return finishFight(b, l, d, w, f.score >= 2, players);
  } else if (f.kind === "duel") {
    need(val < 3, "Choose a stance.");
    if(f.duel){
      need(f.armed===undefined,"Tap the closing ring first.");
      f.armed=val;f.pulseAt=Date.now()+f.duel.targets[f.step];
      return "Stance locked. Tap as the ring closes.";
    }
    // A persisted fight started by an older local build can still finish.
    const enemy = f.stances[f.step],
      delta = (val - enemy + 3) % 3;
    f.score += delta === 0 ? 1 : delta === 1 ? 2 : 0;
    f.last = "Opponent chose " + ["Strike", "Guard", "Trick"][enemy] + ".";
    if (++f.step === 3) return finishFight(b, l, d, w, f.score >= 3, players);
  } else if (f.kind === "rhythm") {
    const beat = Math.round((Date.now() - f.start) / 700);
    need(
      beat >= 1 && beat <= 8 && beat > (f.beat ?? 0),
      "Tap once on each pulse.",
    );
    f.beat = beat;
    if (Math.abs(Date.now() - f.start - beat * 700) < 230) f.score++;
    if (beat === 8 || f.score >= 6)
      return finishFight(b, l, d, w, f.score >= 6, players);
  } else {
    if (f.kind === "memory")
      need(Date.now() - f.start >= 2400, "Watch the runes first.");
    if (f.seq[f.step] !== val) return finishFight(b, l, d, w, false);
    if (++f.step === f.seq.length)
      return finishFight(b, l, d, w, true, players);
  }
  return f.last ?? "Move recorded.";
}
const name = (v) =>
  String(v ?? "")
    .trim()
    .slice(0, 100);
const taskStops=j=>j.steps??["market",j.target];
const chartStops=t=>t.stops??[t.via,t.target].filter(Boolean);
function validStops(scene,stops,max){
  return Array.isArray(stops)&&stops.length>=2&&stops.length<=max&&stops.every((id,i)=>typeof id==="string"&&by(scene,id)&&id!==stops[i-1]&&!["roamer1","roamer2","glint","wisp"].includes(id));
}
function taskVisible(j,id){
  return !j.visibility||j.visibility==="public"||j.author===id||j.audience?.includes(id)||j.admitted?.includes(id);
}
function makeJob(world, shared, p, s, a) {
  const type = name(a.type),
    target = name(a.target);
  need(types.includes(type) && by(s, target), "Choose a valid type and site.");
  const title = name(a.title);
  need(title.length >= 3, "Give the commission a title.");
  need(shared.jobs.length < 180, "This board is full.");
  if (type === "answer") need(name(a.answer), "Provide the answer.");
  const amount = Number(a.amount ?? 0);
  need(
    Number.isSafeInteger(amount) && amount >= 0 && amount <= (p.balance ?? 0),
    "Choose a funded prize within your local balance.",
  );
  const mode = a.mode ?? "standard";
  need(["standard", "review", "best"].includes(mode), "Unknown award mode.");
  const steps=(type==="chain"||type==="deliver")?[...(Array.isArray(a.stops)&&a.stops.length?a.stops:["market"]),target]:undefined;
  const visibility=a.visibility??"public",audience=[];
  need(["public","link","private","user","group"].includes(visibility),"Choose a valid audience.");
  if(visibility==="user"||visibility==="group"){
    const handles=String(a.audience??"").split(",").map(n=>n.trim()).filter(Boolean);
    for(const handle of handles){
      const matches=Object.values(world.players??{}).filter(u=>u.id===handle||u.name===handle);
      need(matches.length===1&&matches[0].id!==p.id,"Use a unique explorer name or ID.");
      if(!audience.includes(matches[0].id))audience.push(matches[0].id);
    }
    need(visibility==="user"?audience.length===1:audience.length>=2&&audience.length<=20,"Choose one explorer or a group of 2–20.");
  }
  if(steps)need(validStops(s,steps,12),"Choose a route with distinct consecutive stops.");
  const rounds=type==="recurring"?Number(a.rounds??2):undefined;
  if(type==="recurring")need(Number.isInteger(rounds)&&rounds>=2&&rounds<=12,"Choose 2 to 12 rounds.");
  if (amount) p.balance -= amount;
  const job = {
    steps,rounds,mode,visibility,audience,admitted:[],invite:visibility==="private"?randomBytes(12).toString("hex"):undefined,
    amount,
    remaining: amount,
    id: randomUUID(),
    title,
    type,
    target,
    author: p.id,
    authorName: p.name,
    key: type === "answer" ? hash(name(a.answer)) : null,
    proofs: {},
  };
  shared.jobs.push(job);
  return "Commission posted.";
}
function settleJob(world, b, r, j, p) {
  if (j.amount) {
    need(j.remaining >= j.amount, "Commission already awarded.");
    j.remaining -= j.amount;
    p.balance = (p.balance ?? 0) + j.amount;
    world.receipts ??= [];
    world.receipts.push({
      id: "job:" + j.id,
      player: p.id,
      amount: j.amount,
      source: "commission",
      status: "confirmed",
      date: new Date().toISOString(),
    });
  }
  r.done = true;
  return log(b, "Completed: " + j.title, 8);
}
const appealWindow = 3 * 24 * 60 * 60 * 1000;
function canArbitrate(world, job, worker, proof, person) {
  return (
    world.localCurators.includes(person) &&
    ![job.author, worker, proof.reviewer].includes(person)
  );
}
function approveProof(world, scene, job, workerId) {
  const worker = world.players?.[workerId];
  need(worker, "Explorer unavailable.");
  const ws = state(world, worker, scene),
    run = (ws.local.taskRuns[job.id] ??= freshRun());
  need(!run.done, "Already settled.");
  if (job.amount || job.mode === "best") {
    need(!job.winner, "Winner already selected.");
    for (const [id, proof] of Object.entries(job.proofs)) {
      if (id === workerId) continue;
      need(
        proof.status !== "appealed" &&
          !(proof.status === "rejected" && Date.now() < proof.until),
        "Resolve outstanding appeals first.",
      );
    }
    job.winner = workerId;
    for (const [id, proof] of Object.entries(job.proofs))
      if (id !== workerId && proof.status === "pending")
        proof.status = "not selected";
  }
  settleJob(world, ws.b, run, job, worker);
  job.proofs[workerId].status = "paid";
}
function jobAct(world, b, l, w, p, s, a) {
  const j = w.jobs.find((x) => x.id === a.job);
  need(j && !j.closed && (taskVisible(j,p.id)||(a.ruling&&Object.values(j.proofs).some(proof=>proof.status==="appealed")&&world.localCurators.includes(p.id))), "Commission unavailable.");
  need(!j.winner, "Winner already selected.");
  if (j.amount) need(j.remaining >= j.amount, "Commission already awarded.");
  if (a.appeal) {
    const proof = j.proofs[p.id];
    need(
      proof?.status === "rejected" && Date.now() <= proof.until,
      "Appeal window closed.",
    );
    const reason = name(a.appeal);
    need(reason.length >= 4, "Explain the appeal.");
    proof.status = "appealed";
    proof.reason = reason;
    return "Appeal submitted to an independent curator.";
  }
  if (a.ruling) {
    const proof = j.proofs[a.worker];
    need(
      proof?.status === "appealed" &&
        canArbitrate(world, j, a.worker, proof, p.id),
      "An independent curator must resolve this appeal.",
    );
    need(["uphold", "overturn"].includes(a.ruling), "Unknown ruling.");
    if (a.ruling === "uphold") proof.status = "final rejection";
    else if (j.mode === "best") {
      proof.status = "pending";
      proof.reinstated = true;
    } else approveProof(world, s, j, a.worker);
    proof.arbiter = p.id;
    return "Appeal resolved.";
  }
  if (a.decision) {
    need(["approve", "reject"].includes(a.decision), "Unknown review.");
    need(
      (j.author === p.id ||
        (j.author === "harbour-guild" && world.localCurators.includes(p.id))) &&
        a.worker !== p.id,
      "An independent author or guild curator must review this.",
    );
    let proof = j.proofs[a.worker];
    need(proof?.status === "pending", "Evidence already reviewed.");
    proof.reviewer = p.id;
    if (a.decision === "approve") approveProof(world, s, j, a.worker);
    else {
      need(
        !proof.reinstated,
        "A reinstated entry is eligible for winner selection.",
      );
      proof.status = "rejected";
      proof.until = Date.now() + appealWindow;
    }
    return "Review saved.";
  }
  let r = (l.taskRuns[j.id] ??= { i: 0, done: false });
  need(!r.done, "Already completed.");
  need(j.author !== p.id, "Choose another explorer’s commission.");
  const proof = j.proofs[p.id];
  need(!proof, "Evidence already submitted. Check its review status.");
  if (j.amount && j.mode !== "best") {
    const occupied = Object.entries(j.proofs).some(
      ([worker, entry]) =>
        worker !== p.id &&
        (["pending", "appealed"].includes(entry.status) ||
          (entry.status === "rejected" && Date.now() <= entry.until)),
    );
    need(!occupied, "The funded review slot is occupied.");
  }
  const needsProof =
    j.mode === "best" ||
    j.mode === "review" ||
    ["photo", "create"].includes(j.type);
  if (needsProof && !["deliver", "chain", "recurring"].includes(j.type))
    need(name(a.proof).length >= 4, "Describe your submission.");
  if (j.type === "deliver" || j.type === "chain") {
    const steps = taskStops(j);
    point(s, p, steps[r.i]);
    if (++r.i < steps.length)
      return "Stop confirmed. Continue to the next destination.";
  } else if (j.type === "recurring") {
    point(s, p, j.target);
    need(
      !r.last || Date.now() - r.last >= 30000,
      "Next local round opens in 30 seconds.",
    );
    r.last = Date.now();
    if (++r.i < (j.rounds??2)) return "Round confirmed. Return for the next watch.";
  } else if (j.type === "answer") {
    point(s, p, j.target);
    need(hash(name(a.answer)) === j.key, "Answer does not match.");
  } else if (j.type === "photo" || j.type === "create") {
    point(s, p, j.target);
    need(proof?.status !== "pending", "Waiting for author review.");
    need(name(a.proof).length >= 4, "Add your evidence or reference.");
    j.proofs[p.id] = { text: name(a.proof), status: "pending",...(a.fieldPhoto?{photo:a.fieldPhoto}:{}) };
    return "Evidence sent for local review.";
  } else if (j.type === "collect") {
    point(s, p, j.target);
    need(b.shards >= 1, "Bring one element shard.");
    b.shards--;
  } else if (j.type === "meet") {
    point(s, p, j.target);
    need(a.nearbyActor === undefined, "Unsupported evidence.");
    const candidates = Object.values(w.presence ?? {});
    need(
      candidates.some(
        (x) => x.id !== p.id && Date.now() - x.at < 60000 && dist(x, p) <= 4,
      ),
      "Another explorer must check in here within a minute.",
    );
  } else if (j.type === "event") {
    point(s, p, j.target);
    need(w.boss.hits[p.id], "Take part in this week’s shared boss encounter.");
  } else point(s, p, j.target);
  if (needsProof) {
    const text = name(a.proof);
    need(text.length >= 4, "Add the evidence for review.");
    j.proofs[p.id] = { text, status: "pending" };
    return "Entry submitted.";
  }
  return settleJob(world, b, r, j, p);
}
function refundChart(world, t, buyer) {
  const claim = t.purchases[buyer];
  need(
    ["held", "disputed"].includes(claim.status),
    "Purchase already settled.",
  );
  world.players[buyer].balance += claim.amount;
  claim.status = "refunded";
  world.receipts ??= [];
  world.receipts.push({
    id: "chart-refund:" + t.id + ":" + buyer,
    player: buyer,
    amount: claim.amount,
    source: "Secret refund",
    status: "confirmed locally",
    date: day(),
  });
}
export function questAction(world, p, s, action, a = {}) {
  const z = state(world, p, s),
    { b, local: l, shared: w, d } = z;
  w.presence ??= {};
  w.presence[p.id] = { id: p.id, x: p.x, y: p.y, at: Date.now() };
  if (action === "field-step") {
    const q = dataFor(s, a.id);
    need(q, "Unknown field activity.");
    const [id, title, , targets] = q,
      r = (l.runs[id] ??= freshRun());
    need(!r.done, "Already completed.");
    const target = id === "hunt" ? a.target : targets[r.i];
    need(targets.includes(target), "Choose a marked vent.");
    point(s, p, target);
    if (id === "hunt") {
      need(!r.seen.includes(target), "Already surveyed.");
      r.seen.push(target);
    }
    if (id === "chest") {
      const hasBanished = Object.values(p.wild?.licks ?? {}).some((m) => m?.gone);
      const hasTrialWin = Object.values(p.trials?.wins ?? {}).some((n) => Number(n) > 0);
      need(l.wins.guardian || hasBanished || hasTrialWin, "Beat the chest guardian first.");
    }
    if (id === "clue")
      need(a.answer === (s.fins?String(s.fins):by(s,"signal").description), "Observe the site again.");
    r.i++;
    d.explore = true;
    if (id === "errand" && !s.south && r.i === 1) return "Sea-glass lens collected. Take it to Skiff.";
    if (id === "errand" && !s.south && r.i === 2) return "The ferry lantern is lit. Skiff can sail.";
    if (r.i < (id === "hunt" ? 3 : targets.length))
      return "Stop recorded. Continue the route.";
    r.done = true;
    if (id === "chest") ring(b, "Harbour Halo");
    return log(b, "Completed: " + title + ".", 10);
  }
  if (action === "investigate-glint") {
    const spot = by(s, "wisp");
    need(
      !l.wispFound && spot && dist(p, spot) <= 8,
      "Look for a nearby glint first.",
    );
    l.wispFound = true;
    return log(b, "A Pocket Wisp! Approach the blue light to challenge it.", 1);
  }
  if (action === "speak") {
    need(a.id !== "wisp" || l.wispFound, "Investigate the glint first.");
    point(s, p, a.id);
    let actor = actorsIn(s).find((x) => x[0] === a.id);
    need(actor, "Nobody here.");
    if(a.id==="signal"&&!l.finds.includes("prism")){l.finds.push("prism");ring(b,"Prism Wake");}
    d.talk = true;
    if (!l.talk.includes(a.id)) l.talk.push(a.id);
    return actor[1] + ": " + actor[3] + (a.id==="signal"?" You found the Prism Wake Aura.":"");
  }
  if (action === "discover") {
    point(s, p, "camp");
    need(!l.finds.includes("rare"), "Already found.");
    l.finds.push("rare");
    b.shards++;
    d.explore = true;
    return log(b, "A rare sea-glass shard. Keep it for the altar.", 4);
  }
  if (action === "encounter") return startFight(p, s, a.id, a.kind, l, w);
  if (action === "draw-runes") {
    const f = l.fight;
    need(f?.kind === "trace", "Start a rune path first.");
    need(near(p, f.anchor ?? by(s, f.foe)), "Return to the encounter site.");
    const path = a.samples;
    need(
      Array.isArray(path) && path.length >= 5 && path.length <= 2048,
      "Trace the entire path.",
    );
    let progress = 0,
      previous = null;
    const centre = (n) => [((n % 3) + 0.5) / 3, (Math.floor(n / 3) + 0.5) / 3];
    for (const sample of path) {
      need(
        Array.isArray(sample) &&
          sample.length === 2 &&
          sample.every((n) => Number.isFinite(n) && n >= 0 && n <= 1),
        "Invalid drawing.",
      );
      const [x, y] = sample;
      if (previous)
        need(
          Math.hypot(x - previous[0], y - previous[1]) < 0.32,
          "Follow the corridor without skipping ahead.",
        );
      previous = sample;
      const [bx, by] = centre(f.seq[Math.min(progress, 4)]),
        [ax, ay] = centre(f.seq[Math.max(0, progress - 1)]);
      const dx = bx - ax,
        dy = by - ay,
        t = Math.max(
          0,
          Math.min(
            1,
            ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1),
          ),
        );
      need(
        Math.hypot(x - ax - t * dx, y - ay - t * dy) <= 0.11,
        "The trace left the marked corridor.",
      );
      if (progress < 5 && Math.hypot(x - bx, y - by) < 0.085) progress++;
    }
    return finishFight(b, l, d, w, progress === 5, world.players);
  }
  if(action==="duel-tap"){
    const f=l.fight;need(f?.duel&&f.armed!==undefined,"Choose a stance first.");
    need(near(p,f.anchor),"Return to the encounter site.");
    const elapsed=Date.now()-f.pulseAt;need(elapsed>=-300,"Wait for the ring to close.");
    const offset=elapsed<0?elapsed:elapsed-1400*Math.round(elapsed/1400);
    f.round=duelRound(f.duel,f.round,{stance:STANCES[f.armed],tapOffsetMs:offset},f.level);
    f.last="Opponent chose "+f.duel.picks[f.step]+".";delete f.armed;delete f.pulseAt;
    f.step++;if(duelOver(f.round)){
      const verdict=duelVerdict(f.duel,f.round);
      l.duelResult={...verdict.reveal,won:verdict.won,rounds:f.round.log};
      return finishFight(b,l,d,w,verdict.won,world.players);
    }
    return f.last;
  }
  if (action === "move-rune") return playFight(p, s, z, a.value, world.players);
  if (action === "craft") {
    point(s, p, "altar");
    need(
      b.shards >= 2 &&
        b.auras.includes("Harbour Halo") &&
        !b.auras.includes("Beacon Crown"),
      "Requires two shards and the Harbour Halo.",
    );
    b.shards -= 2;
    b.auras = b.auras.filter((x) => x !== "Harbour Halo");
    if (b.equipped === "Harbour Halo") delete b.equipped;
    ring(b, "Beacon Crown");
    return log(b, "Forged the Beacon Crown.", 12);
  }
  if (action === "trade") {
    point(s, p, "market");
    need(b.shards >= 2, "Bring two shards.");
    b.shards -= 2;
    b.lenses = (b.lenses ?? 0) + 1;
    return log(b, "Traded shards for a signal lens.");
  }
  if (action === "roll") {
    need(b.tickets > 0, "Find a Pocket Wisp ticket.");
    b.tickets--;
    const item = shuffle(["Pearl Glow", "Fern Glow", "Ember Glow"])[0];
    ring(b, item);
    return log(b, "Wisp ticket revealed " + item + ".");
  }
  if (action === "wear") {
    need(b.auras.includes(a.item), "Aura unavailable.");
    b.equipped = a.item;
    return "Equipped " + a.item + ".";
  }
  if (action === "daily") {
    need(
      d.talk && d.win && d.explore && !d.paid,
      "Finish all three daily goals.",
    );
    d.paid = true;
    return log(b, "Field board complete.", 20);
  }
  if (action === "post-job" && s.south && Number(a.amount) > 0)
    throw Error("Post funded commissions in the permanent northern realm.");
  if(action==="open-job"){
    const token=name(a.code).replace(/^.*#job=/,"");
    const job=w.jobs.find(j=>!j.closed&&((j.visibility==="link"&&j.id===token)||(j.visibility==="private"&&j.invite===token)));
    need(job,"Invitation unavailable.");if(!job.admitted.includes(p.id))job.admitted.push(p.id);
    return "Commission added to your board.";
  }
  if (action === "post-job") return makeJob(world,w,p,s,a);
  if (action === "do-job") return jobAct(world, b, l, w, p, s, a);
  if (action === "check-in") return "Meet-up check-in recorded for one minute.";
  if (action === "invite-curator") {
    need(world.localCurators.includes(p.id), "Local curator access required.");
    need(
      Object.hasOwn(world.players ?? {}, a.explorer),
      "Unknown local explorer.",
    );
    if (!world.localCurators.includes(a.explorer))
      world.localCurators.push(a.explorer);
    return "Added a local curator.";
  }
  if (action === "review-route") {
    need(
      !s.south && world.localCurators.includes(p.id),
      "Northern curator access required.",
    );
    const route = w.routes?.find((q) => q.id === a.id);
    need(
      route && route.status === "pending" && route.author !== p.id,
      "Only another curator can review a pending route.",
    );
    need(
      ["approve", "reject"].includes(a.decision),
      "Choose a review outcome.",
    );
    route.status = a.decision === "approve" ? "published" : "rejected";
    route.reviewedBy = p.id;
    return "Route " + route.status + ".";
  }
  if (action === "post-route") {
    const ids = Array.isArray(a.ids) ? a.ids : [];
    const title = name(a.title);
    need(
      title.length >= 3 &&
        ids.length >= 1 &&
        ids.length <= 6 &&
        ids.every((x) => by(s, x)) &&
        ids.every((x, i) => i === 0 || ids[i - 1] !== x) &&
        ["visit", "trail", "chest"].includes(a.kind),
      "Choose valid sites and a title.",
    );
    need(
      a.kind === "trail" ? ids.length >= 2 : ids.length === 1,
      "Choose the required number of stops.",
    );
    w.routes ??= [];
    need(w.routes.length < 120, "The route board is full.");
    w.routes.push({
      id: randomUUID(),
      kind: a.kind,
      title,
      ids,
      author: p.id,
      status: s.south ? "published" : "pending",
    });
    return s.south
      ? "Published for this expedition."
      : "Submitted for northern curator review.";
  }
  if (action === "walk-route") {
    const route = w.routes?.find((x) => x.id === a.id);
    need(
      route && (route.status ?? "published") === "published",
      "Route unavailable.",
    );
    const key = "route:" + route.id,
      r = (l.runs[key] ??= freshRun());
    need(!r.done, "Route already completed.");
    point(s, p, route.ids[r.i]);
    r.i++;
    if (r.i < route.ids.length) return "Stop confirmed.";
    r.done = true;
    if (route.kind === "chest") ring(b, "Cartographer Pin");
    return log(b, "Completed " + route.title, 6);
  }
  if (action === "cancel-job") {
    const j = w.jobs.find((x) => x.id === a.job);
    need(
      j &&
        j.author === p.id &&
        !j.closed &&
        !Object.values(j.proofs).some(
          (v) =>
            ["pending", "appealed"].includes(v.status) ||
            (v.status === "rejected" && Date.now() <= v.until),
        ),
      "Commission cannot close while a claim is open.",
    );
    p.balance = (p.balance ?? 0) + (j.remaining ?? 0);
    j.remaining = 0;
    j.closed = true;
    return "Commission closed. Unused backing returned.";
  }
  if (action === "add-secret") {
    point(s, p, a.target);
    need(name(a.text).length >= 4 && w.secrets.length < 100, "Add a clue.");
    need(
      !a.via || (by(s, a.via) && a.via !== a.target),
      "Choose distinct stops.",
    );
    const kind = name(a.kind) || "place";
    need(
      ["place", "route", "private", "sponsored", "paid"].includes(kind),
      "Unknown chart kind.",
    );
    const intermediates=Array.isArray(a.stops)?a.stops:[a.via].filter(Boolean);
    const stops=[...intermediates,a.target];
    if(kind==="route"||stops.length>1)need(validStops(s,stops,30),"Choose 2 to 30 route stops.");
    const price = kind === "paid" ? Number(a.price) : 0;
    if (kind === "paid")
      need(
        !s.south && Number.isSafeInteger(price) && price > 0,
        "Set a positive local price in the permanent north.",
      );
    const sponsored = kind === "sponsored",
      prize = sponsored ? Number(a.prize) : 0,
      slots = sponsored ? Number(a.slots) : 0;
    if (sponsored) {
      need(!s.south, "Funded charts live in the permanent north.");
      need(
        Number.isSafeInteger(prize) &&
          prize > 0 &&
          Number.isSafeInteger(slots) &&
          slots > 0 &&
          slots <= 50 &&
          Number.isSafeInteger(prize * slots) &&
          prize * slots <= p.balance,
        "Fund each of the available visits from your local balance.",
      );
      p.balance -= prize * slots;
    }
    const code =
      kind === "private" ? randomBytes(12).toString("hex") : undefined;
    w.secrets.push({
      id: randomUUID(),
      title: name(a.title) || "Sealed chart",
      text: name(a.text),
      target: a.target,
      stops,via: a.via || null,
      author: p.id,
      kind,
      code,
      admitted: [],
      price,
      purchases: {},
      prize,
      slots,
      remaining: prize * slots,
      paid: [],
    });
    return kind === "private"
      ? "Private chart sealed. Share its invitation code."
      : "Secret sealed.";
  }
  if (action === "unlock-secret") {
    const code = name(a.code).toLowerCase();
    const t = w.secrets.find(
      (t) => !t.closed && t.kind === "private" && t.code === code,
    );
    need(t, "No private chart matches that code here.");
    if (!t.admitted.includes(p.id)) t.admitted.push(p.id);
    return "Private chart opened.";
  }
  if (action === "buy-secret") {
    const t = w.secrets.find((x) => x.id === a.id);
    need(
      t?.kind === "paid" && !t.closed && t.author !== p.id,
      "Paid chart unavailable.",
    );
    need(!t.purchases[p.id], "This purchase was already processed.");
    need((p.balance ?? 0) >= t.price, "Insufficient local QGOLD.");
    p.balance -= t.price;
    t.purchases[p.id] = { amount: t.price, status: "held" };
    return "Chart revealed. Payment is held until the destination is verified.";
  }
  if (action === "dispute-secret" || action === "resolve-secret") {
    const t = w.secrets.find((x) => x.id === a.id);
    need(t?.kind === "paid" && !t.closed, "Paid chart unavailable.");
    if (action === "dispute-secret") {
      const claim = t.purchases[p.id];
      need(
        claim?.status === "held" && name(a.reason).length >= 4,
        "Explain the problem with your purchase.",
      );
      claim.status = "disputed";
      claim.reason = name(a.reason);
      return "Refund request opened.";
    }
    const claim = t.purchases[a.buyer];
    need(
      claim?.status === "disputed" &&
        world.localCurators.includes(p.id) &&
        ![t.author, a.buyer].includes(p.id),
      "An independent curator is required.",
    );
    need(["refund", "restore"].includes(a.ruling), "Unknown resolution.");
    if (a.ruling === "refund") refundChart(world, t, a.buyer);
    else claim.status = "held";
    return "Refund request resolved.";
  }
  if (action === "close-secret") {
    const t = w.secrets.find((t) => t.id === a.id && t.author === p.id);
    need(t && !t.closed, "Chart unavailable.");
    if (t.kind === "paid")
      for (const [id, claim] of Object.entries(t.purchases))
        if (["held", "disputed"].includes(claim.status))
          refundChart(world, t, id);
    p.balance = (p.balance ?? 0) + (t.remaining ?? 0);
    t.remaining = 0;
    t.closed = true;
    return "Chart closed. Unused prize funding returned.";
  }
  if (action === "seek-secret") {
    const t = w.secrets.find((x) => x.id === a.id);
    need(
      t &&
        !t.closed &&
        (t.kind !== "private" ||
          t.author === p.id ||
          t.admitted.includes(p.id)),
      "Chart unavailable.",
    );
    const step = l.secrets[a.id] ?? 0,
      route = chartStops(t);
    need(step < route.length, "Already discovered.");
    if (t.kind === "sponsored") {
      need(t.author !== p.id, "Explore another player’s sponsored chart.");
      need(
        t.remaining >= t.prize && !t.paid.includes(p.id),
        "All funded visits have been taken.",
      );
    }
    if (t.kind === "paid")
      need(
        t.purchases[p.id]?.status === "held",
        "Purchase the chart and resolve any refund request first.",
      );
    point(s, p, route[step]);
    l.secrets[a.id] = step + 1;
    if (step + 1 < route.length) return "Next stop revealed.";
    if (t.kind === "paid") {
      const claim = t.purchases[p.id],
        fee = Math.floor(claim.amount / 10),
        net = claim.amount - fee;
      claim.status = "paid";
      world.players[t.author].balance += net;
      world.localMarketFees = (world.localMarketFees ?? 0) + fee;
      world.receipts ??= [];
      world.receipts.push({
        id: "chart-sale:" + t.id + ":" + p.id,
        player: t.author,
        amount: net,
        source: "verified paid Secret",
        status: "confirmed locally",
        date: day(),
      });
    }
    if (t.kind === "sponsored") {
      t.remaining -= t.prize;
      t.paid.push(p.id);
      p.balance = (p.balance ?? 0) + t.prize;
      world.receipts ??= [];
      world.receipts.push({
        id: "secret:" + t.id + ":" + p.id,
        player: p.id,
        amount: t.prize,
        source: "sponsored secret",
        status: "confirmed locally",
        date: new Date().toISOString(),
      });
    }
    return log(b, t.text, 5);
  }
  throw Error("Unknown quest action.");
}
export function playerScene(world, p, s) {
  const { local } = state(world, p, s);
  if (local.wispFound) return s;
  const spot = by(s, "wisp");
  let points = s.points.filter((q) => q.id !== "wisp");
  if (spot && dist(p, spot) <= 8)
    points.push({
      ...spot,
      id: "glint",
      kind: "glint",
      name: "Strange glint",
      description:
        "A blue light darts through the grass. Investigate the glint in the field journal.",
    });
  return { ...s, points };
}
export function questView(world, p, s) {
  const { b, local: l, d, shared: w } = state(world, p, s);
  const f = l.fight;
  let fight = null;
  if (f) {
    fight = {
      kind: f.kind,
      step: f.step,
      start: f.start,
      score: f.score,
      last: f.last,
    };
    if(f.duel)Object.assign(fight,{tendency:f.duel.tendency,commitment:f.duel.commitment,health:f.round.playerHp,foeHealth:f.round.monsterHp,pulseAt:f.pulseAt});
    if (f.kind === "quiz")
      Object.assign(fight, {
        prompt: f.questions[f.step].text,
        choices: f.questions[f.step].options,
      });
    if (
      f.kind === "trace" ||
      (f.kind === "memory" && Date.now() - f.start < 2400)
    )
      fight.pattern = f.seq;
  }
  return {
    scope: scope(s),
    glint: !l.wispFound && !!by(s, "wisp") && dist(p, by(s, "wisp")) <= 8,
    sites: s.points
      .filter((q) => q.id !== "wisp" || l.wispFound)
      .map((q) => ({ id: q.id, name: q.name, near: near(p, q) })),
    near: s.points
      .filter((q) => (q.id !== "wisp" || l.wispFound) && near(p, q))
      .map((q) => q.id),
    xp: b.xp,
    shards: b.shards,
    tickets: b.tickets,
    lenses: b.lenses ?? 0,
    auras: b.auras,
    equipped: b.equipped,
    log: b.log.slice(0, 5),
    daily: d,
    fight,
    duelResult:l.duelResult,
    formats,
    types,
    boss: w.boss.hp,
    actors: actorsIn(s)
      .filter((a) => by(s, a[0]) && (a[0] !== "wisp" || l.wispFound))
      .map(([id, name, role]) => ({ id, name, role, foe: foes.has(id) })),
    maps: maps
      .map((q) => dataFor(s, q[0]))
      .filter(Boolean)
      .map(([id, title, hint, targets]) => {
        const r = l.runs[id] ?? freshRun();
        return {
          id,
          title,
          hint,
          total: id === "hunt" ? 3 : targets.length,
          done: r.done,
          i: r.i,
          targets: r.done
            ? []
            : id === "hunt"
              ? targets.filter((t) => !r.seen.includes(t))
              : [targets[r.i]],
          question:
            id === "clue" && !r.done && near(p, by(s, "signal"))
              ? landmarkQuestion(s)
              : null,
        };
      }),
    curator: !s.south && world.localCurators.includes(p.id),
    explorers:
      !s.south && world.localCurators.includes(p.id)
        ? Object.values(world.players ?? {})
            .filter((e) => !world.localCurators.includes(e.id))
            .map((e) => ({ id: e.id, name: e.name }))
        : [],
    routes: (w.routes ?? [])
      .filter(
        (r) =>
          (r.status ?? "published") === "published" ||
          r.author === p.id ||
          world.localCurators.includes(p.id),
      )
      .map((route) => {
        const r = l.runs["route:" + route.id] ?? freshRun();
        return {
          id: route.id,
          title: route.title,
          kind: route.kind,
          status: route.status ?? "published",
          review:
            route.status === "pending" &&
            world.localCurators.includes(p.id) &&
            route.author !== p.id,
          stops: route.ids,
          target: route.ids[r.i],
          done: r.done,
        };
      }),
    jobs: w.jobs
      .filter(j=>!j.closed&&(taskVisible(j,p.id)||Object.entries(j.proofs).some(([worker,v])=>v.status==="appealed"&&canArbitrate(world,j,worker,v,p.id))))
      .map((j) => ({
        id: j.id,
        amount: j.amount ?? 0,
        mode: j.mode ?? "standard",
        winner: !!j.winner,
        invite:j.author===p.id?(j.visibility==="private"?j.invite:j.visibility==="link"?j.id:undefined):undefined,
        photos:Object.entries(j.proofs).filter(([worker,proof])=>proof.photo&&(
          worker===p.id||j.author===p.id||proof.reviewer===p.id||proof.arbiter===p.id||
          (j.author==="harbour-guild"&&world.localCurators.includes(p.id))||
          (proof.status==="appealed"&&canArbitrate(world,j,worker,proof,p.id))
        )).map(([worker,proof])=>({id:proof.photo,worker:world.players[worker]?.name??worker})),
        canAppeal:
          j.proofs[p.id]?.status === "rejected" &&
          Date.now() <= j.proofs[p.id].until,
        appeals: Object.entries(j.proofs)
          .filter(
            ([worker, proof]) =>
              proof.status === "appealed" &&
              canArbitrate(world, j, worker, proof, p.id),
          )
          .map(([worker, proof]) => ({
            worker,
            text: proof.text,
            reason: proof.reason,
          })),
        available: !j.winner && (!j.amount || j.remaining > 0),
        title: j.title,
        type: j.type,
        target: ["deliver","chain"].includes(j.type)?taskStops(j)[l.taskRuns[j.id]?.i??0]??j.target:j.target,
        totalSteps: ["deliver","chain"].includes(j.type)?taskStops(j).length:j.type==="recurring"?(j.rounds??2):1,
        mine: j.author === p.id,
        step: l.taskRuns[j.id]?.i ?? 0,
        done: !!l.taskRuns[j.id]?.done,
        review:
          j.author === p.id ||
          (j.author === "harbour-guild" && world.localCurators.includes(p.id))
            ? Object.entries(j.proofs)
                .filter(
                  ([worker, v]) => worker !== p.id && v.status === "pending",
                )
                .map(([worker, v]) => ({ worker, text: v.text }))
            : [],
        status: j.proofs[p.id]?.status,
      })),
    secrets: w.secrets
      .filter(
        (t) =>
          (!t.closed || t.author === p.id) &&
          (t.kind !== "private" ||
            t.author === p.id ||
            t.admitted.includes(p.id)),
      )
      .map((t) => {
        const path = chartStops(t),
          step = l.secrets[t.id] ?? 0;
        return {
          id: t.id,
          title: t.title,
          kind: t.kind ?? "place",
          mine: t.author === p.id,
          closed: !!t.closed,
          code: t.author === p.id ? t.code : undefined,
          prize: t.prize ?? 0,
          remaining: t.remaining ?? 0,
          price: t.price ?? 0,
          purchase: t.purchases?.[p.id]?.status,
          disputes: Object.entries(t.purchases ?? {})
            .filter(
              ([buyer, c]) =>
                c.status === "disputed" &&
                world.localCurators.includes(p.id) &&
                ![buyer, t.author].includes(p.id),
            )
            .map(([buyer, c]) => ({ buyer, reason: c.reason })),
          target:
            t.kind === "paid" &&
            t.author !== p.id &&
            !["held", "disputed", "paid"].includes(t.purchases?.[p.id]?.status)
              ? undefined
              : path[step],
          boughtText:
            t.kind === "paid" &&
            ["held", "disputed", "paid"].includes(t.purchases?.[p.id]?.status)
              ? t.text
              : null,
          reveal: step === path.length ? t.text : null,
        };
      }),
  };
}

// Keep field notes and inventory when crews leave; discard temporary geography.
export function forgetExpedition(world, tripId, leg) {
  const prefix = "expedition:" + tripId + ":";
  const discard = (store) => {
    if (!store) return;
    for (const k of Object.keys(store)) {
      if (leg === undefined ? k.startsWith(prefix) : k === prefix + leg)
        delete store[k];
    }
  };
  discard(world.questWorld?.scenes);
  for (const explorer of Object.values(world.players ?? {}))
    discard(explorer.questBook?.scenes);
}

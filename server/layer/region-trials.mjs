import {studyAction} from "./northern-actions.mjs";
import { farmAction, farmProgress } from "./tideglass-quest.mjs";
// Local trial rules. The trait numbers are official, their combat interpretation
// here is game-specific. IDs and modifiers: https://wiki.aavegotchi.com/en/wearables
// #162 is absent there; its [NRG, AGG, SPK, BRN] comes from the published itemTypes:
// https://github.com/aavegotchi/aavegotchi-contracts/blob/301d04f5654536f20e4973b8cb5f5d56b5b69bec/data/itemTypes/itemTypes.ts#L3703
import { randomUUID } from "node:crypto";
import { assert } from "../domain.mjs";
import {
  equipWearable,
  wardrobe,
  wornWearables,
} from "../gotchi-wearables.mjs";
import { frontierBiome } from "./gotchiverse-world.mjs";
import { DEFAULT_LAYER } from "./layers.mjs";
import { regionalSites } from "./regional-sites.mjs";
import traitTable from "./region-wearable-modifiers.json" with { type: "json" };

const choices = [
  {
    id: "brace",
    label: "Brace",
    detail:
      "Stop a wide sweep. Bracing against a lunge trades one vigor for one hit.",
  },
  {
    id: "sidestep",
    label: "Sidestep",
    detail: "Slip sideways as a charged attack rolls straight past.",
  },
  {
    id: "counter",
    label: "Counter",
    detail: "Catch a pointed lunge before it lands.",
  },
];
const moves = {
  sweep: {
    answer: "brace",
    trait: "BRN",
    cue: "A wide arm swings out to one side.",
  },
  charge: {
    answer: "sidestep",
    trait: "SPK",
    cue: "The antenna lights up. Both feet plant.",
  },
  lunge: {
    answer: "counter",
    trait: "AGG",
    cue: "A pointed arm draws back for a quick thrust.",
  },
};
const mothTells = {
  sweep: "Both dusted wings spread for a sweep.",
  charge: "The moth folds its wings and crouches to charge.",
  lunge: "One hooked feeler draws back to lunge.",
};
const patterns = {
  "fud-moth": ["sweep","lunge","charge","sweep"],
  "tide-spar": ["sweep", "charge", "lunge"],
  "arena-spar": ["lunge", "sweep", "lunge", "charge", "charge", "sweep"],
};
const guardianTells=[
  {sweep: "The skipper spreads both reed fans for a sweep.", charge: "Its breastplate flashes. The skipper crouches for a charge.", lunge: "One pointed reed draws back for a thrust."},
  {sweep: "The crab opens both claws wide for a sweep.", charge: "Its shell flashes. All six legs brace for a charge.", lunge: "The crab draws one claw back to jab."},
  {sweep: "Both wing cases swing out for a sweep.", charge: "A flash runs across the shell. The scarab lines up a charge.", lunge: "The scarab draws one pointed limb back to jab."},
  {sweep: "The moth spreads its wings for a sweep.", charge: "Light blooms on its chest. The moth lines up a charge.", lunge: "One wingtip draws back for a sudden thrust."},
];
const guardPatterns=[
  ["sweep","charge","sweep","lunge"],
  ["charge","lunge","lunge","sweep"],
  ["lunge","charge","sweep","charge"],
  ["sweep","lunge","charge","lunge"],
];
function attackOrder(site,seed){
  return site==="wake-guard"?guardPatterns[frontierBiome(seed).id]:patterns[site];
}
const landmarkMessages={"line-relay":"Copper Relay is transmitting.","lake-sluice":"The wheel is turning again."};
const roots = ["fud-one", "fud-two", "fud-three"];
const clue = "Strike the roots in order from the fewest rings to the most.";
const need = (condition, msg) => assert(condition, msg, 409);
function book(p) {
  return (p.regionalTrials ??= {
    fight: null,
    chimes: { started: false, complete: false, step: 0, token: null },
    wins: {},
    attempts: {},
    clones: [],
    fieldItems: [],
    fieldItem: null,
  });
}
// Only discoveries from this particular landscape unlock its guardian.
// The earned accessory and the northern practice record belong to the player.
function localBook(p,h){
  const b=book(p);
  if(b.fight && (b.fight.scope??DEFAULT_LAYER)!==h.id)b.fight=null;
  if(b.wreckScope!==h.id){
    b.wreckScope=h.id;
    b.wreckDiscovered=false;
    b.legGuardianDefeated=false;
  }
  b.legGuardianDefeated??=!!(b.fight?.site==="wake-guard" && b.fight.phase==="won");
  return b;
}
function expeditionProgress(b,h,surveyed){
  const recovered=b.fieldItems.includes("Echo Clasp");
  const demonstrated=!!b.claspDemonstrated;
  let stage="signal";
  if(h.south && surveyed){
    stage=b.legGuardianDefeated?"return":b.wreckDiscovered?"guard":"wreck";
  }else if(!h.south){
    stage=demonstrated?"done":recovered?"practice":"signal";
  }
  return {stage,discovered:!!b.wreckDiscovered,recovered,demonstrated,fieldNotes:b.fieldNotes??{}};
}
function kit(b, item) {
  if (!b.fieldItems.includes(item)) b.fieldItems.push(item);
}
function near(position, site, now) {
  return (
    !!position &&
    now - position.seen_at < 15000 &&
    Math.abs(position.y - site.y) <= 2.5 &&
    Math.hypot(position.x - site.x, position.z - site.z) <= 5
  );
}
function equipment(db, p, b, aura, now) {
  const items = wardrobe(db, p.id, now).items;
  return {
    items: items.map((i) => ({
      ...i,
      source: b.clones.includes(i.id) ? "regional-clone" : i.source,
      modifiers: traitTable[i.id] ?? null,
    })),
    aura: aura ?? null,
    fieldItem: b.fieldItem,
    fieldItems: b.fieldItems,
  };
}
export function regionTrialView(db, p, h, position, aura, now, surveyed=false) {
  const b = localBook(p,h),
    f = b.fight;
  return {
    expedition:expeditionProgress(b,h,surveyed),
    mothAwake: !!b.mothAwake,
    farm:farmProgress(b),
    northStudies:b.northStudies??{},
    landmarks:b.landmarks??{},
    sites: regionalSites(h.seed, h.south).map((s) => ({
      ...s,
      name: s.id==="fud-moth" && !b.mothAwake ? "Silken clearing" : s.name,
      near: near(position, s, now),
    })),
    fight: f
      ? {
          site: f.site,
          phase: f.phase,
          round: f.round,
          token: f.token,
          hp: f.hp,
          maxHp: f.maxHp,
          enemyHp: f.enemyHp,
          enemyMaxHp: f.enemyMaxHp,
          intent: f.intent,
          cue: f.site==="fud-moth" ? mothTells[f.intent] : f.site==="wake-guard" ? guardianTells[frontierBiome(h.seed).id][f.intent] : moves[f.intent].cue,
          choices: f.phase === "active" ? choices : [],
          last: f.last,
          lastMove: f.lastMove,
          outcome: f.outcome,
          claspActivated:!!f.claspActivated,
        }
      : null,
    chimes: {
      ...b.chimes,
      clue: b.chimes.started || b.chimes.complete ? clue : "",
    },
    wins: b.wins,
    equipment: equipment(db, p, b, aura, now),
  };
}
function gearForBout(db, p, b, aura, now) {
  const traits = new Set();
  for (const item of wornWearables(db, p.id, now))
    for (const [id, amount] of Object.entries(traitTable[item.id] ?? {}))
      if (amount !== 0) traits.add(id);
  return { traits: [...traits], aura: !!aura, item: b.fieldItem };
}
function giveClone(db, p, b, item, now) {
  // This is the local canonical wardrobe table. Verification is independently
  // read from existing ownership snapshots and is never awarded by a bout.
  const inserted = db
    .prepare(
      "INSERT OR IGNORE INTO wearable_clones(player_id,item_id,source,equipped,created_at) VALUES(?,?,'find',0,?)",
    )
    .run(p.id, item, now);
  if (inserted.changes && !b.clones.includes(item)) b.clones.push(item);
}
export function regionTrialAction(db, p, h, position, aura, now, cmd, a, surveyed=false) {
  const b = localBook(p,h);
  const atSite = (id) => {
    const site = regionalSites(h.seed, h.south).find((s) => s.id === id);
    need(
      site && near(position, site, now),
      "Approach the trial marker on the ground.",
    );
    return site;
  };
  if(cmd==="regional-ring-pod"){
    const pod=atSite(a.site);
    need(pod.kind==="pod","Choose a silk cocoon.");
    need(!b.mothAwake,"The occupied shell is already open.");
    if(pod.id==="fud-pod-west")return "The split husk rattles. Nothing answers.";
    if(pod.id==="fud-pod-east")return "The flat husk rustles like a dry leaf.";
    b.mothAwake=true;
    return "Three bands spring apart. The Pitch Moth follows the light into the clearing.";
  }
  if(cmd==="regional-fieldwork")return studyAction(b,a,atSite);
  if(cmd.startsWith("regional-tideglass-"))return farmAction(b,cmd,a,atSite);
  if(cmd==="regional-windcut-sample"){
    atSite("windcut-survey");
    b.landmarks??={};
    need(!b.landmarks["windcut-survey"], "You already carry the salt rubbing.");
    b.landmarks["windcut-survey"]=true;
    return "Salt rubbing taken. Follow the groove to the Split Arch.";
  }
  if(cmd==="regional-windcut-match"){
    atSite("windcut-arch");
    need(b.landmarks?.["windcut-survey"], "Take a rubbing at Saltprint Camp first.");
    need(!b.landmarks["windcut-arch"], "The crossing is already recorded.");
    need(["wheel","foot","runner"].includes(a.imprint), "Choose a trace to compare.");
    if(a.imprint!=="wheel")return a.imprint==="foot" ? "A footprint would break between steps. This line keeps going." : "A sled runner would leave a smooth line. Look at the repeated tread blocks.";
    b.landmarks["windcut-arch"]=true;
    return "Match recorded. A Dire Tire left this trail before the tide turned.";
  }
  if(cmd==="regional-landmark"){
    need(Object.hasOwn(landmarkMessages,a.site),"Choose a regional landmark.");
    atSite(a.site);
    b.landmarks??={};
    need(!b.landmarks[a.site],"Already restored.");
    b.landmarks[a.site]=true;
    return landmarkMessages[a.site];
  }
  if(cmd==="regional-discover-wreck"){
    atSite("echo-wreck");
    need(surveyed,"Record the signal before following its echo.");
    need(!b.wreckDiscovered,"The sounding skiff has already been inspected.");
    b.wreckDiscovered=true;
    return "The old bell answers. A guardian stirs beyond the wreck.";
  }
  if (cmd === "regional-equip") {
    need(
      Number.isSafeInteger(a.id) && typeof a.equipped === "boolean",
      "Choose a wearable in your kit.",
    );
    equipWearable(db, p.id, a.id, a.equipped, now);
    return a.equipped ? "Wearable equipped." : "Wearable removed.";
  }
  if (cmd === "regional-kit") {
    need(
      a.item === null || b.fieldItems.includes(a.item),
      "Earn this field item first.",
    );
    b.fieldItem = a.item;
    return a.item ? "Field item equipped." : "Field item removed.";
  }
  if (cmd === "regional-chime-start") {
    atSite("fud-chimes");
    need(
      !b.chimes.started && !b.chimes.complete,
      "The cairn has already been read.",
    );
    b.chimes = { started: true, complete: false, step: 0, token: randomUUID() };
    return clue;
  }
  if (cmd === "regional-chime") {
    const ch = b.chimes;
    need(
      ch.started && !ch.complete && a.token === ch.token,
      "The chime sequence changed. Reopen the field guide.",
    );
    need(roots.includes(a.site), "Choose a nearby root.");
    atSite(a.site);
    ch.token = randomUUID();
    if (roots[ch.step] !== a.site) {
      ch.step = 0;
      return "A hollow note fades. Start again with the fewest rings.";
    }
    ch.step++;
    if (ch.step < roots.length) return "The root answers. Find the next voice.";
    ch.complete = true;
    ch.token = null;
    kit(b, "Root Bell");
    return "The three voices ring together. Root Bell earned.";
  }
  if (cmd === "regional-start") {
    need(a.site==="wake-guard" || Object.hasOwn(patterns, a.site), "Choose a sparring partner.");
    atSite(a.site);
    if(a.site==="fud-moth") { need(b.mothAwake,"Find the occupied cocoon first."); need(!b.landmarks?.["fud-moth"],"The canopy is already in bloom."); }
    if(a.site==="wake-guard")need(surveyed && b.wreckDiscovered,"Inspect the sounding skiff first.");
    need(
      !b.fight || b.fight.phase !== "active",
      "Finish your current bout first.",
    );
    const gear = gearForBout(db, p, b, aura, now),
      attempts = b.attempts[a.site] ?? 0;
    const hp = 4 + Number(gear.aura) + Number(gear.traits.includes("NRG"));
    const enemyHp = a.site === "tide-spar" ? 6 : a.site==="wake-guard"?8:9;
    const order = attackOrder(a.site,h.seed);
    const index = attempts % order.length;
    b.attempts[a.site] = attempts + 1;
    b.fight = {
      site: a.site,
      scope:h.id,
      phase: "active",
      round: 1,
      maxHp: hp,
      hp,
      enemyHp,
      enemyMaxHp: enemyHp,
      index,
      intent: order[index],
      gear,
      absorbed: false,
      token: randomUUID(),
      last: "Read the first tell.",
      lastMove: null,
      outcome: null,
    };
    return "The bout begins.";
  }
  if (cmd === "regional-forfeit") {
    need(
      b.fight?.phase === "active" && b.fight.token === a.token,
      "This round has already changed.",
    );
    b.fight.phase = "lost";
    b.fight.token = null;
    b.fight.last = "You stepped out of the ring.";
    return b.fight.last;
  }
  need(cmd === "regional-move", "Unknown trial action.");
  const f = b.fight;
  need(
    f?.phase === "active" && f.token === a.token,
    "This round has already changed.",
  );
  atSite(f.site);
  need(
    choices.some((m) => m.id === a.choice),
    "Choose a move.",
  );
  const move = moves[f.intent],
    hit = a.choice === move.answer;
  f.outcome = hit ? "hit" : "miss";
  f.lastMove = a.choice;
  const claspNow=hit && a.choice==="sidestep" && f.gear.item==="Echo Clasp" && !f.claspActivated;
  if (hit) {
    const bonus = Number(claspNow)*2 +
      Number(f.gear.traits.includes(move.trait)) +
      Number(a.choice === "brace" && f.gear.item === "Root Bell");
    f.enemyHp = Math.max(0, f.enemyHp - 2 - bonus);
    if(claspNow){
      f.claspActivated=true;
      if(!h.south && f.site==="tide-spar")b.claspDemonstrated=true;
    }
    f.last = bonus
      ? "Your equipment strengthens the opening."
      : "You found the opening.";
  } else {
    const guarded = a.choice === "brace" && f.intent === "lunge";
    const absorb = f.gear.item === "Tide Buckle" && !f.absorbed;
    if (absorb) f.absorbed = true;
    if (guarded) {
      f.outcome = "trade";
      f.enemyHp = Math.max(0, f.enemyHp - 1);
    }
    f.hp = Math.max(0, f.hp - (guarded ? 1 : 2) + Number(absorb));
    f.last = guarded
      ? "You trade a guarded hit."
      : absorb
        ? "The buckle softens the blow."
        : "The tell slips past your guard.";
  }
  if (f.enemyHp === 0) {
    f.phase = "won";
    f.token = null;
    b.wins[f.site] = (b.wins[f.site] ?? 0) + 1;
    if(f.site==="fud-moth"){
      (b.landmarks??={})["fud-moth"]=true;
      f.last="The moth releases the light. Discovery recorded: the canopy in bloom.";
    }else if(f.site==="wake-guard"){
      const fresh=!b.fieldItems.includes("Echo Clasp");
      b.legGuardianDefeated=true;
      const site=regionalSites(h.seed,true).find(s=>s.id===f.site);
      (b.fieldNotes??={})[frontierBiome(h.seed).name]=site.name;
      kit(b,"Echo Clasp");
      f.last=fresh?"The guardian yields. You recover the Echo Clasp.":"You won the rematch.";
    }else if (b.wins[f.site] === 1) {
      giveClone(db, p, b, f.site === "tide-spar" ? 1 : 5, now);
      if (f.site === "tide-spar") kit(b, "Tide Buckle");
      f.last =
        f.site === "tide-spar"
          ? "Sparring won. Camo Hat and Tide Buckle earned."
          : "Aarena won. Snow Camo Pants earned.";
    } else f.last = "You won the rematch.";
  } else if (f.hp === 0) {
    f.phase = "lost";
    f.token = null;
    f.last = "Out of vigor. Study the tells and try again.";
  } else {
    f.round++;
    f.token = randomUUID();
    const order = attackOrder(f.site,h.seed);
    f.index = (f.index + 1) % order.length;
    f.intent = order[f.index];
  }
  if(claspNow && !(f.phase==="won" && f.site==="fud-moth")){
    f.last=f.phase==="won"?"Echo Clasp rings. The extra two damage win the bout.":"Echo Clasp rings. Two extra damage.";
  }
  return f.last;
}

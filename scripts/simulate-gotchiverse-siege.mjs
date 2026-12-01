#!/usr/bin/env node
// Measures Gate Siege, the defence of the Great Battle (docs/GOTCHIVERSE-BATTLE.md), with the
// real rules of server/layer/siege-game.mjs. Four kinds of defender follow a build plan, one
// item after the other as the funds they allow themselves come in, and hurl the spirit bolt at
// the foe nearest the Portal whenever it is charged:
//
//   open      no maze: towers on both sides of the straight way, paid from the purse alone
//   average   two walls across the field with towers on them, paid from purse and bank
//   expert    a full winding maze with towers on its walls, paid from the purse alone
//   thrifty   the average defender's two walls and towers, but it never touches its bank
//
// Once its plan is done, a defender keeps sharpening its weakest tower with what it may spend,
// and raises more Throwers and Burners on its stones (or beside the way, without a maze).
// Usage: node scripts/simulate-gotchiverse-siege.mjs [--rounds=40] [--bonus=week|none] [--bank=day|none]
// Prints how many defences held, the waves held, hearts left and what the bank paid.
import { pathToFileURL } from "node:url";
import { SIEGE, SIEGE_KINDS, canOrder, createRun, leftOf, order, pathOf, refusal, resultOf, step } from "../server/layer/siege-game.mjs";

export const PROFILES = Object.freeze(["open", "average", "expert", "thrifty"]);
/** A day of gathering in Alchemica (one shard each 18 s for an hour, FUD 2 / FOMO 2 / ALPHA 1 / KEK 1 a shard). */
export const DAY_BANK = Object.freeze({ fud: 100, fomo: 100, alpha: 50, kek: 50 });
/** What the works of one explorer's war chest give after a week of banking every day (my estimate, see the doc). */
export const WEEK_BONUS = Object.freeze({ hearts: 2, purse: { fud: 18, fomo: 12, alpha: 3, kek: 0 }, shield: 3 });
const at = (col, row) => row * SIEGE.cols + col;
const wall = (row, from, to) => Array.from({ length: to - from + 1 }, (_, i) => at(from + i, row));

/** The build plan of each kind of defender: orders tried in turn, each once it can be paid. */
export function planOf(profile) {
  const plan = [];
  const towers = (list) => list.forEach(([verb, col, row]) => plan.push([verb, at(col, row)]));
  const stones = (cells) => cells.forEach((cell) => plan.push(["k", cell]));
  const sharpen = (list, times) => { for (let i = 0; i < times; i++) list.forEach(([, col, row]) => plan.push(["u", at(col, row)])); };
  if (profile === "open") {
    const first = [["t", 3, 3], ["t", 5, 5], ["b", 3, 7], ["t", 5, 9], ["p", 3, 5], ["b", 5, 7]];
    const more = [["t", 3, 9], ["t", 5, 3], ["b", 3, 11], ["p", 5, 11], ["c", 3, 6], ["c", 5, 6]];
    towers(first); sharpen(first, 1); towers(more); sharpen(first, 1); sharpen(more, 2);
  } else if (profile === "average") {
    const first = [["t", 4, 4], ["b", 2, 4], ["t", 4, 8], ["p", 6, 8], ["b", 3, 8]];
    towers(first); stones([...wall(4, 1, 8), ...wall(8, 0, 7)]); sharpen(first, 1);
    const more = [["t", 6, 4], ["p", 1, 8], ["c", 5, 4], ["c", 5, 8]];
    towers(more); sharpen(first, 1); sharpen(more, 2);
  } else {
    // The expert lays its maze a wall at a time, and every wall carries towers in its middle.
    const first = [["t", 4, 4], ["b", 4, 8], ["p", 4, 6]];
    towers(first); stones([...wall(4, 1, 8), ...wall(6, 0, 7), ...wall(8, 1, 8)]);
    const second = [["t", 3, 6], ["t", 5, 6]];
    towers(second); sharpen(first, 1);
    const third = [["b", 4, 2], ["t", 4, 10], ["c", 5, 4], ["c", 3, 8]];
    towers(third); stones([...wall(2, 0, 7), ...wall(10, 0, 7)]); sharpen([...first, ...second], 1);
    const more = [["p", 6, 2], ["b", 6, 10], ["t", 2, 4], ["t", 6, 8]];
    towers(more); sharpen([...first, ...second, ...third], 1); sharpen(more, 2);
  }
  return plan;
}

/** One defence of one kind of defender. */
export function simulateSiege({ profile, seed = 1, bonus = WEEK_BONUS, bank = DAY_BANK }) {
  const usesBank = profile === "average";
  const run = createRun(seed, { bonus, bank: usesBank ? bank : null });
  const plan = planOf(profile === "thrifty" ? "average" : profile), orders = [];
  // Every order is recorded as the browser records it, so a test can replay the defence.
  const give = (command) => { orders.push([run.tick, ...command]); return order(run, command); };
  while (!run.over && run.tick < 40_000) {
    if (run.tick % 10 === 0) {
      // Try the plan in order; an order that would close the way is dropped, one that waits for a foe to pass is tried again later.
      for (let i = 0; i < plan.length; ) {
        const why = refusal(run, plan[i]);
        if (!why) { give(plan[i]); plan.splice(i, 1); continue; }
        // Waiting for Alchemica keeps the order of the plan; a cell a foe walks is tried again later; a closed way or a taken cell is dropped.
        if (why === "funds") break;
        if (why === "trodden") { i++; continue; }
        plan.splice(i, 1);
      }
      if (!plan.length) spare(run, profile, give);
    }
    if (run.tick >= run.boltAt && run.foes.length) {
      const foe = run.foes.reduce((best, f) => (!best || leftOf(run, f) < leftOf(run, best) ? f : best), null);
      const cell = Math.round(foe.z / 1000) * SIEGE.cols + Math.round(foe.x / 1000);
      if (canOrder(run, ["z", cell])) give(["z", cell]);
    }
    step(run);
  }
  return { ...resultOf(run), path: pathOf(run).length, orders, setup: { bonus, bank: usesBank ? bank : null } };
}
/** What a defender does with Alchemica left over once its plan is done. */
function spare(run, profile, give) {
  const weakest = [...run.towers.values()].filter((t) => t.level < SIEGE.topLevel).sort((a, b) => a.level - b.level || a.cell - b.cell)[0];
  if (weakest && canOrder(run, ["u", weakest.cell])) { give(["u", weakest.cell]); return; }
  const middle = (cell) => Math.abs((cell % SIEGE.cols) - 4) * 10 + Math.abs(Math.floor(cell / SIEGE.cols) - 6);
  const spots = profile === "open"
    ? Array.from({ length: 11 }, (_, i) => [at(3, i + 1), at(5, i + 1)]).flat()
    : [...run.stones].filter((cell) => !run.towers.has(cell));
  for (const cell of spots.filter((c) => !run.towers.has(c)).sort((a, b) => middle(a) - middle(b) || a - b)) {
    for (const verb of ["t", "b"]) if (canOrder(run, [verb, cell])) { give([verb, cell]); return; }
  }
}

/** Sums `rounds` defences for each kind of defender. */
export function measure({ rounds = 40, bonus = WEEK_BONUS, bank = DAY_BANK } = {}) {
  return PROFILES.map((profile) => {
    const sum = { profile, rounds, held: 0, waves: 0, hearts: 0, fromBank: 0, fell: [], path: 0, minutes: 0 };
    for (let i = 0; i < rounds; i++) {
      const one = simulateSiege({ profile, seed: 1000 + i * 7919, bonus, bank });
      if (one.held) sum.held++; else sum.fell.push(one.waves + 1);
      sum.waves += one.waves; sum.hearts += one.hearts; sum.path += one.path; sum.minutes += (one.ticks * SIEGE.tickMs) / 60_000;
      sum.fromBank += SIEGE_KINDS.reduce((n, k) => n + one.fromBank[k], 0);
    }
    return sum;
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const arg = (name, fallback) => process.argv.find((a) => a.startsWith("--" + name + "="))?.split("=")[1] ?? fallback;
  const rounds = Number(arg("rounds", 40)), bonus = arg("bonus", "week") === "none" ? {} : WEEK_BONUS, bank = arg("bank", "day") === "none" ? null : DAY_BANK;
  console.log("Gate Siege, " + rounds + " defences each, bonus " + arg("bonus", "week") + ", bank " + arg("bank", "day"));
  for (const r of measure({ rounds, bonus, bank })) {
    const fell = r.fell.length ? " | fell at waves " + [...new Set(r.fell)].sort((a, b) => a - b).join(",") : "";
    console.log(r.profile.padEnd(8), "held " + r.held + "/" + r.rounds, "| waves " + (r.waves / r.rounds).toFixed(1), "| hearts " + (r.hearts / r.rounds).toFixed(1),
      "| bank paid " + Math.round(r.fromBank / r.rounds), "| path " + Math.round(r.path / r.rounds), "| minutes " + (r.minutes / r.rounds).toFixed(1) + fell);
  }
}

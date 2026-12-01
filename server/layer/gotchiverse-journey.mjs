// Guided 4-chapter Citaadel Journey and GotchiGO -> Gotchiverse Street Spark bridge.
// Pure state derived from existing player progress and main SQLite outdoor history;
// adds zero new tables and never mints QGOLD.
import { ALCHEMICA } from "./gotchiverse-finds.mjs";
import { bankedOf } from "./gotchiverse-pouch.mjs";
import { altarLanding } from "./great-altar.mjs";
import { COURT_PORTAL } from "./realm-portals.mjs";

const assert = (ok, message, status = 400) => {
  if (!ok) throw Object.assign(new Error(message), { status });
};

const sum = (wallet) => ALCHEMICA.reduce((n, k) => n + (wallet?.[k] ?? 0), 0);

const CHAPTERS = Object.freeze([
  Object.freeze({
    id: "shards",
    title: "Gather Alchemica",
    detail: "Collect at least 5 Alchemica shards around Lantern Court or talk to a Dweller.",
    action: "track",
    target: Object.freeze({ id: "lantern-shards", name: "Lantern Court", x: 18.5, z: -12.5 }),
    reward: Object.freeze({ fud: 20, fomo: 8 }),
  }),
  Object.freeze({
    id: "bank",
    title: "Great Portal & Bank",
    detail: "Step through Lantern Arch to Great Altar and deposit into Portal Bank, or forge a Field Kit upgrade.",
    action: "track",
    target: Object.freeze({ id: "portal-bank", name: "Portal Bank", x: altarLanding.x, z: altarLanding.z }),
    reward: Object.freeze({ fomo: 15, alpha: 6 }),
  }),
  Object.freeze({
    id: "trial",
    title: "Guild Game or Night Hunt",
    detail: "Complete one Guild Game on Guild Row, or banish a prowling Lickquidator on the Night half.",
    action: "games",
    target: null,
    reward: Object.freeze({ alpha: 10, kek: 3 }),
  }),
  Object.freeze({
    id: "horizon",
    title: "Choose Your Horizon",
    detail: "Ride the Court Portal down into the peaceful Day half, or sail south from South Beach.",
    action: "track",
    target: Object.freeze({ id: "court-portal", name: "Court Portal", x: COURT_PORTAL.x, z: COURT_PORTAL.z }),
    reward: Object.freeze({ fud: 25, fomo: 10, alpha: 5, kek: 2 }),
  }),
]);

export const STREET_SPARK_REWARD = Object.freeze({ fud: 25, fomo: 12, alpha: 6, kek: 2 });

function chapterDone(p, id) {
  if (id === "shards") return (p.finds?.count ?? 0) >= 5 || sum(p.alchemica) >= 10;
  if (id === "bank") {
    const hasBank = Boolean(p.journey?.banked) || sum(bankedOf(p)) > 0;
    const hasKit = Object.values(p.kit ?? {}).some((lvl) => Number(lvl) > 0);
    return hasBank || hasKit;
  }
  if (id === "trial") {
    const playedGame = Boolean(p.games?.last);
    const banishedLick = Object.values(p.wild?.licks ?? {}).some((m) => m?.gone);
    return playedGame || banishedLick;
  }
  if (id === "horizon") {
    return Boolean(p.journey?.visitedDay) || Boolean(p.firstPassage);
  }
  return false;
}

export function journeyView(p) {
  const claimed = p.journey?.claimed ?? {};
  const steps = CHAPTERS.map((ch) => ({
    ...ch,
    done: Boolean(claimed[ch.id]) || chapterDone(p, ch.id),
    claimed: Boolean(claimed[ch.id]),
  }));
  const done = steps.filter((s) => s.done).length;
  const claimedCount = steps.filter((s) => s.claimed).length;
  return { steps, done, total: steps.length, claimed: claimedCount, allClaimed: claimedCount === steps.length };
}

export function journeyAction(p, cmd, a = {}) {
  assert(cmd === "journey-claim", "Unknown journey action.", 404);
  const ch = CHAPTERS.find((c) => c.id === a.id);
  assert(ch, "Unknown journey chapter.", 404);
  const j = (p.journey ??= { claimed: {} });
  j.claimed ??= {};
  assert(!j.claimed[ch.id], "Chapter reward already claimed.", 409);
  assert(chapterDone(p, ch.id), "Finish this chapter first.", 409);
  p.alchemica ??= { fud: 0, fomo: 0, alpha: 0, kek: 0 };
  p.banked ??= { ...p.alchemica };
  for (const [k, amount] of Object.entries(ch.reward)) {
    p.alchemica[k] = (p.alchemica[k] ?? 0) + amount;
    p.banked[k] = (p.banked[k] ?? 0) + amount;
  }
  j.claimed[ch.id] = true;
  if (ch.id === "horizon") {
    p.bag ??= {};
    p.bag["Citaadel Pathfinder"] = 1;
  }
  return `Chapter complete: ${ch.title}. Alchemica banked safely.`;
}

function outdoorActionsToday(db, playerId, day) {
  if (!db || !playerId) return 0;
  const startMs = Date.parse(`${day}T00:00:00.000Z`);
  if (!Number.isFinite(startMs)) return 0;
  try {
    const hist = db
      .prepare(
        "SELECT COUNT(*) AS n FROM history WHERE player_id=? AND created_at>=? AND kind IN ('coin','quest','chest','monster','boss','board','errand')",
      )
      .get(playerId, startMs);
    const claims = db
      .prepare("SELECT COUNT(*) AS n FROM quest_claims WHERE player_id=? AND created_at>=?")
      .get(playerId, startMs);
    return Number(hist?.n ?? 0) + Number(claims?.n ?? 0);
  } catch {
    return 0;
  }
}

export function streetSparkView(db, p, day) {
  const outdoorActions = outdoorActionsToday(db, p.id, day);
  const claimed = p.streetSparkDay === day;
  return {
    day,
    outdoorActions,
    ready: outdoorActions > 0 && !claimed,
    claimed,
    reward: STREET_SPARK_REWARD,
  };
}

export function streetSparkAction(db, p, day, cmd) {
  assert(cmd === "bridge-claim-spark", "Unknown bridge action.", 404);
  assert(p.streetSparkDay !== day, "Today’s Street Spark is already claimed.", 409);
  const count = outdoorActionsToday(db, p.id, day);
  assert(count > 0, "Collect a coin or complete an activity in GotchiGO outdoors today to charge Street Spark.", 409);
  p.alchemica ??= { fud: 0, fomo: 0, alpha: 0, kek: 0 };
  p.banked ??= { ...p.alchemica };
  for (const [k, amount] of Object.entries(STREET_SPARK_REWARD)) {
    p.alchemica[k] = (p.alchemica[k] ?? 0) + amount;
    p.banked[k] = (p.banked[k] ?? 0) + amount;
  }
  p.streetSparkDay = day;
  return "Street Spark claimed! Your outdoor walk charged the Portal Bank with Alchemica.";
}

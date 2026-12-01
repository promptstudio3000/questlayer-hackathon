import { atomic } from "./database.mjs";
import { dayKey, hash, id, assert } from "./domain.mjs";
import {
  AUTO_CITIES,
  DEFAULT_CITY,
  LIVE_CITIES,
  buildCityZones,
} from "./spatial/city-pack.mjs";
import { shiftDate, localDateBounds } from "./spatial/calendar.mjs";
import { dayCityPack } from "./operator/world-controls.mjs";
import {
  QUEST_POLICY,
  QUEST_POLICY_START_DAY,
  zoneQuestTemplates,
} from "./quest-templates.mjs";
export const PLAN_VERSION = 1;
function validateCities(cities) {
  assert(
    Array.isArray(cities) &&
      cities.length <= 32 &&
      new Set(cities.map((c) => c.id)).size === cities.length,
    "Use a bounded registry with one pack per city.",
  );
}
export function planDescriptor(city, day) {
  const sourceHash = hash(JSON.stringify(city));
  return {
    id: `city-plan:${city.id}:${day}:v${PLAN_VERSION}:${sourceHash.slice(0, 16)}`,
    cityId: city.id,
    day,
    sourceHash,
  };
}
export function buildCityPlan(city, day) {
  const rejected = [];
  const descriptor = planDescriptor(city, day),
    { startsAt, endsAt } = localDateBounds(day, city.timezone),
    base = buildCityZones(city, day, {
      onRejected: (reason) => rejected.push(reason),
    }),
    timedTier2 = base.find((z) => z.tier === 2)?.slot,
    // The demo layout keeps every zone, rarer ones too, open all day.
    alwaysOpen = city.demoZones?.alwaysOpen === true;
  const zones = base.map((z) => {
    // Wider player-friendly windows apply from 2026-11-04 onward so historical
    // published blueprints (2026-11-02 / 03) preserve their deterministic hashes.
    const widerWindows = day >= "2026-11-04";
    const hours = alwaysOpen
      ? 0
      : z.tier === 3
        ? (widerWindows ? 3 : 1)
        : z.tier === 2 && z.slot === timedTier2
          ? (widerWindows ? 6 : 3)
          : 0;
    const opensAt = hours
      ? endsAt - (24 - (z.tier === 3 ? (widerWindows ? 16 : 18) : (widerWindows ? 11 : 12))) * 3600000
      : startsAt;
    const zone = {
      ...z,
      opensAt,
      closesAt: hours ? Math.min(endsAt, opensAt + hours * 3600000) : endsAt,
    };
    // Stored plans are read before this builder and never updated in place.
    // Native v1 publication deliberately ignores this demo content extension.
    if (day >= QUEST_POLICY_START_DAY)
      zone.questActivities = zoneQuestTemplates(zone, { cityId: city.id, day });
    return zone;
  });
  // Six slots are requested. A reviewed candidate shortfall publishes fewer
  // zones with an explicit reason instead of inventing a site or failing the day.
  assert(zones.length <= 6, "City preparation cannot exceed six zones.");
  return {
    ...descriptor,
    version: PLAN_VERSION,
    coverage: {
      requestedZones: 6,
      acceptedZones: zones.length,
      shortfall: 6 - zones.length,
      reason: zones.length === 6 ? null : "not-enough-safe-candidates",
    },
    diagnostics: {
      candidateCount: city.candidates.length,
      rejected,
      routing: city.pedestrianGraph ? "mapped-connectivity" : "not-verified",
      fieldReview: city.fieldReview || "pending",
      ...(city.dayAdjustment
        ? { operatorAdjustment: city.dayAdjustment }
        : {}),
      ...(city.demoZones ? { demoZones: city.demoZones.layout } : {}),
    },
    timezone: city.timezone,
    startsAt,
    endsAt,
    zones,
    ...(city.demoZones ? { demoZones: city.demoZones.layout } : {}),
    ...(day >= QUEST_POLICY_START_DAY ? { questPolicy: QUEST_POLICY } : {}),
  };
}
function readPlan(db, descriptor) {
  const row = db
    .prepare("SELECT body,body_hash FROM world_blueprints WHERE id=?")
    .get(descriptor.id);
  if (!row) return null;
  assert(
    hash(row.body) === row.body_hash,
    "Stored city preparation failed integrity verification.",
    503,
  );
  const plan = JSON.parse(row.body);
  assert(
    plan.id === descriptor.id &&
      plan.cityId === descriptor.cityId &&
      plan.sourceHash === descriptor.sourceHash &&
      plan.day === descriptor.day &&
      plan.version === PLAN_VERSION,
    "Stored city preparation is incompatible.",
    503,
  );
  return plan;
}
function storePlan(db, descriptor, plan, now) {
  assert(
    plan.id === descriptor.id &&
      plan.cityId === descriptor.cityId &&
      plan.version === PLAN_VERSION &&
      plan.sourceHash === descriptor.sourceHash &&
      plan.day === descriptor.day,
    "Prepared city source changed.",
    503,
  );
  const body = JSON.stringify(plan);
  db.prepare(
    "INSERT OR IGNORE INTO world_blueprints VALUES(?,?,?,?,?,?,?)",
  ).run(
    descriptor.id,
    descriptor.cityId,
    descriptor.day,
    descriptor.sourceHash,
    body,
    hash(body),
    now,
  );
  return readPlan(db, descriptor);
}
// Preparing geography never reserves coins, mints rewards or modifies treasury.
export function getOrPrepareCityPlan(db, city, day, now = Date.now()) {
  city = dayCityPack(db, city, day);
  const descriptor = planDescriptor(city, day),
    existing = readPlan(db, descriptor);
  if (existing) return existing;
  const plan = buildCityPlan(city, day);
  return atomic(db, () => storePlan(db, descriptor, plan, now));
}
export function enqueueCityPlans(db, now = Date.now(), cities = LIVE_CITIES) {
  validateCities(cities);
  return atomic(db, () => {
    for (const city of cities) {
      const today = dayKey(now, city.timezone);
      for (const day of [today, shiftDate(today)]) {
        const d = planDescriptor(dayCityPack(db, city, day), day);
        db.prepare(
          `INSERT OR IGNORE INTO world_jobs(id,city_id,day,source_hash,state,attempts,run_after,updated_at) VALUES(?,?,?,?,'queued',0,?,?)`,
        ).run(d.id, city.id, day, d.sourceHash, now, now);
      }
    }
  });
}
export async function runWorldJobs(
  db,
  {
    clock = Date.now,
    cities = LIVE_CITIES,
    build = buildCityPlan,
    leaseMs = 30000,
    maxJobs = 2,
  } = {},
) {
  validateCities(cities);
  if (!cities.length) return 0;
  assert(
    Number.isSafeInteger(maxJobs) &&
      maxJobs >= 0 &&
      maxJobs <= 64 &&
      Number.isFinite(leaseMs) &&
      leaseMs > 0,
    "Invalid world preparation bounds.",
  );
  let completed = 0;
  for (let n = 0; n < maxJobs; n++) {
    const now = clock(),
      lease = id("world-lease"),
      activeIds = cities.flatMap((base) => {
        const today = dayKey(now, base.timezone);
        return [today, shiftDate(today)].map(
          (day) => planDescriptor(dayCityPack(db, base, day), day).id,
        );
      });
    const job = atomic(db, () => {
      const row = db
        .prepare(
          `SELECT * FROM world_jobs WHERE id IN (${activeIds.map(() => "?").join(",")}) AND ((state IN ('queued','failed') AND run_after<=?) OR (state='running' AND lease_until<=?)) ORDER BY day,id LIMIT 1`,
        )
        .get(...activeIds, now, now);
      if (!row) return null;
      db.prepare(
        `UPDATE world_jobs SET state='running',attempts=attempts+1,lease_owner=?,lease_until=?,updated_at=? WHERE id=?`,
      ).run(lease, now + leaseMs, now, row.id);
      return row;
    });
    if (!job) break;
    try {
      const base = cities.find((c) => c.id === job.city_id),
        city = base && dayCityPack(db, base, job.day);
      assert(city, "City pack is unavailable.");
      const descriptor = planDescriptor(city, job.day);
      assert(
        descriptor.id === job.id,
        "City pack changed; this job is obsolete.",
      );
      const plan = await build(city, job.day),
        finished = clock();
      atomic(db, () => {
        const owned = db
          .prepare(
            `SELECT 1 FROM world_jobs WHERE id=? AND state='running' AND lease_owner=? AND lease_until>?`,
          )
          .get(job.id, lease, finished);
        assert(owned, "City preparation lease expired.");
        assert(
          planDescriptor(dayCityPack(db, base, job.day), job.day).id ===
            descriptor.id,
          "Place safety changed during preparation; retry its new version.",
        );
        storePlan(db, descriptor, plan, finished);
        db.prepare(
          `UPDATE world_jobs SET state='ready',lease_owner=NULL,lease_until=NULL,last_error=NULL,updated_at=? WHERE id=? AND lease_owner=?`,
        ).run(finished, job.id, lease);
      });
      completed++;
    } catch (error) {
      const finished = clock();
      db.prepare(
        `UPDATE world_jobs SET state='failed',run_after=?,lease_owner=NULL,lease_until=NULL,last_error=?,updated_at=? WHERE id=? AND lease_owner=?`,
      ).run(
        finished + Math.min(1800000, 5000 * 2 ** Math.min(job.attempts, 9)),
        String(error.message || "Preparation failed.").slice(0, 300),
        finished,
        job.id,
        lease,
      );
    }
  }
  return completed;
}
export function worldPreparationStatus(
  db,
  now = Date.now(),
  city = DEFAULT_CITY,
) {
  const today = dayKey(now, city.timezone);
  return {
    cityId: city.id,
    timezone: city.timezone,
    version: PLAN_VERSION,
    financialMode: "demo",
    days: [today, shiftDate(today)].map((day) => {
      const d = planDescriptor(dayCityPack(db, city, day), day),
        job = db
          .prepare(
            "SELECT state,attempts,updated_at FROM world_jobs WHERE id=?",
          )
          .get(d.id),
        stored = db
          .prepare("SELECT 1 FROM world_blueprints WHERE id=?")
          .get(d.id);
      let plan = null;
      if (stored) {
        try {
          plan = readPlan(db, d);
        } catch {
          // Presence alone cannot advertise corrupt preparation as ready.
        }
      }
      return {
        day,
        state: plan ? "ready" : stored ? "failed" : job?.state || "pending",
        attempts: job?.attempts || 0,
        updatedAt: job?.updated_at || null,
        coverage: plan?.coverage || null,
        reason: stored && !plan ? "stored-plan-unavailable" : null,
      };
    }),
  };
}
/**
 * Deletes blueprints and jobs older than 14 local days of their own city,
 * except blueprints a running job leases, a world manifest references or a
 * native day was built from. A local-day cutoff belongs to its own pack:
 * another city's timezone must not retire this city's preparations early.
 * Candidates are found from plain columns first; the JSON references are read
 * once, and only when something is old enough to retire.
 */
export function retireOldPreparations(db, now, cityList) {
  const cutoffs = new Map(
    cityList.map((city) => [city.id, shiftDate(dayKey(now, city.timezone), -14)]),
  );
  if (!cutoffs.size) return { blueprints: 0, jobs: 0 };
  const oldJobs = db
    .prepare("SELECT id,city_id,day FROM world_jobs WHERE state!='running' OR lease_until<=?")
    .all(now)
    .filter((j) => cutoffs.has(j.city_id) && j.day < cutoffs.get(j.city_id));
  const candidates = db
    .prepare(
      "SELECT id,city_id,day,source_hash FROM world_blueprints WHERE id NOT IN(SELECT id FROM world_jobs WHERE state='running' AND lease_until>?)",
    )
    .all(now)
    .filter((b) => cutoffs.has(b.city_id) && b.day < cutoffs.get(b.city_id));
  if (!candidates.length && !oldJobs.length) return { blueprints: 0, jobs: 0 };
  let retired = [];
  if (candidates.length) {
    const referenced = new Set(
      db
        .prepare(
          "SELECT json_extract(manifest,'$.blueprintId') AS id FROM worlds WHERE json_valid(manifest) AND json_extract(manifest,'$.blueprintId') IS NOT NULL",
        )
        .all()
        .map((r) => r.id),
    );
    const nativeDays = new Set();
    if (
      db
        .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='native_days'")
        .get()
    )
      for (const r of db
        .prepare(
          "SELECT json_extract(body,'$.cityId') AS c,json_extract(body,'$.day') AS d,json_extract(body,'$.sourceHash') AS h FROM native_days WHERE json_valid(body)",
        )
        .all())
        nativeDays.add(JSON.stringify([r.c, r.d, r.h]));
    retired = candidates.filter(
      (b) =>
        !referenced.has(b.id) &&
        !nativeDays.has(JSON.stringify([b.city_id, b.day, b.source_hash])),
    );
  }
  atomic(db, () => {
    const dropBlueprint = db.prepare("DELETE FROM world_blueprints WHERE id=?");
    for (const b of retired) dropBlueprint.run(b.id);
    const dropJob = db.prepare(
      "DELETE FROM world_jobs WHERE id=? AND (state!='running' OR lease_until<=?)",
    );
    for (const j of oldJobs) dropJob.run(j.id, now);
  });
  return { blueprints: retired.length, jobs: oldJobs.length };
}
export function startWorldPlanner(
  db,
  {
    intervalMs = 60000,
    clock = Date.now,
    cities = LIVE_CITIES,
    // Auto cities are prepared lazily on the first visit (C.3 point 3); the
    // planner only retires their old blueprints.
    autoCities = () => AUTO_CITIES.entries,
    maxJobs = 2,
    afterPreparation = async () => {},
    retireEveryMs = 60 * 60000,
  } = {},
) {
  let running = null,
    stopped = false,
    retiredAt = -Infinity;
  async function tick() {
    if (stopped || running) return running;
    running = (async () => {
      enqueueCityPlans(db, clock(), cities);
      await runWorldJobs(db, { clock, cities, maxJobs });
      await afterPreparation();
      // Retiring two-week-old preparations reads every world manifest and
      // native day body, so it runs at most once per retireEveryMs.
      if (clock() - retiredAt >= retireEveryMs) {
        retiredAt = clock();
        retireOldPreparations(db, clock(), [...cities, ...autoCities()]);
      }
    })().finally(() => {
      running = null;
    });
    return running;
  }
  const timer = setInterval(
    () =>
      void tick().catch((e) =>
        console.error("World preparation failed:", e.name),
      ),
    intervalMs,
  );
  timer.unref();
  void tick().catch((e) => console.error("World preparation failed:", e.name));
  return {
    tick,
    stop: async () => {
      stopped = true;
      clearInterval(timer);
      await running?.catch(() => {});
    },
  };
}

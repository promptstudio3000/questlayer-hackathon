// Sky of the two halves of the Gotchiverse. The north lies in permanent Night
// under the Ring; the south lies in permanent Day. A place never changes from one
// to the other, so a quest can count on its light. Only a slow shared breath moves
// the aurora in the north and the height of the sun in the south.

/** One breath of the sky lasts twenty minutes; it is a pure function of the wall clock. */
export const DAY_SECONDS = 20 * 60;
/** 0 … 1 through one breath, the same for every explorer. */
export const dayPhase = (nowMs = Date.now()) => ((nowMs / 1000) % DAY_SECONDS) / DAY_SECONDS;
/** "night" north of the equator, "day" south of it. */
export const halfOf = (south) => (south ? "day" : "night");
/** Day half only: the sun wanders between morning, noon and the golden hour and never sets (0.3 … 0.9). */
export const sunElevation = (phase) => 0.6 + 0.3 * Math.sin(2 * Math.PI * (phase - 0.25));

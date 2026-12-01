export type ExpeditionProgress = {
  stage: "signal" | "wreck" | "guard" | "return" | "practice" | "done";
  discovered: boolean;
  recovered: boolean;
  demonstrated: boolean;
  fieldNotes?: Record<string, string>;
};
// Copper can still sign the delivery ledger after the explorer comes home.
export type Passage = {
  firstPassage?: boolean;
  world: { south: boolean };
  funding: { surveyed: boolean };
  trials?: { expedition?: ExpeditionProgress };
  quests: {
    maps: { id: string; i: number; done: boolean; targets: string[] }[];
  };
};
export function passageObjective(s: Passage) {
  const stage = s.trials?.expedition?.stage;
  if (s.world.south && stage === "wreck")
    return {
      id: "echo-wreck",
      title: "Find the answering bell",
      action: "Examine the wreck",
    };
  if (s.world.south && stage === "guard")
    return {
      id: "wake-guard",
      title: "Face the bell guardian",
      action: "Meet the guardian",
    };
  if (s.world.south && stage === "return")
    return {
      id: "camp",
      title: s.trials?.expedition?.demonstrated
        ? "Return to camp"
        : "Bring the Echo Clasp home",
      action: "Sail home",
    };
  if (!s.world.south && stage === "practice")
    return {
      id: "tide-spar",
      title: "Test the clasp at Tide Gate",
      action: "Meet the Tide Cadet",
    };
  if (s.world.south)
    return s.funding.surveyed
      ? { id: "camp", title: "Return to camp", action: "Open voyage" }
      : { id: "signal", title: "Survey the signal", action: "Record survey" };
  const errand = s.quests.maps.find((r) => r.id === "errand");
  if (errand?.done && s.firstPassage)
    return {
      id: "dock",
      title: "Plan another expedition",
      action: "Sail with Skiff",
    };
  if (!errand || errand.done || (errand.i >= 2 && !s.firstPassage))
    return {
      id: "dock",
      title: "Cross the equator",
      action: "Sail with Skiff",
    };
  if (errand.i === 0)
    return {
      id: "market",
      title: "Pick up the ferry lens",
      action: "Take the lens",
    };
  if (errand.i === 1)
    return {
      id: "dock",
      title: "Light the ferry lantern",
      action: "Fit the lens",
    };
  return { id: "market", title: "Report to Copper", action: "Finish delivery" };
}
export function lensStage(s: Passage) {
  const r = s.quests.maps.find((q) => q.id === "errand");
  return r?.done ? 2 : Math.min(2, r?.i ?? 0);
}

const southernLeads: Record<string, string> = {
  "Glasswater Fen":
    "A light answered beyond the reeds. Skiff needs its bearing for the return crossing.",
  "Ember Shelf":
    "A lamp is flickering through the heat haze. Find the observatory and mark it for Skiff.",
  "Signal Dunes":
    "Beyond the sand, the relay still glints. Mark its mast before the wind covers the trail.",
  "Fathom Wood":
    "Skiff saw a light between the trunks. Find the listening spindle and record its bearing.",
};
export function southernLead(place: string) {
  return southernLeads[place] ?? "Find the signal lamp and mark the way home.";
}
export function approachLabel(id: string) {
  if (id === "echo-wreck") return "Examine the wreck";
  if (id === "wake-guard") return "Meet the guardian";
  if (id === "tide-spar") return "Meet the Tide Cadet";
  return id === "market"
    ? "Speak to Copper"
    : id === "dock"
      ? "Speak to Skiff"
      : id === "signal"
        ? "Inspect the beacon"
        : "Open field guide";
}

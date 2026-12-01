export type Relic = "golden-altar" | "lick-speedy";
export type Slot = "start" | "end";
export type Anchor = { x: number; y: number; z: number; turn: number };
export type Design = {
  title: string;
  clue: string;
  model: Relic;
  start: Anchor | null;
  end: Anchor | null;
};
export type Draft = Design & { status: "draft" | "pending"; version: number };
export type Quest = Design & { start: Anchor; end: Anchor; revision: number };
export type WorkshopQuest = Quest & {
  id: string;
  authorName: string;
  done: boolean;
  started: boolean;
  nearStart: boolean;
  nearEnd: boolean;
  preview?: boolean;
};
export type Workshop = {
  scenes: WorkshopQuest[];
  mine: {
    id: string;
    authorName: string;
    live: Quest | null;
    draft: Draft | null;
  }[];
  reviews: { id: string; authorName: string; draft: Draft }[];
};
export type Placement = {
  id: string;
  slot: Slot;
  version: number;
  model: Relic;
  turn: number;
};
export function modelKey(id: string, slot: Slot) {
  return id + ":" + slot;
}

// Northern workshop scenes have private working copies and reviewed public versions.
import { randomUUID } from "node:crypto";
import { assert } from "../domain.mjs";
import { EQUATOR_Z } from "./gotchiverse-world.mjs";
import { DEFAULT_LAYER } from "./layers.mjs";
import { naturalExpeditionBlock } from "./expedition-world.mjs";
import { isSolid, HEIGHT } from "./world.mjs";

const allowed = new Set(["golden-altar", "lick-speedy"]);
const near = (pose, anchor) =>
  !!pose &&
  !!anchor &&
  Math.hypot(pose.x - anchor.x, pose.z - anchor.z) <= 4 &&
  Math.abs(pose.y - anchor.y) <= 2;
const clean = (s, limit) =>
  typeof s === "string" && s.trim().length >= 3 && s.trim().length <= limit;
const need = (ok, text) => assert(ok, text, 409);
function available(db, h, rows, id, owner, x, y, z) {
  const block = db.prepare(
    "SELECT block FROM ml_blocks WHERE layer=? AND x=? AND y=? AND z=?",
  );
  const read = (yy) =>
    block.get(h.id, x, yy, z)?.block ??
    naturalExpeditionBlock(h.seed, x, yy, z, true);
  need(
    isSolid(read(y - 1)) && !isSolid(read(y)) && !isSolid(read(y + 1)),
    "Stand on firm northern ground.",
  );
  const home = db
    .prepare(
      "SELECT player FROM gv.homes WHERE x0<=? AND x0+16>? AND z0<=? AND z0+16>?",
    )
    .get(x, x, z, z);
  need(
    !home || home.player === owner,
    "Choose public ground or your own homestead.",
  );
  const occupied = rows.some(
    (r) =>
      r.id !== id &&
      r.live &&
      [r.live.start, r.live.end].some(
        (a) =>
          Math.abs(a.y - y) < 3 &&
          Math.hypot(a.x - (x + 0.5), a.z - (z + 0.5)) < 2,
      ),
  );
  need(!occupied, "Give the other quest models some space.");
}

export function workshopView(w, p, h, pose) {
  if (h.south) return { scenes: [], mine: [], reviews: [] };
  const scenes = [],
    mine = [],
    reviews = [];
  const curator = w.localCurators?.includes(p.id);
  for (const row of w.authoredScenes ?? []) {
    const { id, author, authorName, live, draft } = row;
    if (author === p.id) mine.push({ id, authorName, live, draft });
    if (curator && author !== p.id && draft?.status === "pending")
      reviews.push({ id, authorName, draft });
    if (
      draft?.start &&
      draft.end &&
      draft.title &&
      (author === p.id || (curator && draft.status === "pending"))
    ) {
      const mark = p.workshopPreviews?.[id],
        same = mark?.revision === draft.version;
      scenes.push({
        id: id + "-draft",
        authorName,
        ...draft,
        preview: true,
        revision: draft.version,
        done: !!(same && mark.finished),
        started: !!(same && mark.started),
        nearStart: near(pose, draft.start),
        nearEnd: near(pose, draft.end),
      });
    }
    if (!live) continue;
    const mark = p.workshopMarks?.[id];
    const done = !!mark?.finished,
      started = mark?.revision === live.revision && mark.started;
    const dist = pose
      ? Math.min(
          ...[live.start, live.end].map((a) =>
            Math.hypot(pose.x - a.x, pose.z - a.z),
          ),
        )
      : Infinity;
    if (dist > 160 && author !== p.id && !started && !done) continue;
    scenes.push({
      id,
      authorName,
      ...live,
      done,
      started: !!started,
      nearStart: near(pose, live.start),
      nearEnd: near(pose, live.end),
    });
  }
  return { scenes, mine, reviews };
}

export function workshopAction(db, w, p, h, pose, cmd, a) {
  need(
    !h.south && h.id === DEFAULT_LAYER,
    "Open the workshop in the northern world.",
  );
  const rows = (w.authoredScenes ??= []);
  if (cmd === "scene-new") {
    need(
      rows.filter((r) => r.author === p.id).length < 8,
      "Your workshop has eight quests already.",
    );
    rows.push({
      id: "gcscene-" + randomUUID(),
      author: p.id,
      authorName: p.name,
      live: null,
      draft: {
        version: 1,
        status: "draft",
        title: "",
        clue: "",
        model: "golden-altar",
        start: null,
        end: null,
      },
    });
    return "New private quest draft.";
  }
  const preview = cmd === "scene-preview-visit";
  const row = rows.find((r) => (preview ? r.id + "-draft" : r.id) === a.id);
  need(row, "This quest no longer exists.");
  if (cmd === "scene-visit" || preview) {
    const live = preview ? row.draft : row.live;
    const revision = preview ? live?.version : live?.revision;
    if (preview)
      need(
        row.author === p.id ||
          (w.localCurators?.includes(p.id) && live?.status === "pending"),
        "This is a private rehearsal.",
      );
    need(
      live?.start && live.end && revision === a.revision,
      "The quest changed. Reopen its field note.",
    );
    const marks = preview
      ? (p.workshopPreviews ??= {})
      : (p.workshopMarks ??= {});
    let mark = marks[row.id];
    if (mark?.finished && (!preview || mark.revision === revision))
      return "This quest is already in your journal.";
    if (a.slot === "start") {
      need(near(pose, live.start), "Stand beside the trail sign.");
      marks[row.id] = { revision, started: true };
      return "Clue entered in your journal.";
    }
    need(
      a.slot === "end" && mark?.revision === revision && mark.started,
      "Read the trail sign first.",
    );
    need(near(pose, live.end), "Stand beside the marked relic.");
    mark.finished = true;
    return preview
      ? "Rehearsal complete."
      : "Relic discovered. Quest recorded in your journal.";
  }
  if (cmd === "scene-edit") {
    need(
      row.author === p.id &&
        !row.draft &&
        row.live &&
        row.live.revision === a.revision,
      "Only the author may open the current revision.",
    );
    row.draft = {
      ...row.live,
      version: row.live.revision + 1,
      status: "draft",
    };
    return "Private revision opened.";
  }
  const d = row.draft;
  need(d && d.version === a.version, "The draft changed. Reopen the workshop.");
  if (cmd === "scene-review") {
    need(
      w.localCurators?.includes(p.id) &&
        row.author !== p.id &&
        d.status === "pending",
      "Another northern curator must review this quest.",
    );
    if (a.decision === "approve") {
      for (const anchor of [d.start, d.end])
        available(
          db,
          h,
          rows,
          row.id,
          row.author,
          Math.floor(anchor.x),
          anchor.y,
          Math.floor(anchor.z),
        );

      row.live = {
        title: d.title,
        clue: d.clue,
        model: d.model,
        start: d.start,
        end: d.end,
        revision: d.version,
      };
      row.draft = null;
      return "Quest installed in the northern world.";
    }
    need(a.decision === "reject", "Choose a review decision.");
    d.status = "draft";
    d.version++;
    return "Quest returned to its author.";
  }
  need(
    row.author === p.id && d.status === "draft",
    "Only the author may edit this private draft.",
  );
  if (cmd === "scene-discard") {
    if (row.live) row.draft = null;
    else rows.splice(rows.indexOf(row), 1);
    return "Draft discarded.";
  }
  if (cmd === "scene-text") {
    need(
      clean(a.title, 60) && clean(a.clue, 180) && allowed.has(a.model),
      "Add a title, a clue and a relic model.",
    );
    d.title = a.title.trim();
    d.clue = a.clue.trim();
    d.model = a.model;
  } else if (cmd === "scene-place") {
    need(
      ["start", "end"].includes(a.slot) &&
        Number.isInteger(a.turn) &&
        a.turn >= 0 &&
        a.turn < 4,
      "Choose a model and a facing.",
    );
    const x = Math.floor(pose.x),
      z = Math.floor(pose.z),
      y = Math.round(pose.y);
    // The client previews a tile, but only the latest accepted server pose can place it.
    need(
      a.x === x && a.z === z && a.y === y,
      "Your position changed. Wait a moment and place again.",
    );
    need(
      y >= 1 && y < HEIGHT - 2 && Math.abs(pose.y - y) < 0.25 && z < EQUATOR_Z,
      "Stand on firm northern ground.",
    );
    available(db, h, rows, row.id, p.id, x, y, z);
    const at = { x: x + 0.5, y, z: z + 0.5, turn: a.turn };
    const other = d[a.slot === "start" ? "end" : "start"];
    need(
      !other || Math.hypot(other.x - at.x, other.z - at.z) >= 7,
      "Leave seven blocks between the two models.",
    );
    d[a.slot] = at;
  } else if (cmd === "scene-submit") {
    need(
      clean(d.title, 60) && clean(d.clue, 180) && d.start && d.end,
      "Save a title, a clue and both 3D positions first.",
    );
    d.status = "pending";
  } else need(false, "Unknown workshop action.");
  d.version++;
  return cmd === "scene-submit"
    ? "3D quest submitted for northern review."
    : cmd === "scene-place"
      ? "Model position saved in the draft."
      : "Quest details saved.";
}

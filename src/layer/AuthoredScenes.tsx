import { useRef, useState } from "react";
import {
  ArrowClockwise,
  ArrowUUpLeft,
  Check,
  Compass,
  Cube,
  FlagPennant,
  FloppyDisk,
  MapPin,
  NotePencil,
  PaperPlaneTilt,
  Plus,
  Signpost,
  Trash,
  X,
} from "@phosphor-icons/react";
import { api, ApiError } from "../api";
import { fieldText as ft } from "./field-text";
import type { FieldSite } from "./GotchiverseField";
import {
  modelKey,
  type Draft,
  type Placement,
  type Relic,
  type Slot,
  type Workshop,
  type WorkshopQuest,
} from "./workshop-types";
import "./authored-scenes.css";

type Act = (cmd: string, payload?: Record<string, unknown>) => void;
function DraftForm({ id, d, run }: { id: string; d: Draft; run: Act }) {
  const [title, setTitle] = useState(d.title),
    [clue, setClue] = useState(d.clue),
    [model, setModel] = useState(d.model);
  const changed = title !== d.title || clue !== d.clue || model !== d.model;
  const base = { id, version: d.version };
  function place(slot: Slot) {
    window.dispatchEvent(
      new CustomEvent("gotchiverse:place-scene", {
        detail: { ...base, slot, model: d.model, turn: d[slot]?.turn ?? 0 },
      }),
    );
  }
  return (
    <article className="gf-card gv-workshop-form">
      <h3>
        <NotePencil />
        {ft("Private quest draft")}
      </h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run("scene-text", { ...base, title, clue, model });
        }}
      >
        <label>
          {ft("Quest title")}
          <input
            required
            minLength={3}
            maxLength={60}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          {ft("Clue on the trail sign")}
          <textarea
            required
            minLength={3}
            maxLength={180}
            value={clue}
            onChange={(e) => setClue(e.target.value)}
          />
        </label>
        <label>
          {ft("Relic model")}
          <select value={model} onChange={(e) => setModel(e.target.value as Relic)}>
            <option value="golden-altar">{ft("Golden Altar")}</option>
            <option value="lick-speedy">{ft("Dire Tire")}</option>
          </select>
        </label>
        <button className="secondary-button" disabled={!changed}>
          <FloppyDisk />
          {ft("Save quest details")}
        </button>
      </form>
      {(["start", "end"] as const).map((slot) => (
        <button
          className="secondary-button"
          key={slot}
          disabled={changed}
          onClick={() => place(slot)}
        >
          {slot === "start" ? <Signpost /> : <Cube />}
          {ft(
            slot === "start"
              ? d.start
                ? "Move trail sign in 3D"
                : "Place trail sign in 3D"
              : d.end
                ? "Move relic in 3D"
                : "Place relic in 3D",
          )}
        </button>
      ))}
      <button
        className="primary-button"
        disabled={changed || !d.title || !d.start || !d.end}
        onClick={() => run("scene-submit", base)}
      >
        <PaperPlaneTilt />
        {ft("Submit for northern review")}
      </button>
      <details>
        <summary>{ft("Discard draft")}</summary>
        <button
          className="secondary-button"
          onClick={() => run("scene-discard", base)}
        >
          <Trash />
          {ft("Confirm discard")}
        </button>
      </details>
    </article>
  );
}
function PlayScene({
  q,
  run,
  track,
}: {
  q: WorkshopQuest;
  run: Act;
  track: (site: FieldSite) => void;
}) {
  const slot = q.started ? "end" : "start",
    pos = q[slot],
    here = q.started ? q.nearEnd : q.nearStart;
  const name =
    slot === "start"
      ? "Trail sign"
      : q.model === "golden-altar"
        ? "Golden Altar"
        : "Dire Tire";
  return (
    <article className="gf-card gv-workshop-quest">
      <h3>
        {q.done ? <Check /> : <FlagPennant />}
        {q.title}
      </h3>
      <small>{q.preview ? ft("Private rehearsal") : q.authorName}</small>
      {q.started && <p>{q.clue}</p>}
      {q.done ? (
        <p>
          <Check size={16} />{" "}
          {ft(q.preview ? "Rehearsal complete." : "Quest complete")}
        </p>
      ) : here ? (
        <button
          className="primary-button"
          onClick={() =>
            run(q.preview ? "scene-preview-visit" : "scene-visit", {
              id: q.id,
              revision: q.revision,
              slot,
            })
          }
        >
          {slot === "start" ? <Signpost /> : <Cube />}
          {ft(
            slot === "start"
              ? "Read the trail sign"
              : q.model === "golden-altar"
                ? "Tune the Golden Altar"
                : "Inspect Dire Tire",
          )}
        </button>
      ) : (
        <button
          className="secondary-button"
          onClick={() =>
            track({
              ...pos,
              id: modelKey(q.id, slot),
              name: q.title + " · " + ft(name),
              description: q.started ? q.clue : ft("Read the trail sign"),
              kind: "scene",
            })
          }
        >
          <Compass />
          {ft(slot === "start" ? "Find trail sign" : "Find relic")}
        </button>
      )}
    </article>
  );
}
export function AuthoredScenes({
  data,
  focus,
  run,
  track,
}: {
  data: Workshop;
  focus?: string;
  run: Act;
  track: (s: FieldSite) => void;
}) {
  const selected = focus?.split(":")[0];
  const ordered = [...data.scenes].sort(
    (a, b) => Number(b.id === selected) - Number(a.id === selected),
  );
  return (
    <div className="gv-workshop">
      {ordered.map((q) => (
        <PlayScene key={q.id} q={q} run={run} track={track} />
      ))}
      {data.mine.map(({ id, draft, live }) =>
        draft?.status === "draft" ? (
          <DraftForm key={id + ":" + draft.version} id={id} d={draft} run={run} />
        ) : (
          <article key={id} className="gf-card">
            <h3>
              <NotePencil />
              {draft?.title ?? live?.title}
            </h3>
            {draft ? (
              <p>{ft("Awaiting another northern curator.")}</p>
            ) : (
              live && (
                <button
                  className="secondary-button"
                  onClick={() =>
                    run("scene-edit", { id, revision: live.revision })
                  }
                >
                  <NotePencil />
                  {ft("Edit a private revision")}
                </button>
              )
            )}
          </article>
        ),
      )}
      {data.reviews.map(({ id, authorName, draft }) => (
        <article className="gf-card" key={id}>
          <h3>
            <FlagPennant />
            {draft.title}
          </h3>
          <small>
            {authorName} · {ft("Northern review")}
          </small>
          <p>{draft.clue}</p>
          <button
            className="primary-button"
            onClick={() =>
              run("scene-review", {
                id,
                version: draft.version,
                decision: "approve",
              })
            }
          >
            <Check />
            {ft("Approve and install")}
          </button>
          <button
            className="secondary-button"
            onClick={() =>
              run("scene-review", {
                id,
                version: draft.version,
                decision: "reject",
              })
            }
          >
            <ArrowUUpLeft />
            {ft("Return to author")}
          </button>
        </article>
      ))}
      <button className="secondary-button" onClick={() => run("scene-new")}>
        <Plus />
        {ft("Create a 3D quest")}
      </button>
    </div>
  );
}
export function ScenePlacementBar({
  value,
  update,
  pose,
  scope,
  finish,
}: {
  value: Placement;
  update: (p: Placement) => void;
  pose: () => { x: number; y: number; z: number } | undefined;
  scope: string;
  finish: () => void;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const pending = useRef<{
      action: string;
      scope: string;
      requestId: string;
      payload: Record<string, unknown>;
    } | null>(null),
    lock = useRef(false);
  async function save() {
    const at = pose();
    if (!at || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    const { id, turn, slot, version } = value;
    const req = pending.current ?? {
      action: "scene-place",
      scope,
      requestId: crypto.randomUUID(),
      payload: {
        id,
        slot,
        turn,
        version,
        x: Math.floor(at.x),
        y: Math.round(at.y),
        z: Math.floor(at.z),
      },
    };
    pending.current = req;
    try {
      await api("/layer/gotchiverse/action", req);
      finish();
    } catch (e) {
      if (e instanceof ApiError && e.status < 500) pending.current = null;
      setError(e instanceof Error ? e.message : "Connection lost");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="gv-workshop-placement" aria-label={ft("Place model in 3D")}>
      <b>
        {ft(value.slot === "start" ? "Trail sign" : "Relic model")} ·{" "}
        {value.turn * 90}°
      </b>
      <small>{ft("Walk onto the tile for this model.")}</small>
      <div>
        <button
          disabled={busy || !!pending.current}
          onClick={() => update({ ...value, turn: (value.turn + 1) % 4 })}
          aria-label={ft("Rotate model")}
        >
          <ArrowClockwise />
        </button>
        <button
          className="primary-button"
          disabled={busy}
          onClick={() => void save()}
        >
          <MapPin />
          {ft(pending.current ? "Retry saved action" : "Place here")}
        </button>
        <button
          disabled={busy}
          onClick={finish}
          aria-label={ft("Back to workshop")}
        >
          <X />
        </button>
      </div>
      {error && <small role="status">{ft(error)}</small>}
    </div>
  );
}

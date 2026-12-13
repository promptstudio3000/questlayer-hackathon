// A themed walk (server/walks.mjs) inside the quest detail, laid out like a
// walking guide: the trail of stops (done, here, ahead, finale), the stop
// ahead as a photo card with what to look for, its one question as big answer
// tiles right above the confirm button, and the notebook of the stops already
// reached below it. The map shows only the next stop; the facts are the
// sources' own sentences, shown in English with the original one tap away.
import { Check, Eye, FlagCheckered, LockSimple, MapPin, Notebook, X } from "@phosphor-icons/react";
import { tr } from "./i18n";
import { LocalStoryPhoto, PhotoCredit } from "./LocalStory";
import type { WalkFact, WalkView } from "./types";
import "./walk.css";

type Photo = NonNullable<WalkView["notebook"][number]["photo"]>;
const photoStory = (name: string, photo: Photo | null | undefined) => ({ place: name, photo: photo || null, reveal: "", revealLang: "", sourceUrl: null, publisher: null });

/** The route as a row of dots: stops reached, the one ahead, the rest, the finale flag. */
export function WalkTrail({ walk }: { walk: WalkView }) {
  const done = walk.stop ? walk.stop.index : walk.stopCount;
  const right = new Map(walk.notebook.map(n => [n.index, n.question?.correct]));
  return <ol className="walk-trail" aria-label={tr("Stop {0} of {1}", { 0: Math.min(done + 1, walk.stopCount), 1: walk.stopCount })}>
    {Array.from({ length: walk.stopCount }, (_, i) => {
      const state = i < done ? "done" : i === done ? "here" : "ahead";
      const last = i === walk.stopCount - 1;
      return <li key={i} data-state={state} data-wrong={right.get(i) === false || undefined}>
        <span>{i < done ? <Check aria-hidden="true" weight="bold" /> : last ? <FlagCheckered aria-hidden="true" weight="fill" /> : i + 1}</span>
      </li>;
    })}
  </ol>;
}

export function WalkBrief({ walk, here, choice, disabled, onChoose }: {
  walk: WalkView; here: boolean; choice?: string; disabled?: boolean; onChoose: (choice: string) => void;
}) {
  const stop = walk.stop;
  return <div className="walk-brief">
    <WalkTrail walk={walk} />
    <p className="walk-meta">{tr("{0} km", { 0: (walk.lengthM / 1000).toFixed(1) })} · {tr("{0} stops", { 0: walk.stopCount })} · {tr("Ends at {0}", { 0: walk.finale.name })}</p>
    {stop && <div className="walk-stop">
      <div className={`walk-hero${stop.photo ? "" : " no-photo"}`}>
        {stop.photo ? <LocalStoryPhoto story={photoStory(stop.name, stop.photo)} />
          : <span className="walk-hero-emblem" aria-hidden="true">{stop.finale ? <FlagCheckered weight="duotone" /> : <MapPin weight="duotone" />}</span>}
        <div className="walk-hero-caption">
          <span className="walk-hero-chip">{stop.finale ? <><FlagCheckered aria-hidden="true" weight="fill" />{tr("Finale")}</> : tr("Stop {0} of {1}", { 0: stop.index + 1, 1: walk.stopCount })}</span>
          <h3>{stop.finale ? null : <MapPin aria-hidden="true" weight="fill" />}{stop.name}</h3>
        </div>
      </div>
      {stop.look && <p className="walk-look"><Eye aria-hidden="true" weight="duotone" /><span><strong>{tr("Look for")}</strong>{stop.look}</span></p>}
      {stop.game && (here
        ? <fieldset className="walk-game" disabled={disabled}>
            <legend>{stop.game.prompt}</legend>
            {stop.game.options.map((o, i) => <label key={o} className="walk-option">
              <input type="radio" name={`walk-${walk.id}-${stop.index}`} value={o} checked={choice === o} onChange={() => onChoose(o)} />
              <b aria-hidden="true">{"ABCDEF"[i]}</b>
              <span>{o}</span>
            </label>)}
          </fieldset>
        : <p className="walk-locked"><LockSimple aria-hidden="true" weight="duotone" />{tr("A question waits at this stop.")}</p>)}
    </div>}
    {walk.author && <p className="fine-print walk-author">{tr("Walk written by {0}", { 0: walk.author === "near-ai" ? "NEAR AI" : "Claude" })}</p>}
  </div>;
}

/** The walk's photos as a small stack of postcards, for the reward moment. */
export function WalkPostcards({ walk }: { walk: WalkView }) {
  const shots = walk.notebook.filter(n => n.photo).slice(-3);
  if (!shots.length) return null;
  return <div className="walk-postcards" data-count={shots.length} aria-hidden="true">
    {shots.map(n => <img key={n.index} src={n.photo!.url} alt="" loading="lazy" decoding="async" onError={e => { e.currentTarget.hidden = true; }} />)}
  </div>;
}

/** What the walk taught so far, newest first; also shown when the walk is done. */
export function WalkNotebook({ walk }: { walk: WalkView }) {
  return <section className="walk-notebook" aria-label={tr("Notebook")}>
    <h3><Notebook aria-hidden="true" weight="duotone" />{tr("Notebook")}{walk.asked > 0 && !walk.stop && <span className="walk-score">{tr("{0} of {1} answers right", { 0: walk.right, 1: walk.asked })}</span>}</h3>
    <ol>
      {walk.notebook.slice().reverse().map(n => <li key={n.index} data-right={n.question ? String(n.question.correct) : undefined}>
        <span className="walk-entry-dot" aria-hidden="true">{n.question ? n.question.correct ? <Check weight="bold" /> : <X weight="bold" /> : n.index + 1}</span>
        <div className="walk-entry">
          <div className="walk-entry-head">
            {n.photo && <img src={n.photo.url} alt="" loading="lazy" decoding="async" onError={e => { e.currentTarget.hidden = true; }} />}
            <strong>{n.name}</strong>
          </div>
          {n.question && <span className={`walk-answer${n.question.correct ? " right" : ""}`}>
            {n.question.correct ? tr("Right: {0}", { 0: n.question.answer }) : tr("It was {0}", { 0: n.question.answer })}
          </span>}
          {n.fact && <WalkFactText fact={n.fact} />}
          {n.about && <WalkFactText fact={n.about} />}
          {n.photo && <PhotoCredit photo={n.photo} />}
        </div>
      </li>)}
    </ol>
  </section>;
}

function WalkFactText({ fact }: { fact: WalkFact }) {
  const source = fact.source && <a href={fact.source.url} target="_blank" rel="noopener noreferrer">{fact.source.publisher || tr("Source")}</a>;
  return <div className="walk-fact">
    <p>{fact.en || fact.text}</p>
    {fact.en && fact.text ? <details>
      <summary>{tr("Original")}</summary>
      <blockquote lang={fact.lang}>{fact.text}</blockquote>
      {source}
    </details> : source && <p className="walk-source">{source}</p>}
  </div>;
}

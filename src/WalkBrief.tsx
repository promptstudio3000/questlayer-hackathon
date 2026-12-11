// A themed walk (server/walks.mjs) inside the quest detail: the stop ahead
// with its one question (right above the confirm button), and the notebook
// of the stops already reached (below it). The
// map shows only the next stop; the facts are the sources' own sentences,
// shown in English with the original one tap away.
import { Check, Eye, FlagCheckered, MapPin, Notebook, Path, X } from "@phosphor-icons/react";
import { tr } from "./i18n";
import { LocalStoryPhoto } from "./LocalStory";
import type { WalkFact, WalkView } from "./types";
import "./walk.css";

export function WalkBrief({ walk, here, choice, disabled, onChoose }: {
  walk: WalkView; here: boolean; choice?: string; disabled?: boolean; onChoose: (choice: string) => void;
}) {
  const stop = walk.stop;
  return <div className="walk-brief">
    <p className="walk-meta"><Path aria-hidden="true" />{tr("{0} km · {1} stops", { 0: (walk.lengthM / 1000).toFixed(1), 1: walk.stopCount })} · <FlagCheckered aria-hidden="true" />{walk.finale.name}</p>
    {stop && <div className="walk-stop">
      <h3>{stop.finale ? <FlagCheckered aria-hidden="true" /> : <MapPin aria-hidden="true" />}{stop.name}</h3>
      {stop.photo && <LocalStoryPhoto story={{ place: stop.name, photo: stop.photo, reveal: "", revealLang: "", sourceUrl: null, publisher: null }} />}
      {stop.look && <p className="walk-look"><Eye aria-hidden="true" />{stop.look}</p>}
      {stop.game && (here
        ? <fieldset className="walk-game" disabled={disabled}>
            <legend>{stop.game.prompt}</legend>
            {stop.game.options.map(o => <label key={o} className="clue-option">
              <input type="radio" name={`walk-${walk.id}-${stop.index}`} value={o} checked={choice === o} onChange={() => onChoose(o)} />
              <span>{o}</span>
            </label>)}
            <p className="fine-print">{tr("+{0} XP for each right answer", { 0: walk.answerXp })}</p>
          </fieldset>
        : <p className="fine-print">{tr("A question waits at this stop.")}</p>)}
    </div>}
    {walk.author && <p className="fine-print walk-author">{tr("Walk written by {0}", { 0: walk.author === "near-ai" ? "NEAR AI" : "Claude" })}</p>}
  </div>;
}

/** What the walk taught so far, newest first; also shown when the walk is done. */
export function WalkNotebook({ walk }: { walk: WalkView }) {
  return <section className="walk-notebook" aria-label={tr("Notebook")}>
    <h3><Notebook aria-hidden="true" />{tr("Notebook")}{walk.asked > 0 && !walk.stop && <span className="walk-score">{tr("{0} of {1} answers right", { 0: walk.right, 1: walk.asked })}</span>}</h3>
    <ol>
      {walk.notebook.slice().reverse().map(n => <li key={n.index}>
        <strong>{n.name}</strong>
        {n.question && <span className={`walk-answer${n.question.correct ? " right" : ""}`}>
          {n.question.correct ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
          {n.question.correct ? tr("Right: {0}", { 0: n.question.answer }) : tr("It was {0}", { 0: n.question.answer })}
        </span>}
        {n.fact && <WalkFactText fact={n.fact} />}
        {n.about && <WalkFactText fact={n.about} />}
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


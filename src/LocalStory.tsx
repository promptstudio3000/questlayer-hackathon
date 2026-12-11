// A local story (server/local-stories.mjs): the source sentence, unchanged,
// with where it comes from. Shown after the visit, in the reward dialog and
// in the completed quest's detail.
import { useState } from "react";
import { BookOpenText } from "@phosphor-icons/react";
import { lang, tr } from "./i18n";
import type { Quest } from "./types";
import "./local-story.css";

/** The story's source sentence, unchanged, with where it comes from. */
export function LocalStory({ story }: { story: NonNullable<Quest["story"]> }) {
  const foreign = story.revealLang !== lang;
  return <figure className="local-story">
    <LocalStoryPhoto story={story} />
    <figcaption><BookOpenText aria-hidden="true" />{tr("The story of {0}", { 0: story.place })}</figcaption>
    {story.tale && <p className="local-story-tale"><span>{tr("Legend")}</span> {story.tale}</p>}
    <blockquote lang={story.revealLang}>{story.reveal}</blockquote>
    <p className="local-story-source">
      {foreign ? tr("From the local source, in {0}.", { 0: story.revealLang === "cs" ? tr("Czech") : story.revealLang === "es" ? tr("Spanish") : tr("English") }) + " " : ""}
      {story.sourceUrl && <a href={story.sourceUrl} target="_blank" rel="noopener noreferrer">{story.publisher || tr("Source")}</a>}
    </p>
  </figure>;
}

/** The place's Commons photo with its credit (what to look for on the way). */
export function LocalStoryPhoto({ story }: { story: NonNullable<Quest["story"]> }) {
  const [broken, setBroken] = useState(false);
  if (!story.photo || broken) return null;
  return <span className="local-story-photo">
      <img src={story.photo.url} alt={story.place} loading="lazy" decoding="async" onError={() => setBroken(true)} />
      <small>{story.photo.page ? <a href={story.photo.page} target="_blank" rel="noopener noreferrer">{tr("Photo: {0}", { 0: story.photo.author })}</a> : tr("Photo: {0}", { 0: story.photo.author })}{" · "}
        {story.photo.licenseUrl ? <a href={story.photo.licenseUrl} target="_blank" rel="noopener noreferrer">{story.photo.license}</a> : story.photo.license}{", Wikimedia Commons"}</small>
    </span>;
}

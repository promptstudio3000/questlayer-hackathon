import { chooseView, readViews, subscribeViews } from "./views";
import { useSyncExternalStore } from "react";
import { lang, tr } from "../i18n";
import { readLook, chooseLook, subscribeLook } from "./preferences";
import "./style.css";
export function MapStyle() {
  const look = useSyncExternalStore(subscribeLook, readLook);
  const views = useSyncExternalStore(subscribeViews, readViews);
  const region = lang === "cs" ? "Česko" : "Czechia";
  const choices = [
    ["classic", tr("Original")],
    ["town", tr("City")],
    ["arcade", "QuestLayer"],
  ] as const;
  return (
    <div
      className="ql-style"
      role="group"
      aria-label={tr("Map") + " · " + region + " 3D"}
    >
      <span>{region} · 3D</span>
      <div>
        {choices.map(([id, text]) => (
          <button
            type="button"
            key={id}
            onClick={() => chooseLook(id)}
            aria-pressed={look === id}
          >
            {text}
          </button>
        ))}
      </div>
      <section
        className="ql-views"
        aria-label={lang === "cs" ? "Pohled na mapu" : "Map view"}
        hidden={look === "classic"}
      >
        {(
          [
            ["city", "City view", "Město shora"],
            ["hills", "Low angle", "Výhled"],
            ["names", "Labels", "Popisky"],
            ["relief", "Terrain", "Terén"],
          ] as const
        ).map(([key, en, cs]) => (
          <button
            type="button"
            key={key}
            aria-pressed={
              key === "relief" || key === "names" ? views[key] : undefined
            }
            title={
              key === "relief"
                ? lang === "cs"
                  ? "Zapnout nebo vypnout výšky terénu"
                  : "Toggle elevation"
                : undefined
            }
            onClick={() => chooseView(key)}
          >
            {lang === "cs" ? cs : en}
          </button>
        ))}
      </section>
    </div>
  );
}

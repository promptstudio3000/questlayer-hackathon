// Map filter (owner, 14 Dec 2026): a round button above Actions opens a small
// list of the kinds of quest places with how many the map holds; each one is
// shown or hidden with one tap. Remembered on this device (src/map-filter.ts).
import { MapStyle } from "./map-lab/MapStyle";
import { Check, FunnelSimple, MapPinLine, Path, BookOpenText, Hexagon } from "@phosphor-icons/react";
import { tr } from "./i18n";
import { MAP_KINDS, type MapKind } from "./map-filter";
import { usePopover } from "./usePopover";
import "./map-filter.css";

const ICONS = { walks: Path, stories: BookOpenText, places: MapPinLine, zones: Hexagon } as const;
export const mapKindLabel = (kind: MapKind) =>
  kind === "walks" ? tr("Walks") : kind === "stories" ? tr("Stories") : kind === "places" ? tr("Places") : tr("Zones");

export function MapFilter({ hidden, counts, onToggle, onShowAll }: {
  hidden: ReadonlySet<MapKind>;
  counts: Record<MapKind, number>;
  onToggle: (kind: MapKind) => void;
  onShowAll: () => void;
}) {
  const { open, setOpen, root, opener } = usePopover();
  return (
    <div className={`map-filter${open ? " open" : ""}`} ref={root}>
      {open && (
        <div className="map-filter-panel" role="group" aria-label={tr("Show on map")}>
          <MapStyle />
          <p className="map-filter-title">{tr("Show on map")}</p>
          <ul>
            {MAP_KINDS.map((kind) => {
              const Icon = ICONS[kind];
              const on = !hidden.has(kind);
              return (
                <li key={kind}>
                  <button type="button" className="map-filter-option" aria-pressed={on} onClick={() => onToggle(kind)}>
                    <Icon size={20} weight={on ? "fill" : "regular"} aria-hidden="true" />
                    <span>{mapKindLabel(kind)}</span>
                    <small>{counts[kind]}</small>
                    <span className="map-filter-check" aria-hidden="true">{on && <Check size={14} weight="bold" />}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {hidden.size > 0 && <button type="button" className="text-button map-filter-all" onClick={onShowAll}>{tr("Show all")}</button>}
        </div>
      )}
      <button
        type="button"
        ref={opener}
        className="map-filter-toggle"
        aria-label={hidden.size ? tr("Filter map ({0} hidden)", { 0: hidden.size }) : tr("Filter map")}
        title={tr("Filter map")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <FunnelSimple size={24} weight={hidden.size ? "fill" : "bold"} aria-hidden="true" />
        {hidden.size > 0 && <span className="map-filter-badge" aria-hidden="true">{MAP_KINDS.length - hidden.size}</span>}
      </button>
    </div>
  );
}

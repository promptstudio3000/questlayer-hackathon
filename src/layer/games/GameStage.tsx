// The stage every Guild game is played on: a modal dialog that covers the whole
// view, set apart from the voxel world. The world rests while it is open (the
// engine looks for `data-covers-world`).
import { useEffect, useRef, type ReactNode } from "react";
import "./games.css";

export function GameStage(props: { label: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    // A dialog gives focus to its first button, the way out. A game is played on its board: keys belong there.
    d?.querySelector<HTMLElement>(".gvg-board")?.focus({ preventScroll: true });
    return () => d?.close();
  }, []);
  // Escape pauses a running round instead of closing the stage; the round inside listens for the same event.
  // React lets `cancel` bubble to the sheet this stage stands in, which would close the sheet: stop it here.
  return <dialog ref={dialog} className="gvg-stage" data-covers-world aria-label={props.label}
    onCancel={(event) => { event.preventDefault(); event.stopPropagation(); dialog.current?.dispatchEvent(new CustomEvent("gvg:pause")); }}
    onClose={(event) => event.stopPropagation()}
    onKeyDown={(event) => { if (event.key === "Tab") event.stopPropagation(); }}>
    {props.children}
  </dialog>;
}

import type { Look } from "./footprints.ts";
const key = "questlayer.map.plzen.v1";
let current: Look | undefined;
const listeners = new Set<() => void>();
const parse = (s: string | null): Look =>
  s === "arcade" || s === "town" ? s : "classic";
export function readLook(): Look {
  if (current) return current;
  try {
    current = parse(localStorage.getItem(key));
  } catch {
    current = "classic";
  }
  return current;
}
function update(next: Look) {
  current = next;
  for (const fn of listeners) fn();
}
function changed(e: StorageEvent) {
  if (e.key === key || e.key === null) update(parse(e.newValue));
}
export function subscribeLook(fn: () => void) {
  listeners.add(fn);
  if (listeners.size === 1) window.addEventListener("storage", changed);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) window.removeEventListener("storage", changed);
  };
}
export function chooseLook(next: Look) {
  try {
    localStorage.setItem(key, next);
  } catch {
    /* Private browsing keeps the session choice. */
  }
  update(next);
}
export function previewLook() {
  if (!current) current = "arcade";
}

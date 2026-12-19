// Session-only, shared between Settings and the map filter. A preference
// chosen while the optional renderer is loading is applied at mount.
export type ViewOption = "city" | "hills" | "names" | "relief";
let state = {
  names: true,
  relief: false,
  pitch: "" as "" | "city" | "hills",
  request: 0,
};
const changes = new Set<() => void>();
export const readViews = () => state;
export function subscribeViews(fn: () => void) {
  changes.add(fn);
  return () => {
    changes.delete(fn);
  };
}
export function chooseView(key: ViewOption) {
  if (key === "names" || key === "relief")
    state = { ...state, [key]: !state[key] };
  else state = { ...state, pitch: key, request: state.request + 1 };
  for (const fn of changes) fn();
}

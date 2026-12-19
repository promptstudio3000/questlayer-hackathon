import type { Map as GameMap } from "maplibre-gl";

export type Box = { x: number; y: number; w: number; h: number; rank: number };
const intersect = (a: Box, b: Box) =>
  Math.max(0, (a.w + b.w) / 2 + 7 - Math.abs(a.x - b.x)) *
  Math.max(0, (a.h + b.h) / 2 + 7 - Math.abs(a.y - b.y));
const offsets = [[0, 0]];
for (const radius of [58, 82, 110, 142])
  for (const [x, y] of [
    [1, 0],
    [-1, 0],
    [0, -1],
    [0, 1],
    [0.77, -0.77],
    [-0.77, -0.77],
    [0.77, 0.77],
    [-0.77, 0.77],
  ])
    offsets.push([Math.round(x * radius), Math.round(y * radius)]);

// Place the player first and the objective second. Always keep the original
// attachment if the alternative is worse. Co-located buttons stay independent.
export function arrange(boxes: Box[], width: number, height: number) {
  const result = boxes.map(() => [0, 0]),
    placed: Box[] = [];
  for (const i of boxes
    .map((_, i) => i)
    .sort((a, b) => boxes[a].rank - boxes[b].rank)) {
    const box = boxes[i];
    let best = box,
      score = Infinity;
    if (box.rank > 0) {
      for (const [dx, dy] of offsets) {
        const p = { ...box, x: box.x + dx, y: box.y + dy };
        if (
          (dx || dy) &&
          (p.x < p.w / 2 + 5 ||
            p.x > width - p.w / 2 - 5 ||
            p.y < p.h / 2 + 5 ||
            p.y > height - p.h / 2 - 5)
        )
          continue;
        let cost = (dx * dx + dy * dy) / 1000;
        for (const b of placed)
          cost += intersect(p, b) * (b.rank === 0 ? 8 : b.rank === 1 ? 4 : 1);
        if (cost < score) {
          score = cost;
          best = p;
          result[i] = [dx, dy];
        }
        if (score === 0) break;
      }
    }
    placed.push(best);
  }
  return result;
}
const selector =
  ".player-marker,.quest-route-stop,.zone-totem-marker,.quest-map-pin,.actor-marker,.other-player-marker,.map-kit-checkpoint";
function priority(node: HTMLElement) {
  if (node.matches(".player-marker")) return 0;
  if (
    node.matches(".next,[aria-pressed=true]") ||
    node.querySelector("[data-next=true],[aria-pressed=true]")
  )
    return 1;
  return node.matches(".other-player-marker,.actor-marker") ? 3 : 2;
}
export function attachLabels(map: GameMap) {
  const root = map.getContainer(),
    shifts = new Map<HTMLElement, number[]>();
  let frame = 0,
    stopped = false;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("ql-lab-lines");
  svg.setAttribute("aria-hidden", "true");
  root.append(svg);
  let prior = "";
  function shift(node: HTMLElement, x: number, y: number) {
    const old = shifts.get(node);
    if (x === 0 && y === 0) {
      if (old) {
        node.style.removeProperty("--lab-shift");
        node.removeAttribute("data-lab-shift");
        shifts.delete(node);
      }
      return;
    }
    if (old && old[0] === x && old[1] === y) return;
    node.style.setProperty("--lab-shift", x + "px " + y + "px");
    node.dataset.labShift = "true";
    shifts.set(node, [x, y]);
  }
  function layout() {
    frame = 0;
    if (stopped) return;
    const bounds = root.getBoundingClientRect();
    const list: { el: HTMLElement; box: Box }[] = [];
    if (root.dataset.mapLab === "arcade") {
      for (const el of root.querySelectorAll<HTMLElement>(selector)) {
        const face = el.querySelector(".zone-map-pin") || el;
        const r = face.getBoundingClientRect(),
          [dx, dy] = shifts.get(el) || [0, 0];
        const x = r.left - bounds.left + r.width / 2 - dx,
          y = r.top - bounds.top + r.height / 2 - dy;
        if (
          !r.width ||
          !r.height ||
          x < 0 ||
          x > bounds.width ||
          y < 0 ||
          y > bounds.height
        )
          continue;
        list.push({
          el,
          box: {
            x,
            y,
            w: Math.max(48, r.width),
            h: Math.max(48, r.height),
            rank: priority(el),
          },
        });
      }
      list.sort((a, b) => a.box.rank - b.box.rank);
      list.splice(48);
    }
    const moving = new Set(list.map((item) => item.el));
    const result = arrange(
      list.map((item) => item.box),
      bounds.width,
      bounds.height,
    );
    for (const node of shifts.keys()) if (!moving.has(node)) shift(node, 0, 0);
    let lines = "";
    list.forEach(({ el, box }, i) => {
      const [dx, dy] = result[i];
      shift(el, dx, dy);
      if (dx || dy)
        lines +=
          "M" +
          Math.round(box.x) +
          " " +
          Math.round(box.y) +
          "l" +
          dx +
          " " +
          dy;
    });
    if (lines !== prior) {
      prior = lines;
      svg.replaceChildren();
      if (lines) {
        const path = document.createElementNS(svg.namespaceURI, "path");
        path.setAttribute("d", lines);
        svg.append(path);
      }
    }
  }
  function schedule() {
    // MapLibre updates marker transforms on every rotation frame. Defer
    // expensive DOM measurements until the camera settles.
    if (!stopped && !frame && !map.isMoving()) frame = requestAnimationFrame(layout);
  }
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      const t = r.target as HTMLElement;
      if (t === root || t.matches?.(selector)) {
        schedule();
        return;
      }
    }
  });
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style", "data-map-lab", "aria-pressed", "data-next"],
  });
  map.on("moveend", schedule);
  map.on("resize", schedule);
  schedule();
  return () => {
    stopped = true;
    observer.disconnect();
    cancelAnimationFrame(frame);
    map.off("moveend", schedule);
    map.off("resize", schedule);
    for (const node of shifts.keys()) shift(node, 0, 0);
    svg.remove();
  };
}

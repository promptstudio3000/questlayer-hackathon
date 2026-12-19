import { streetMesh } from "./pavement.ts";
import { cityTexture } from "./atlas.ts";
import {
  Camera,
  DoubleSide,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import {
  MercatorCoordinate,
  type Map as GameMap,
  type CustomLayerInterface,
  type FilterSpecification,
  type ExpressionSpecification,
} from "maplibre-gl";
import type { SkyPhase } from "../sun.ts";
import {
  CENTER,
  footprintMask,
  maskGroups,
  tileKeys,
  local as toMeters,
  inside,
  type Look,
} from "./footprints.ts";
import { buildScene, type Assembler, type Batch } from "./assemble.ts";

export type State = "original" | "outside" | "waiting" | "ready" | "failed";
export interface MapLab {
  select: (look: Look) => void;
  streets: (enabled: boolean) => void;
  ornaments: (enabled: boolean) => void;
  paint: (phase: SkyPhase) => void;
  destroy: () => void;
}
const ID = "ql-plzen-model";
import type { District, TileReader } from "./survey.ts";
const originals = ["aura-buildings", "landmark-buildings"];

// Use one shared WebGL context. Only hide overlapping extrusions after
// the corresponding survey geometry has reached a successful render.
export function attachMapLab(
  map: GameMap,
  phase: SkyPhase,
  notify: (state: State, count: number) => void,
  read: TileReader,
  assembler?: Assembler,
  scenery?: import("./scenery.mjs").Scenery,
  reach?: number,
): MapLab {
  const root = map.getContainer();
  const scene = new Scene(),
    camera = new Camera();
  const origin = MercatorCoordinate.fromLngLat(CENTER);
  const u = origin.meterInMercatorCoordinateUnits();
  const local = new Matrix4()
    .makeTranslation(origin.x, origin.y, origin.z)
    .scale(new Vector3(u, -u, u))
    .multiply(new Matrix4().makeRotationX(Math.PI / 2));
  const sceneOrigin = new Matrix4();
  let renderer: WebGLRenderer | null = null,
    mesh: Mesh | null = null;
  const texture = cityTexture();
  texture.anisotropy = 4;
  const material = new MeshBasicMaterial({
    map: texture,
    vertexColors: true,
    side: DoubleSide,
  });
  let look: Look = "classic",
    last = "",
    destroyed = false,
    active = false,
    failed = false,
    lost = false;
  let ornaments = true,
    streets = true;
  const grounds: ReturnType<typeof streetMesh>[] = [];
  let queued = false,
    count = 0;
  let timer: number | undefined;
  const eligible = () =>
    !lost &&
    !failed &&
    !destroyed &&
    look !== "classic" &&
    map.getProjection().type === "mercator" &&
    (inside(map.getCenter().toArray(), map.getZoom()) ||
      (map.getZoom() >= 15.8 && !!scenery?.hasProps()));
  let keys: string[] = [],
    pending = "",
    controller: AbortController | undefined;
  const cache = new Map<string, District>();
  const masks = new Map<string, FilterSpecification>();
  function mask(on: boolean) {
    for (const id of originals) {
      if (!map.getLayer(id)) continue;
      const previous = masks.get(id);
      const current = map.getFilter(id);
      if (
        previous
          ? JSON.stringify(current) !== JSON.stringify(previous)
          : current != null
      )
        continue;
      if (on && keys.length) {
        // Polygon-to-polygon distance. "within" handles points and lines only.
        const filters = maskGroups(keys).map(
          (part): ExpressionSpecification => [
            ">",
            ["distance", footprintMask(part)],
            0,
          ],
        );
        const next: FilterSpecification =
          filters.length === 1 ? filters[0] : ["all", ...filters];
        if (JSON.stringify(previous) !== JSON.stringify(next))
          map.setFilter(id, next);
        masks.set(id, next);
      } else if (previous) {
        map.setFilter(id, null);
        masks.delete(id);
      }
    }
  }
  function cancel() {
    controller?.abort();
    controller = undefined;
    pending = "";
  }
  function status(state: State) {
    if (state === "ready") root.dataset.mapLab = look;
    else delete root.dataset.mapLab;
    notify(state, state === "ready" ? count : 0);
  }
  function release() {
    for (const ground of grounds) {
      scene.remove(ground);
      ground.material.map?.dispose();
      ground.material.dispose();
      ground.geometry.dispose();
    }
    grounds.length = 0;
    if (mesh) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh = null;
    }
    last = "";
    count = 0;
  }
  function stop(state: State) {
    cancel();
    const wasActive = active;
    active = false;
    mask(false);
    release();
    status(state);
    if (wasActive) map.triggerRepaint();
  }
  function fail() {
    if (destroyed) return;
    failed = true;
    stop("failed");
  }
  function refresh() {
    if (destroyed) return;
    if (!eligible())
      return stop(
        look === "classic" ? "original" : failed ? "failed" : "outside",
      );
    try {
      const needed = tileKeys(toMeters(map.getCenter().toArray()), reach);
      const detail = map.getZoom() >= 16.45;
      const origin = toMeters(map.getCenter().toArray());
      const focus: [number, number] = origin.map(
        (x) => Math.round(x / 100) * 100,
      ) as [number, number];
      const key = [
        look,
        phase,
        detail,
        ornaments,
        streets,
        scenery?.revision || "",
        ...(detail || scenery ? focus : []),
        ...needed,
      ].join("|");
      if (key === pending) return;
      cancel();
      if (key === last && mesh) return;
      const missing = needed.filter((k) => !cache.has(k));
      if (missing.length) {
        pending = key;
        if (!active) status("waiting");
        const task = (controller = new AbortController());
        const timer = window.setTimeout(() => {
          if (task === controller) fail();
        }, 12000);
        Promise.all(missing.map((k) => read(k, task.signal)))
          .then((parts) => {
            if (task.signal.aborted || task !== controller || destroyed) return;
            for (const d of parts) cache.set(d.key, d);
            if (needed.some((k) => !cache.has(k))) return fail();
            controller = undefined;
            pending = "";
            refresh();
          })
          .catch(() => {
            if (!task.signal.aborted && task === controller) fail();
          })
          .finally(() => window.clearTimeout(timer));
        return;
      }
      const blocks = needed.map((k) => cache.get(k)!);
      const snapshot = scenery?.snapshot(focus);
      const job = {
        blocks,
        look,
        phase,
        detail,
        focus,
        ornaments,
        streets: streets && !snapshot?.grid,
        scenery: snapshot,
      };
      const present = ({ geometry, grounds: surfaces, anchor }: Batch) => {
        release();
        keys = needed;
        for (const k of cache.keys())
          if (cache.size > 36 && !keys.includes(k)) cache.delete(k);
        // Combine the translation on the CPU before WebGL rounds the matrix.
        sceneOrigin
          .copy(local)
          .multiply(new Matrix4().makeTranslation(anchor[0], 0, anchor[1]));
        mesh = new Mesh(geometry, material);
        mesh.frustumCulled = false;
        scene.add(mesh);
        for (const surface of surfaces) {
          const ground = streetMesh(surface);
          grounds.push(ground);
          scene.add(ground);
        }
        last = key;
        delete root.dataset.mapLab;
        count = blocks.reduce(
          (total, t) => total + (t.outlines?.length ?? t.buildings.length),
          0,
        );
        active = true;
        map.triggerRepaint();
      };
      if (!assembler) return present(buildScene(job));
      pending = key;
      if (!active) status("waiting");
      const task = (controller = new AbortController());
      assembler
        .run(job, task.signal)
        .then((result) => {
          if (destroyed || task.signal.aborted || task !== controller) {
            result.geometry.dispose();
            return;
          }
          pending = "";
          controller = undefined;
          present(result);
        })
        .catch(() => {
          if (!task.signal.aborted && !destroyed) fail();
        });
    } catch {
      fail();
    }
  }
  // Rebuild only for a new tile rectangle, detail level, light or look.
  const schedule = () => {
    if (destroyed || timer !== undefined || look === "classic") return;
    if (failed) failed = false;
    timer = window.setTimeout(() => {
      timer = undefined;
      refresh();
    }, 120);
  };
  const moved = () => {
    if ((active || pending) && !eligible()) stop("outside");
  };
  const onLost = () => {
    lost = true;
    stop("waiting");
  };
  const onRestore = () => {
    lost = false;
    failed = false;
    refresh();
  };
  const custom: CustomLayerInterface = {
    id: ID,
    type: "custom",
    renderingMode: "3d",
    render(gl, input) {
      if (!active || !mesh || !eligible()) return;
      const range = gl.getParameter(gl.DEPTH_RANGE) as Float32Array;
      try {
        if (!renderer) {
          renderer = new WebGLRenderer({
            canvas: map.getCanvas(),
            context: gl,
          });
          renderer.autoClear = false;
        }
        camera.projectionMatrix
          .fromArray(input.defaultProjectionData.mainMatrix)
          .multiply(sceneOrigin);
        renderer.resetState();
        renderer.setViewport(
          0,
          0,
          gl.drawingBufferWidth,
          gl.drawingBufferHeight,
        );
        gl.depthRange(range[0], range[1]);
        renderer.render(scene, camera);
        if (root.dataset.mapLab !== look && !queued) {
          queued = true;
          queueMicrotask(() => {
            queued = false;
            if (active && eligible()) {
              try {
                mask(true);
                status("ready");
              } catch {
                fail();
              }
            }
          });
        }
      } catch {
        queueMicrotask(fail);
      } finally {
        renderer?.resetState();
        gl.depthRange(range[0], range[1]);
      }
    },
    onRemove() {
      if (!destroyed) mask(false);
      dispose();
    },
  };
  function dispose() {
    if (destroyed) return;
    destroyed = true;
    window.clearTimeout(timer);
    map.off("moveend", schedule);
    map.off("move", moved);
    cancel();
    cache.clear();
    scenery?.dispose();
    assembler?.dispose();
    map.off("webglcontextlost", onLost);
    map.off("webglcontextrestored", onRestore);
    delete root.dataset.mapLab;
    release();
    material.dispose();
    texture.dispose();
    renderer?.dispose();
    renderer = null;
  }
  try {
    map.addLayer(custom, map.getLayer("zones-fill") ? "zones-fill" : undefined);
    scenery?.onRefresh(schedule);
    map.on("moveend", schedule);
    map.on("move", moved);

    map.on("webglcontextlost", onLost);
    map.on("webglcontextrestored", onRestore);
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    select(next) {
      if (!destroyed) {
        look = next;
        failed = false;
        refresh();
      }
    },
    streets(next) {
      if (!destroyed && streets !== next) {
        streets = next;
        if (look === "arcade") refresh();
      }
    },
    ornaments(next) {
      if (!destroyed && next !== ornaments) {
        ornaments = next;
        if (look === "arcade") refresh();
      }
    },
    paint(next) {
      if (!destroyed && next !== phase) {
        phase = next;
        refresh();
      }
    },
    destroy() {
      if (destroyed) return;
      mask(false);
      dispose();
      if (map.getLayer(ID)) map.removeLayer(ID);
    },
  };
}

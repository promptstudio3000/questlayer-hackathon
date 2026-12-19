import { mountScenery } from "./scenery.mjs";
import type { Map as GameMap } from "maplibre-gl";
import type { SkyPhase } from "../sun.ts";
import { attachLabels } from "./labels.ts";
import { attachMapLab } from "./layer.ts";
import { packetReader } from "./packets.ts";
import { readTile } from "./survey.ts";
import { buildScene, unpack, type Assembler } from "./assemble.ts";
import { mapRevision } from "./footprints.ts";
import "./control.css";

// Forcing URLs keeps the many small outskirts cells out of the JS chunk.
const urls = import.meta.glob<string>("./city/*.bin", {
  query: "?url&no-inline",
  import: "default",
  eager: true,
});

function createAssembler(): Assembler {
  let worker: Worker | undefined;
  let fallback = typeof Worker === "undefined";
  const dispose = () => {
    worker?.terminate();
    worker = undefined;
  };
  return {
    dispose,
    run(job, signal) {
      return new Promise((resolve, reject) => {
        if (signal.aborted) return reject(signal.reason);
        if (fallback) return resolve(buildScene(job));
        const abort = () => {
          dispose();
          reject(signal.reason);
        };
        const retry = () => {
          signal.removeEventListener("abort", abort);
          dispose();
          fallback = true;
          if (signal.aborted) return reject(signal.reason);
          try {
            resolve(buildScene(job));
          } catch (e) {
            reject(e);
          }
        };
        try {
          worker ??= new Worker(
            new URL("./geometry.worker.ts", import.meta.url),
            { type: "module", name: "czechia-3d" },
          );
          signal.addEventListener("abort", abort, { once: true });
          const current = worker;
          worker.onmessage = (e) => {
            if (current !== worker || signal.aborted) return;
            signal.removeEventListener("abort", abort);
            try {
              resolve(unpack(e.data));
            } catch (e) {
              reject(e);
            }
          };
          worker.onerror = (e) => {
            e.preventDefault();
            if (worker === current) retry();
          };
          worker.onmessageerror = () => {
            if (worker === current) retry();
          };
          worker.postMessage(job);
        } catch {
          retry();
        }
      });
    },
  };
}

export function mountLab(map: GameMap, phase: SkyPhase) {
  const root = map.getContainer();
  const readRegion = packetReader(async (pack, signal) => {
    const url =
      import.meta.env.BASE_URL + "ql-cz/" + mapRevision + "/" + pack + ".bin";
    const result = await fetch(url, { signal });
    if (!result.ok) throw Error("Missing regional data");
    return new Uint8Array(await result.arrayBuffer());
  });
  const scenery = mountScenery(map, root, import.meta.env.BASE_URL);
  const lab = attachMapLab(
    map,
    phase,
    (state) => {
      root.dataset.plzenLayer = state;
    },
    (key, signal) => {
      const url = urls["./city/" + key + ".bin"];
      return url ? readTile(url, key, signal) : readRegion(key, signal);
    },
    createAssembler(),
    scenery,
  );
  const clear = attachLabels(map);
  return {
    ...lab,
    destroy() {
      clear();
      scenery.dispose();
      delete root.dataset.plzenLayer;
      lab.destroy();
    },
  };
}

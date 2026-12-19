// Czechia 08.1 tile data (public/ql-cz, public/ql-sites-08, ~320 MB) is not in
// git; it lives in a persistent folder on the server (docs/PLZEN-MAP-LAB.md).
// Tests that read it run when it is present: in public/ or in MAP_DATA_DIR.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
const root = resolve(import.meta.dirname, "..");
const candidates = [process.env.MAP_DATA_DIR, resolve(root, "public")].filter(Boolean);
export const MAP_DATA =
  candidates.find((dir) => existsSync(resolve(dir, "ql-cz")) && existsSync(resolve(dir, "ql-sites-08"))) || null;
export const mapData = (path) => resolve(MAP_DATA || resolve(root, "public"), path);
export const needsMapData = MAP_DATA
  ? {}
  : { skip: "Czechia tile data not present (copy it to public/ or set MAP_DATA_DIR)" };

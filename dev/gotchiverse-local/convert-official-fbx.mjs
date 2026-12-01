// Turns official Aavegotchi FBX models into the static GLB files the layer ships.
// Models with plain material colours keep them: the Gotchiverse installations and the Aarena
// decor. Models painted from a colour atlas (the Aarena cacti and desert flowers) need the
// atlas PNG: its colour under each corner is baked into the corner, so the GLB carries no
// texture. Uses the app's own three.js; nothing is rendered.
//
//   node dev/gotchiverse-local/convert-official-fbx.mjs <folder with .fbx> <out folder> [--atlas=<png>] [--tint=<0..1>] [name=new-name ...]
//
// --tint is the grey the upstream material multiplies the atlas by (Unity _BaseColor).
// Prints one sources.json entry per file (bytes and digests of both files).
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

// The loader and the exporter expect a browser for images and for reading blobs.
globalThis.self = globalThis;
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }) };
globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((result) => { this.result = result; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then((buffer) => { this.result = "data:" + blob.type + ";base64," + Buffer.from(buffer).toString("base64"); this.onloadend?.(); }); }
};
const THREE = await import("three");
const { FBXLoader } = await import("three/addons/loaders/FBXLoader.js");
const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");
const { mergeGeometries, mergeVertices } = await import("three/addons/utils/BufferGeometryUtils.js");
const { readPng } = await import("./png-pixels.mjs");

const args = process.argv.slice(2), flags = Object.fromEntries(args.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const [from, to, ...renames] = args.filter((a) => !a.startsWith("--"));
if (!from || !to) { console.error("usage: convert-official-fbx.mjs <fbx folder> <out folder> [--atlas=<png>] [--tint=<0..1>] [name=new-name ...]"); process.exit(1); }
const names = Object.fromEntries(renames.map((pair) => pair.split("=")));
const atlas = flags.atlas ? readPng(readFileSync(flags.atlas)) : null, tint = Number(flags.tint ?? 1);
/** The atlas colour under (u, v), blended between the four nearest pixels, in linear light as glTF corner colours are. */
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function paint(u, v) {
  const { width, height, rgba } = atlas, fx = (u - Math.floor(u)) * width - 0.5, fy = (1 - (v - Math.floor(v))) * height - 0.5;
  const x0 = Math.max(0, Math.min(width - 1, Math.floor(fx))), y0 = Math.max(0, Math.min(height - 1, Math.floor(fy)));
  const x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1), tx = Math.max(0, Math.min(1, fx - x0)), ty = Math.max(0, Math.min(1, fy - y0));
  return [0, 1, 2].map((c) => {
    const at = (x, y) => rgba[(y * width + x) * 4 + c] / 255;
    const top = at(x0, y0) * (1 - tx) + at(x1, y0) * tx, bottom = at(x0, y1) * (1 - tx) + at(x1, y1) * tx;
    return linear(top * (1 - ty) + bottom * ty) * tint;
  });
}
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
// Upstream names its metals; everything else is matte paint, as in the old Gotchiverse.
const METAL = /gold|rar_a4/i;
mkdirSync(to, { recursive: true });
const entries = [];
for (const file of readdirSync(from).filter((name) => name.endsWith(".fbx")).sort()) {
  const bytes = readFileSync(join(from, file));
  const root = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
  root.updateMatrixWorld(true);
  // One geometry per material colour, baked into world space, so a model is a handful of draw calls.
  const byMaterial = new Map();
  let textured = false, baked = false;
  root.traverse((node) => {
    if (!node.isMesh) return;
    const materials = [].concat(node.material), geometry = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
    geometry.applyMatrix4(node.matrixWorld);
    const groups = geometry.groups.length ? geometry.groups : [{ start: 0, count: geometry.attributes.position.count, materialIndex: 0 }];
    for (const group of groups) {
      const material = materials[group.materialIndex] ?? materials[0];
      const painted = Boolean(material.map && atlas && geometry.attributes.uv);
      if (material.map && !painted) textured = true;
      const part = new THREE.BufferGeometry();
      for (const name of ["position", "normal"]) {
        const attribute = geometry.attributes[name];
        part.setAttribute(name, new THREE.BufferAttribute(attribute.array.slice(group.start * attribute.itemSize, (group.start + group.count) * attribute.itemSize), attribute.itemSize));
      }
      if (painted) {
        const uv = geometry.attributes.uv, colours = new Float32Array(group.count * 3);
        for (let n = 0; n < group.count; n++) colours.set(paint(uv.getX(group.start + n), uv.getY(group.start + n)), n * 3);
        part.setAttribute("color", new THREE.BufferAttribute(colours, 3));
        baked = true;
      }
      const key = material.name + "#" + (painted ? "atlas" : material.color.getHexString());
      if (!byMaterial.has(key)) byMaterial.set(key, { material, parts: [] });
      byMaterial.get(key).parts.push(part);
    }
  });
  if (textured) { console.error("skipped " + file + ": it needs a texture (pass --atlas)"); continue; }
  const scene = new THREE.Scene();
  let triangles = 0;
  for (const { material, parts } of byMaterial.values()) {
    const loose = mergeGeometries(parts, false);
    triangles += loose.attributes.position.count / 3;
    // Shared corners are written once; faces that meet at a hard edge keep their own normals.
    const geometry = mergeVertices(loose, 1e-4);
    const metal = METAL.test(material.name), painted = Boolean(geometry.attributes.color);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      name: material.name, color: painted ? 0xffffff : material.color, vertexColors: painted, roughness: metal ? 0.42 : 0.86, metalness: metal ? 0.55 : 0,
    }));
    mesh.name = material.name;
    scene.add(mesh);
  }
  const glb = Buffer.from(await new GLTFExporter().parseAsync(scene, { binary: true }));
  const id = names[basename(file, ".fbx")] ?? basename(file, ".fbx").replace(/_/g, "-").toLowerCase();
  writeFileSync(join(to, id + ".glb"), glb);
  entries.push({ file, sha256: sha(bytes), bytes: bytes.length, localFile: id + ".glb", localBytes: glb.length, localSha256: sha(glb),
    conversion: baked
      ? "Static mesh GLB from the upstream rest pose, upstream atlas colours baked into the corners" + (tint !== 1 ? " times the upstream material grey " + tint : "") + ", no textures."
      : "Static mesh GLB from the upstream rest pose, upstream material colours, meshes merged per colour, no textures.", triangles, materialBatches: byMaterial.size });
}
console.log(JSON.stringify(entries, null, 2));

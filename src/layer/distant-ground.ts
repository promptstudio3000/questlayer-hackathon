import * as THREE from "three";
import { BLOCK, CHUNK, SEA_LEVEL, column } from "./world";
import { latticeCanopy, latticeTone, northStyle, type StyleAt } from "./lattice-mesher";

// Two coarse rings fill the space beyond the fully editable terrain: a near ring
// (half-chunk cells) whose patches give way to exact chunks as they load, and a
// far ring (two-chunk cells) that carries the horizon out to the haze. Both use
// the lattice colours and flat facets, so land keeps its regional character at
// any distance. Woodland is drawn as a raised canopy so forests do not pop in.
export function distantGround(
  scene: THREE.Scene,
  seed: number,
  phone: boolean,
  localNorth = false,
  styleAt: StyleAt = northStyle,
) {
  const reach = phone ? 10 : 15,
    side = 2 * reach + 1,
    steps = 2,
    pitch = CHUNK / steps;
  const stride = side * steps + 1;
  const farReach = phone ? 24 : 44, // chunks; always even
    farCell = 2,
    farSide = (2 * farReach) / farCell,
    farStride = farSide + 1;

  function ring(count: number, cells: number, fade: boolean) {
    const points = new Float32Array(count * count * 3), colors = new Float32Array(points.length);
    const faces = new Uint32Array(cells * 6);
    const geo = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(points, 3), color = new THREE.BufferAttribute(colors, 3), index = new THREE.BufferAttribute(faces, 1);
    geo.setAttribute("position", position);
    geo.setAttribute("color", color);
    geo.setIndex(index);
    geo.setDrawRange(0, 0);
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, fog: true, flatShading: true });
    if (fade) {
      // The outermost cells dissolve into the haze, also from the raised sanctuary camera.
      const half = farReach * CHUNK;
      material.onBeforeCompile = (shader) => {
        shader.uniforms.surveyHalfWidth = { value: half };
        shader.vertexShader = "varying float surveyEdge; uniform float surveyHalfWidth;\n" + shader.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\n vec2 offset=abs(position.xz-vec2(surveyHalfWidth)); surveyEdge=max(offset.x,offset.y)/surveyHalfWidth;");
        shader.fragmentShader = "varying float surveyEdge;\n" + shader.fragmentShader.replace("#include <fog_fragment>",
          "#include <fog_fragment>\n #ifdef USE_FOG\n gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,smoothstep(.7,1.,surveyEdge));\n #endif");
      };
      material.customProgramCacheKey = () => "far-ground-1";
    }
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, geo, material, position, color, index, faces };
  }
  const near = ring(stride, side * side * steps * steps, false), far = ring(farStride, farSide * farSide, true);
  near.mesh.name = "Distant Gotchiverse terrain";
  far.mesh.name = "Far Gotchiverse terrain";

  /** Height and colour of the coarse surface at a world column. */
  function sample(wx: number, wz: number, drop: number, at: THREE.BufferAttribute, tint: THREE.BufferAttribute, i: number, px: number, pz: number) {
    const c = column(seed, wx, wz, localNorth), water = c.height < SEA_LEVEL, style = styleAt(wx, wz);
    const wood = !water && c.biome === "forest" && c.top !== BLOCK.path;
    const tone = wood ? latticeCanopy(style, wx, wz) : latticeTone(water ? BLOCK.water : c.top, style, wx, wz);
    at.setXYZ(i, px, Math.max(c.height, SEA_LEVEL) + 0.9 + (wood ? 3.2 : 0) - drop, pz);
    tint.setXYZ(i, tone[0], tone[1], tone[2]);
  }

  let oldX = Infinity, oldZ = Infinity, farX = Infinity, farZ = Infinity, seenRevision = -1;
  return {
    update(
      x: number,
      z: number,
      revision: number,
      loaded: (cx: number, cz: number) => boolean,
    ) {
      const cx = Math.floor(x / CHUNK),
        cz = Math.floor(z / CHUNK);
      const changed = cx !== oldX || cz !== oldZ;
      if (!changed && revision === seenRevision) return;
      if (changed) {
        oldX = cx;
        oldZ = cz;
        const terrain = near.mesh;
        terrain.position.set((cx - reach) * CHUNK, 0, (cz - reach) * CHUNK);
        for (let iz = 0; iz < stride; iz++)
          for (let ix = 0; ix < stride; ix++)
            sample(terrain.position.x + ix * pitch, terrain.position.z + iz * pitch, 0, near.position, near.color, iz * stride + ix, ix * pitch, iz * pitch);
        near.position.needsUpdate = near.color.needsUpdate = true;
        // The far ring moves in whole cells and leaves a hole under the near ring.
        const fx = Math.floor(cx / farCell) * farCell, fz = Math.floor(cz / farCell) * farCell;
        if (fx !== farX || fz !== farZ) {
          farX = fx; farZ = fz;
          const land = far.mesh, span = farCell * CHUNK;
          land.position.set((fx - farReach) * CHUNK, 0, (fz - farReach) * CHUNK);
          for (let iz = 0; iz < farStride; iz++)
            for (let ix = 0; ix < farStride; ix++)
              sample(land.position.x + ix * span, land.position.z + iz * span, 1.6, far.position, far.color, iz * farStride + ix, ix * span, iz * span);
          far.position.needsUpdate = far.color.needsUpdate = true;
        }
        let n = 0;
        const hole = reach - farCell - 1; // chunks from the explorer that the near ring surely covers
        for (let tz = 0; tz < farSide; tz++)
          for (let tx = 0; tx < farSide; tx++) {
            const ax = farX - farReach + tx * farCell, az = farZ - farReach + tz * farCell;
            if (ax >= cx - hole && ax + farCell <= cx + hole + 1 && az >= cz - hole && az + farCell <= cz + hole + 1) continue;
            const a = tz * farStride + tx, b = a + 1, c = a + farStride, d = c + 1;
            far.faces[n++] = a; far.faces[n++] = c; far.faces[n++] = b; far.faces[n++] = b; far.faces[n++] = c; far.faces[n++] = d;
          }
        far.index.needsUpdate = true;
        far.geo.setDrawRange(0, n);
      }
      let count = 0;
      const faces = near.faces;
      for (let tz = 0; tz < side; tz++)
        for (let tx = 0; tx < side; tx++) {
          if (loaded(cx - reach + tx, cz - reach + tz)) continue;
          for (let j = 0; j < steps; j++)
            for (let i = 0; i < steps; i++) {
              const a = (tz * steps + j) * stride + tx * steps + i,
                b = a + 1,
                c = a + stride,
                d = c + 1;
              faces[count++] = a;
              faces[count++] = c;
              faces[count++] = b;
              faces[count++] = b;
              faces[count++] = c;
              faces[count++] = d;
            }
        }
      near.index.needsUpdate = true;
      near.geo.setDrawRange(0, count);
      seenRevision = revision;
    },
    dispose() {
      for (const r of [near, far]) { r.mesh.removeFromParent(); r.geo.dispose(); r.material.dispose(); }
    },
  };
}

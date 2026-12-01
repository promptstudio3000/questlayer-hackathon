import * as THREE from "three";
import { wardParcels } from "../../server/layer/citaadel-parcels.mjs";
import { plotFrontage } from "../../server/layer/parcel-frontages.mjs";

type Site = (x: number, z: number, rotation?: number, floor?: number) => void;
type Box = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: number,
  solid?: boolean,
) => void;

export function fenceParcels(site: Site, box: Box) {
  const timber = 0x624754,
    sandstone = 0xe4c8ae,
    copper = 0xce9c61;
  for (const lot of wardParcels) {
    const farm = lot.use === "works",
      home = lot.use === "home",
      { side: front, middle } = plotFrontage(lot);
    site(lot.x, lot.z, 0, 15);
    for (const side of ["north", "east", "south", "west"]) {
      // The two farm waalls are already masonry, with a wide working entrance on each.
      if (farm && (side === "east" || side === "north")) continue;
      const alongX = side === "north" || side === "south";
      const length = alongX ? lot.width : lot.depth,
        edge =
          side === "north" || side === "west"
            ? 0.28
            : (alongX ? lot.depth : lot.width) - 0.28;
      const gate = side === front ? middle : length / 2;
      // Both sides of each house lead back to the public walks.
      const opening = home ? 2.15 : farm ? 3.1 : 2.3;
      // Copper Market sits inside Potter Court. Its east edge opens onto both public market walks.
      const startOfGate =
        lot.id === "potter-court" && side === "east" ? 1 : gate - opening;
      const endOfSecondRail =
        lot.id === "potter-court" && side === "north"
          ? length - 4
          : length - 0.32;
      const spans = [
        [0.32, startOfGate],
        [gate + opening, endOfSecondRail],
      ];
      for (const [a, b] of spans) {
        if (b - a < 0.25) continue;
        const n = Math.max(1, Math.ceil((b - a) / 3.8));
        const place = (
          t: number,
          y: number,
          w: number,
          h: number,
          d: number,
          col: number,
          solid = false,
        ) =>
          box(
            alongX ? t : edge,
            y,
            alongX ? edge : t,
            alongX ? w : d,
            h,
            alongX ? d : w,
            col,
            solid,
          );
        for (let i = 0; i <= n; i++) {
          const t = a + ((b - a) * i) / n;
          place(t, 0.48, 0.31, 0.93, 0.31, timber, true);
          place(t, 1.01, 0.39, 0.15, 0.39, sandstone, true);
          if (i === 0 || i === n) place(t, 1.14, 0.21, 0.12, 0.21, copper);
        }
        place(
          (a + b) / 2,
          0.66,
          b - a,
          0.13,
          0.12,
          home ? 0x8b686b : 0x817486,
          true,
        );
        place(
          (a + b) / 2,
          0.36,
          b - a,
          0.12,
          0.13,
          home ? 0xa47d78 : 0xa198a4,
          true,
        );
      }
    }
  }
}

// A gate sign stays fixed in world space; the nearest labels turn to face the reader.
export function parcelNameplates(scene: THREE.Scene) {
  const plates = wardParcels.map((lot) => {
    const front = plotFrontage(lot),
      canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 112;
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#412e4e";
    g.fillRect(3, 7, 506, 96);
    g.fillStyle = "#eac68b";
    g.fillRect(9, 13, 494, 84);
    g.fillStyle = "#453347";
    g.fillRect(13, 17, 486, 76);
    for (const x of [19, 486]) {
      g.fillStyle = "#ffe4aa";
      g.fillRect(x, 21, 6, 6);
      g.fillRect(x, 82, 6, 6);
    }
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "bold 34px system-ui";
    g.fillStyle = "#fff4dd";
    g.fillText(front.owner, 256, 40, 443);
    g.font = "500 24px system-ui";
    g.fillStyle = "#e8c9e0";
    g.fillText(lot.name, 256, 73, 441);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({
      map,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      toneMapped: false,
    });
    const tag = new THREE.Sprite(material);
    tag.name = "Parcel / " + lot.name;
    tag.scale.set(4.65, 1.02, 1);
    tag.position.set(
      front.x + (front.side === "south" ? 2.55 : 0),
      17.18,
      front.z + (front.side === "south" ? 0 : 2.7),
    );
    scene.add(tag);
    tag.visible = false;
    return { tag, material, map };
  });
  return {
    update(pos: THREE.Vector3) {
      const nearby = plates
        .map((p) => ({
          p,
          d: (p.tag.position.x - pos.x) ** 2 + (p.tag.position.z - pos.z) ** 2,
        }))
        .filter((r) => r.d < 28 ** 2)
        .sort((a, b) => a.d - b.d)
        .slice(0, 3);
      for (const p of plates) p.tag.visible = nearby.some((r) => r.p === p);
    },
    dispose() {
      for (const p of plates) {
        p.tag.removeFromParent();
        p.material.dispose();
        p.map.dispose();
      }
    },
  };
}

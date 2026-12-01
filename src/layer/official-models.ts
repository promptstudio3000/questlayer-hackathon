// Local-only derived art: exact source URLs, byte counts and digests are in
// public/art/gotchiverse-local/sources.json. Starter is a shared preset, not a token.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
export type OfficialAsset =
  "starter" | "great-portal" | "golden-altar" | "lick-soldier" | "lick-speedy"
  // Installations and Aarena decor of the old Gotchiverse (aavegotchi/unity-sdk).
  | "aaltar" | "palm-1" | "palm-2" | "bush" | "column" | "pottery-big" | "pottery-tall" | "pottery-tiny"
  | "statue-mage" | "statue-barb" | "rofl-legend" | "rofl-paampkin" | "rofl-poker"
  // Painted from the Aarena props atlas; the colours are baked into the corners.
  | "cactus" | "cactus-small" | "flower-desert";
const templates = new Map<OfficialAsset, Promise<THREE.Group>>();
function template(id: OfficialAsset) {
  let pending = templates.get(id);
  if (!pending) {
    pending = new GLTFLoader()
      .loadAsync(
        import.meta.env.BASE_URL + "art/gotchiverse-local/" + id + ".glb",
      )
      .then((g) => g.scene);
    templates.set(id, pending);
    pending.catch(() => templates.delete(id));
  }
  return pending;
}
export function officialModel(
  parent: THREE.Group,
  id: OfficialAsset,
  height: number,
  options: {
    floor?: number;
    yaw?: number;
    onReady?: (instance: THREE.Object3D) => void;
  } = {},
) {
  let disposed = false,
    model: THREE.Object3D | undefined;
  const mount = new THREE.Group();
  mount.name = id;
  parent.add(mount);
  void template(id)
    .then((original) => {
      if (disposed) return;
      const clone =
        id === "starter" ? cloneSkeleton(original) : original.clone(true);
      const box = new THREE.Box3().setFromObject(clone, true),
        mid = box.getCenter(new THREE.Vector3()),
        size = box.getSize(new THREE.Vector3());
      if (!Number.isFinite(size.y) || size.y <= 0) return;
      const scale = height / size.y,
        turn = options.yaw ?? 0;
      clone.position.sub(new THREE.Vector3(mid.x, box.min.y, mid.z));
      const fit = new THREE.Group();
      fit.scale.setScalar(scale);
      fit.rotation.y = turn;
      fit.position.y = options.floor ?? 0;
      fit.add(clone);
      mount.add(fit);
      model = clone;
      options.onReady?.(clone);
    })
    .catch(() => {
      /* Keep the existing local fallback while a file is unavailable. */
    });
  return {
    mount,
    dispose() {
      disposed = true;
      mount.removeFromParent();
      // Clones own skeletons. Mesh geometry, materials and their maps are shared by
      // the template and every local/peer instance across expedition transitions.
      if (id === "starter")
        model?.traverse((n) => {
          if (n instanceof THREE.SkinnedMesh) n.skeleton.dispose();
        });
    },
  };
}

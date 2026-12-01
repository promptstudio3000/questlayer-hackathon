import * as THREE from "three";
import {
  clearSurvey,
  hasSurveyReader,
  publishSurvey,
  SURVEY_HEIGHT as H,
  SURVEY_WIDTH as W,
  SURVEY_TILT,
  SURVEY_YAW,
  surveyFrame,
} from "./survey-stream";

export function createSurveyCamera(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  sky: THREE.Group,
  seed: number,
  south: boolean,
) {
  const camera = new THREE.OrthographicCamera(-128, 128, 80, -80, 1, 680);
  const target = new THREE.WebGLRenderTarget(W, H);
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const output = ctx.createImageData(W, H),
    buffer = new Uint8Array(W * H * 4);
  let pending = false,
    closed = false,
    last = -Infinity,
    lastRevision = -1,
    lastX = Infinity,
    lastZ = Infinity;
  const key = seed + "/" + south;
  function take(now: number, pos: THREE.Vector3, revision: number) {
    if (closed || pending || !hasSurveyReader() || now - last < 900) return;
    const f = surveyFrame(pos.x, pos.z, south);
    if (
      f.cx === lastX &&
      f.cz === lastZ &&
      revision === lastRevision &&
      now - last < 4500
    )
      return;
    last = now;
    lastX = f.cx;
    lastZ = f.cz;
    lastRevision = revision;
    const half = f.width / 2;
    camera.left = -half;
    camera.right = half;
    camera.top = (half * H) / W;
    camera.bottom = -camera.top;
    camera.position.set(
      f.cx + 280 * Math.cos(SURVEY_TILT) * Math.sin(SURVEY_YAW),
      15 + 280 * Math.sin(SURVEY_TILT),
      f.cz + 280 * Math.cos(SURVEY_TILT) * Math.cos(SURVEY_YAW),
    );
    camera.lookAt(f.cx, 15, f.cz);
    camera.updateProjectionMatrix();
    const fog = scene.fog instanceof THREE.Fog ? scene.fog : null,
      near = fog?.near ?? 0,
      far = fog?.far ?? 0;
    const hidden: THREE.Object3D[] = [];
    scene.traverseVisible((n) => {
      if (n instanceof THREE.Sprite || n.userData.hideOnSurvey) hidden.push(n);
    });
    const oldSky = sky.visible,
      previous = renderer.getRenderTarget();
    try {
      hidden.forEach((n) => (n.visible = false));
      sky.visible = false;
      if (fog) {
        fog.near = 1400;
        fog.far = 1800;
      }
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(previous);
      if (fog) {
        fog.near = near;
        fog.far = far;
      }
      sky.visible = oldSky;
      hidden.forEach((n) => (n.visible = true));
    }
    pending = true;
    void renderer
      .readRenderTargetPixelsAsync(target, 0, 0, W, H, buffer)
      .then(() => {
        if (closed) return;
        for (let y = 0; y < H; y++)
          output.data.set(
            buffer.subarray((H - 1 - y) * W * 4, (H - y) * W * 4),
            y * W * 4,
          );
        ctx.putImageData(output, 0, 0);
        publishSurvey({ key, image: canvas, frame: f });
      })
      .catch(() => {
        lastRevision = -1;
      })
      .finally(() => {
        pending = false;
        if (closed) target.dispose();
      });
  }
  return {
    take,
    dispose() {
      closed = true;
      clearSurvey(canvas);
      if (!pending) target.dispose();
    },
  };
}

// Materials for the lattice mesher. All five share one clock uniform so water,
// foliage and crystals move together and stop together under reduced motion.
import * as THREE from "three";

export function createLatticeMaterials(time: { value: number }) {
  const opaque = new THREE.MeshLambertMaterial({ vertexColors: true });
  // Crystals, lamps and embers breathe slowly; they are unlit, so they carry the night.
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  glow.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = "varying vec3 vGlowAt;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vGlowAt=position;");
    shader.fragmentShader = "uniform float time; varying vec3 vGlowAt;\n" + shader.fragmentShader.replace("#include <color_fragment>",
      "#include <color_fragment>\n diffuseColor.rgb*=.86+.2*sin(time*1.6+vGlowAt.x*.9+vGlowAt.z*.7+vGlowAt.y*1.3);");
  };
  glow.customProgramCacheKey = () => "lattice-glow-2";
  const clear = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false });
  // Water: a low swell on the vertices and travelling glints on the surface.
  const water = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false });
  water.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = "uniform float time; varying vec3 vWaterAt;\n" + shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\n vWaterAt=position;\n transformed.y+=sin(vWaterAt.x*.55+time*1.5)*.045+cos(vWaterAt.z*.6+time*1.15)*.045;");
    shader.fragmentShader = "uniform float time; varying vec3 vWaterAt;\n" + shader.fragmentShader.replace("#include <color_fragment>",
      `#include <color_fragment>
       vec2 cell=floor(vWaterAt.xz*2.)/2.;
       float swell=sin(cell.x*.8+time*1.2)*sin(cell.y*.7-time*.9);
       float glint=smoothstep(.72,1.,sin(cell.x*1.7+cell.y*2.3+time*1.4)*.5+.5)*smoothstep(.2,.9,swell);
       diffuseColor.rgb=diffuseColor.rgb*(1.+.16*swell)+vec3(.55,.75,.8)*glint*.4;
       diffuseColor.a=min(1.,diffuseColor.a+glint*.2);`);
  };
  water.customProgramCacheKey = () => "lattice-water-2";
  // Tufts and flowers lean with a travelling gust; the root vertices stay put.
  const flora = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  flora.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = "uniform float time; attribute float sway;\n" + shader.vertexShader.replace("#include <begin_vertex>",
      `#include <begin_vertex>
       vec3 floraAt=position;
       float gust=sin(floraAt.x*.33+floraAt.z*.21+time*1.7)+.5*sin(floraAt.x*.9-time*2.6);
       transformed.x+=gust*sway*.24; transformed.z+=cos(floraAt.z*.4+time*1.3)*sway*.16;`);
    // Both sides of a blade face the sky, so the back is never lit from below.
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);");
  };
  flora.customProgramCacheKey = () => "lattice-flora-2";
  return { opaque, glow, clear, water, flora };
}

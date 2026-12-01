// Sky of the two halves. The north lies in permanent Night: no sun ever rises
// there, the land is lit by the Ring that arches over the southern sky, by the
// aurora and by its own crystals. The south lies in permanent Day. A place never
// changes from one to the other. A slow shared breath (a pure function of the
// wall clock) only moves the aurora in the Night and the height of the sun in the
// Day, so two explorers standing together always see the same sky.
import * as THREE from "three";
import { DAY_SECONDS, dayPhase, sunElevation, type SkyHalf } from "../../server/layer/sky-clock.mjs";
export { DAY_SECONDS, dayPhase, sunElevation, type SkyHalf };

type Mote = "pollen" | "spores" | "sand" | "snow" | "embers" | "mist" | "petals" | "sparks";
type Air = { fog: number; weight: number; reach: number; mote: Mote; tint: number };
// fog: colour the horizon leans to; weight: how strongly; reach: fog distance factor.
const AIR: Record<string, Air> = {
  meadow: { fog: 0xcfe0ff, weight: 0.1, reach: 1, mote: "pollen", tint: 0xfff4b0 },
  city: { fog: 0xe6c8ff, weight: 0.3, reach: 1, mote: "pollen", tint: 0xffe9a8 },
  portal: { fog: 0xd9a8ff, weight: 0.45, reach: 0.9, mote: "sparks", tint: 0xd9a8ff },
  forest: { fog: 0x4a6fd6, weight: 0.5, reach: 0.62, mote: "spores", tint: 0x7ffcf0 },
  tree: { fog: 0x7a4fe0, weight: 0.55, reach: 0.6, mote: "spores", tint: 0xd89cff },
  glade: { fog: 0xffb8e8, weight: 0.45, reach: 0.85, mote: "petals", tint: 0xffa6e0 },
  fields: { fog: 0xfff0b0, weight: 0.28, reach: 1, mote: "pollen", tint: 0xffe27a },
  steppe: { fog: 0xf5e6a8, weight: 0.3, reach: 1.05, mote: "pollen", tint: 0xffe9a8 },
  river: { fog: 0xa8f0e0, weight: 0.3, reach: 0.95, mote: "mist", tint: 0xc8fff4 },
  lake: { fog: 0x9fe8ff, weight: 0.35, reach: 0.95, mote: "mist", tint: 0xc8f4ff },
  peak: { fog: 0xe8f0ff, weight: 0.45, reach: 0.9, mote: "snow", tint: 0xffffff },
  pass: { fog: 0xe8f0ff, weight: 0.45, reach: 0.85, mote: "snow", tint: 0xffffff },
  beyond: { fog: 0xb9a8ff, weight: 0.55, reach: 0.7, mote: "snow", tint: 0xd8ccff },
  dune: { fog: 0xffd9a0, weight: 0.42, reach: 1, mote: "sand", tint: 0xffdf9a },
  antenna: { fog: 0xffd9a0, weight: 0.42, reach: 1, mote: "sand", tint: 0xa8f4ff },
  pyramid: { fog: 0xffd08a, weight: 0.45, reach: 1, mote: "sand", tint: 0xffdf9a },
  springs: { fog: 0xffa878, weight: 0.45, reach: 0.8, mote: "embers", tint: 0xffa040 },
  volcano: { fog: 0xff8a5c, weight: 0.5, reach: 0.75, mote: "embers", tint: 0xff7a30 },
  ruins: { fog: 0xc89ad8, weight: 0.4, reach: 0.85, mote: "sparks", tint: 0xff6a5c },
  cliff: { fog: 0xc8e0ff, weight: 0.3, reach: 1.05, mote: "mist", tint: 0xffffff },
  cave: { fog: 0x6a7fd8, weight: 0.45, reach: 0.7, mote: "spores", tint: 0x7fe8ff },
  arena: { fog: 0xffb8a8, weight: 0.3, reach: 0.95, mote: "sparks", tint: 0xffd36e },
  beach: { fog: 0xbff0ff, weight: 0.3, reach: 1.1, mote: "mist", tint: 0xffffff },
  reef: { fog: 0x9ff0f0, weight: 0.35, reach: 1.1, mote: "mist", tint: 0xc8fff4 },
  sea: { fog: 0x9fe0ff, weight: 0.35, reach: 1.1, mote: "mist", tint: 0xffffff },
  wetland: { fog: 0x9fe8d8, weight: 0.4, reach: 0.8, mote: "mist", tint: 0xc8fff4 },
  crag: { fog: 0xffa878, weight: 0.4, reach: 0.85, mote: "embers", tint: 0xffa040 },
  desert: { fog: 0xffd9a0, weight: 0.42, reach: 1, mote: "sand", tint: 0xffdf9a },
  southwood: { fog: 0xffc878, weight: 0.4, reach: 0.75, mote: "spores", tint: 0xffd36e },
};
// velocity (blocks/s), wobble, size, opacity by day, opacity by night.
const MOTES: Record<Mote, { v: [number, number, number]; wobble: number; size: number; day: number; night: number }> = {
  pollen: { v: [0.5, 0.16, 0.2], wobble: 0.7, size: 0.11, day: 0.75, night: 0.95 },
  spores: { v: [0.12, 0.3, -0.08], wobble: 1, size: 0.16, day: 0.85, night: 1 },
  sand: { v: [3.4, -0.05, 1.2], wobble: 0.35, size: 0.09, day: 0.6, night: 0.4 },
  snow: { v: [0.7, -1.5, 0.3], wobble: 0.6, size: 0.13, day: 0.95, night: 0.9 },
  embers: { v: [0.3, 1.5, 0.1], wobble: 0.8, size: 0.12, day: 0.9, night: 1 },
  mist: { v: [0.4, 0.07, 0.3], wobble: 0.5, size: 0.2, day: 0.4, night: 0.6 },
  petals: { v: [0.8, -0.5, 0.4], wobble: 1.1, size: 0.16, day: 0.95, night: 0.9 },
  sparks: { v: [0.1, 0.7, 0.1], wobble: 1.2, size: 0.1, day: 0.8, night: 1 },
};

const C = (h: number) => new THREE.Color(h);
type Key = { zenith: THREE.Color; horizon: THREE.Color; hemiSky: THREE.Color; hemiGround: THREE.Color; hemi: number; sun: THREE.Color; sunPower: number; cloud: THREE.Color };
// night: the northern half under the Ring; day and edge (golden hour): the southern half.
const KEYS: Record<"night" | "edge" | "day", Key> = {
  night: { zenith: C(0x150a52), horizon: C(0x6a44cc), hemiSky: C(0xb9b2ff), hemiGround: C(0x5b46ac), hemi: 1.75, sun: C(0xe4e2ff), sunPower: 1.45, cloud: C(0x7d68d6) },
  edge: { zenith: C(0x4a4fc8), horizon: C(0xff9fb8), hemiSky: C(0xffc4dc), hemiGround: C(0x7a5aa8), hemi: 1.4, sun: C(0xffa25c), sunPower: 1.7, cloud: C(0xffb0c8) },
  day: { zenith: C(0x2f86ff), horizon: C(0xbfe4ff), hemiSky: C(0xdcebff), hemiGround: C(0x9a86d8), hemi: 1.5, sun: C(0xfff3d6), sunPower: 1.85, cloud: C(0xffffff) },
};
const blend = (a: Key, b: Key, t: number, out: Key) => {
  out.zenith.lerpColors(a.zenith, b.zenith, t); out.horizon.lerpColors(a.horizon, b.horizon, t);
  out.hemiSky.lerpColors(a.hemiSky, b.hemiSky, t); out.hemiGround.lerpColors(a.hemiGround, b.hemiGround, t);
  out.sun.lerpColors(a.sun, b.sun, t); out.cloud.lerpColors(a.cloud, b.cloud, t);
  out.hemi = a.hemi + (b.hemi - a.hemi) * t; out.sunPower = a.sunPower + (b.sunPower - a.sunPower) * t;
};

export type AtmosphereOptions = { half: SkyHalf; phone: boolean; reducedMotion: boolean; fogFar: number; styleAt: (x: number, z: number) => string };
// The Ring peaks this high over the horizon, towards the equator.
const RING_PEAK = (25 * Math.PI) / 180;

export function createAtmosphere(scene: THREE.Scene, skyGroup: THREE.Group, options: AtmosphereOptions) {
  const { phone, fogFar } = options, nightHalf = options.half === "night";
  const fog = new THREE.Fog(0xbfe4ff, fogFar * 0.3, fogFar);
  scene.fog = fog;
  scene.background = fog.color;
  const hemi = new THREE.HemisphereLight(0xdcebff, 0x8a70c8, 2);
  const sun = new THREE.DirectionalLight(0xfff3d6, 2.3);
  scene.add(hemi, sun, sun.target);
  const sunDir = new THREE.Vector3(0.4, 0.8, 0.3), lightDir = new THREE.Vector3(0.4, 0.8, 0.3);
  // In the Night the Ring is the light: it stands still over the southern sky.
  const ringLight = new THREE.Vector3(0.34, 0.66, 0.67).normalize();
  const uniforms = {
    time: { value: 0 },
    horizonTint: { value: fog.color },
    zenithTint: { value: new THREE.Color(0x2f86ff) },
    sunDir: { value: sunDir },
    sunTint: { value: new THREE.Color(0xfff3d6) },
    night: { value: nightHalf ? 1 : 0 },
    twilight: { value: 0 },
    // The equator lies south of the Night half (+z) and north of the Day half (-z).
    ringAxis: { value: new THREE.Vector3(0, Math.cos(RING_PEAK), nightHalf ? -Math.sin(RING_PEAK) : Math.sin(RING_PEAK)) },
    ringGlow: { value: nightHalf ? 1 : 0.3 },
    aurora: { value: 1 },
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms,
    vertexShader: `varying vec3 bearing;
      void main(){bearing=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 bearing; uniform vec3 horizonTint; uniform vec3 zenithTint; uniform vec3 sunDir; uniform vec3 sunTint;
      uniform vec3 ringAxis; uniform float ringGlow; uniform float aurora;
      uniform float night; uniform float twilight; uniform float time;
      float band(vec3 d,float f,float s){return sin(d.x*f+time*s+sin(d.z*f*.7-time*s*.6)*1.7);}
      void main(){
        vec3 dir=normalize(bearing);
        float h=smoothstep(-.02,.72,dir.y);
        vec3 sky=mix(horizonTint,zenithTint,pow(h,.72));
        float toSun=max(0.,dot(dir,sunDir));
        // Day half: a warm rim under a low sun, and the sun itself.
        sky+=twilight*pow(toSun,3.)*exp(-7.*abs(dir.y-.03))*vec3(.62,.24,.08)*(1.-night);
        sky+=sunTint*(smoothstep(.9991,.9996,toSun)*1.4+pow(toSun,90.)*.34+pow(toSun,9.)*.09)*(1.-night);
        // Aurora: slow curtains of mint and magenta high in the night sky.
        float lift=smoothstep(.12,.5,dir.y)*smoothstep(1.,.62,dir.y);
        float a=pow(.5+.5*band(dir,5.,.11),3.)*lift, b=pow(.5+.5*band(dir.zyx,7.,-.08),4.)*lift;
        sky+=night*aurora*(a*vec3(.10,.62,.44)+b*vec3(.58,.16,.62))*.55;
        // The Ring: a banded arc from horizon to horizon, with the lights of its town on the rim.
        float u=dot(dir,ringAxis)/.1, rise=smoothstep(-.01,.14,dir.y);
        float inside=1.-smoothstep(.8,1.,abs(u));
        float bands=(.56+.26*sin(u*8.+.6)+.18*sin(u*29.+1.3))*smoothstep(.0,.07,abs(u+.3))*smoothstep(.0,.035,abs(u-.44));
        vec3 pearl=mix(vec3(.74,.68,1.),vec3(1.,.9,.8),.5+.5*u);
        sky+=pearl*inside*bands*rise*ringGlow*.7;
        sky+=vec3(.5,.42,.9)*(1.-smoothstep(.0,2.6,abs(u)))*rise*ringGlow*.16*night;
        float along=atan(dir.x,dot(dir,cross(ringAxis,vec3(1.,0.,0.))))*140., cell=floor(along);
        float lamp=step(.86,fract(sin(cell*91.7)*43758.5453))*(1.-smoothstep(.0,.07,abs(u-.68)))*(1.-smoothstep(.0,.42,abs(fract(along)-.5)));
        sky+=vec3(1.,.8,.46)*lamp*rise*night*(.75+.25*sin(time*1.7+cell));
        gl_FragColor=vec4(sky,1.);
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = -100; dome.frustumCulled = false;
  skyGroup.add(dome);

  // Stars belong to the Night half only.
  const starCount = phone ? 700 : 1500, starAt = new Float32Array(starCount * 3);
  let seed = 0x9e3779b9;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < starCount; i++) {
    const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    starAt.set([Math.cos(a) * r * 600, Math.abs(u) * 600 - 30, Math.sin(a) * r * 600], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starAt, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, transparent: true, opacity: 0, depthWrite: false, depthTest: false, sizeAttenuation: false, fog: false });
  const stars = new THREE.Points(starGeo, starMat); stars.renderOrder = -99; stars.frustumCulled = false;
  stars.visible = nightHalf; starMat.opacity = 0.9;
  skyGroup.add(stars);

  // Clouds: a few low-poly shapes, instanced, drifting with the wind and wrapping round the explorer.
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, transparent: true, opacity: 0.93, fog: true, emissive: 0x554466 });
  const cloudShapes: THREE.BufferGeometry[] = [];
  for (let s = 0; s < 3; s++) {
    const pos: number[] = [];
    const puffs = 4 + s;
    for (let i = 0; i < puffs; i++) {
      const g = new THREE.IcosahedronGeometry(1, 0).toNonIndexed();
      const w = 9 + rnd() * 9, hgt = 3.4 + rnd() * 2.6, ox = (i - (puffs - 1) / 2) * 9 + rnd() * 4, oy = rnd() * 1.6, oz = (rnd() - 0.5) * 9;
      const p = g.getAttribute("position");
      for (let k = 0; k < p.count; k++) pos.push(p.getX(k) * w + ox, Math.max(-0.35, p.getY(k)) * hgt + oy, p.getZ(k) * w * 0.72 + oz);
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    cloudShapes.push(geo);
  }
  const CLOUD_SPAN = 1100, perShape = phone ? 5 : 9;
  const clouds = cloudShapes.map((geo) => { const m = new THREE.InstancedMesh(geo, cloudMat, perShape); m.frustumCulled = false; scene.add(m); return m; });
  const cloudSeeds = clouds.map(() => Array.from({ length: perShape }, () => ({ x: rnd() * CLOUD_SPAN, z: rnd() * CLOUD_SPAN, y: 82 + rnd() * 52, s: 1 + rnd() * 1.5, r: rnd() * Math.PI })));
  const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), scale = new THREE.Vector3(), place = new THREE.Vector3();

  // Motes: pollen, spores, embers, snow… one point cloud that wraps inside a box round the camera.
  const moteCount = phone ? 150 : 380, moteSeed = new Float32Array(moteCount * 3), motePhase = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) { moteSeed.set([rnd(), rnd(), rnd()], i * 3); motePhase[i] = rnd() * 6.283; }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(moteSeed, 3));
  moteGeo.setAttribute("phase", new THREE.BufferAttribute(motePhase, 1));
  const moteUniforms = {
    time: uniforms.time, centre: { value: new THREE.Vector3() }, drift: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(46, 22, 46) },
    tint: { value: new THREE.Color(0xfff4b0) }, size: { value: 0.12 }, wobble: { value: 0.7 }, strength: { value: 0.8 }, pixels: { value: 600 },
  };
  const motes = new THREE.Points(moteGeo, new THREE.ShaderMaterial({
    uniforms: moteUniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute float phase; uniform float time; uniform vec3 centre; uniform vec3 drift; uniform vec3 box; uniform float size; uniform float wobble; uniform float pixels;
      varying float glow;
      void main(){
        vec3 sway=vec3(sin(time*.7+phase),sin(time*.5+phase*1.7)*.6,cos(time*.6+phase*1.3))*wobble;
        vec3 p=mod(position*box+drift+sway-centre+box*.5,box)-box*.5;
        float edge=max(abs(p.x)/box.x,max(abs(p.y)/box.y,abs(p.z)/box.z))*2.;
        glow=(1.-smoothstep(.72,1.,edge))*(.55+.45*sin(time*1.9+phase*3.));
        vec4 mv=viewMatrix*vec4(p+centre,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(size*pixels/max(.6,-mv.z),1.,22.);
      }`,
    fragmentShader: `uniform vec3 tint; uniform float strength; varying float glow;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        float a=(1.-smoothstep(.25,1.,r))*glow*strength;
        if(a<.02)discard;
        gl_FragColor=vec4(tint,a);
        #include <colorspace_fragment>
      }`,
  }));
  motes.frustumCulled = false; motes.renderOrder = 3;
  if (!options.reducedMotion) scene.add(motes);

  const now: Key = { zenith: C(0), horizon: C(0), hemiSky: C(0), hemiGround: C(0), hemi: 2, sun: C(0), sunPower: 2, cloud: C(0) };
  const air = { fog: C(0xcfe0ff), weight: 0.1, reach: 1, tint: C(0xfff4b0), v: new THREE.Vector3(0.5, 0.16, 0.2), size: 0.11, wobble: 0.7, day: 0.75, night: 0.95 };
  const wantFog = C(0), wantTint = C(0), wantV = new THREE.Vector3();
  let forced: number | null = null, phase = dayPhase(), lastShadow = -1, first = true, lastT = 0;
  const state = { phase, half: options.half, daylight: nightHalf ? 0 : 1, night: nightHalf ? 1 : 0, style: "meadow", lightDir, shadowDirty: true };

  function update(t: number, dt: number, pos: THREE.Vector3, camera: THREE.Camera, viewportHeight: number) {
    phase = forced ?? dayPhase();
    uniforms.time.value = options.reducedMotion ? 0 : t;
    const breath = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2), night = nightHalf ? 1 : 0;
    let golden = 0;
    if (nightHalf) {
      now.zenith.copy(KEYS.night.zenith); now.horizon.copy(KEYS.night.horizon); now.hemiSky.copy(KEYS.night.hemiSky); now.hemiGround.copy(KEYS.night.hemiGround);
      now.sun.copy(KEYS.night.sun); now.cloud.copy(KEYS.night.cloud); now.hemi = KEYS.night.hemi; now.sunPower = KEYS.night.sunPower * (0.94 + 0.12 * breath);
      lightDir.copy(ringLight);
      uniforms.aurora.value = 0.5 + 0.75 * breath;
    } else {
      // The sun circles the sky between morning, noon and the golden hour and never sets.
      const elev = sunElevation(phase), azimuth = phase * Math.PI * 2 + 0.6, cosE = Math.sqrt(Math.max(0, 1 - elev * elev));
      sunDir.set(Math.cos(azimuth) * cosE, elev, Math.sin(azimuth) * cosE).normalize();
      golden = 1 - THREE.MathUtils.smoothstep(elev, 0.3, 0.6);
      blend(KEYS.day, KEYS.edge, golden * 0.5, now);
      lightDir.copy(sunDir);
    }
    // Regional air eases in over a few seconds when a border is crossed.
    const style = options.styleAt(pos.x, pos.z), a = AIR[style] ?? AIR.meadow, m = MOTES[a.mote];
    const k = first ? 1 : Math.min(1, dt * 0.55); first = false;
    wantFog.set(a.fog); wantTint.set(a.tint); wantV.set(m.v[0], m.v[1], m.v[2]);
    air.fog.lerp(wantFog, k); air.tint.lerp(wantTint, k); air.v.lerp(wantV, k);
    air.weight += (a.weight - air.weight) * k; air.reach += (a.reach - air.reach) * k;
    air.size += (m.size - air.size) * k; air.wobble += (m.wobble - air.wobble) * k; air.day += (m.day - air.day) * k; air.night += (m.night - air.night) * k;
    // By day the region tints the haze; in the Night its colour glows inside the violet dark.
    if (nightHalf) fog.color.copy(wantFog.copy(air.fog).multiplyScalar(0.5)).lerp(now.horizon, 1 - air.weight * 0.85);
    else fog.color.copy(now.horizon).lerp(air.fog, air.weight);
    fog.far = fogFar * air.reach; fog.near = fog.far * 0.26;
    uniforms.zenithTint.value.copy(now.zenith).lerp(air.fog, air.weight * 0.2 * (1 - night));
    uniforms.sunTint.value.copy(now.sun); uniforms.twilight.value = golden * 0.6;
    hemi.color.copy(now.hemiSky).lerp(air.fog, air.weight * 0.3); hemi.groundColor.copy(now.hemiGround); hemi.intensity = now.hemi;
    sun.color.copy(now.sun); sun.intensity = now.sunPower;
    cloudMat.color.copy(now.cloud); cloudMat.emissive.copy(now.cloud).multiplyScalar(nightHalf ? 0.2 : 0.3);
    // Clouds drift east and wrap inside a square that follows the explorer.
    const wind = options.reducedMotion ? 0 : t * 2.4;
    clouds.forEach((mesh, s) => {
      cloudSeeds[s].forEach((c, i) => {
        const x = ((((c.x + wind * (0.7 + 0.2 * s) - pos.x) % CLOUD_SPAN) + CLOUD_SPAN) % CLOUD_SPAN) - CLOUD_SPAN / 2;
        const z = ((((c.z + wind * 0.22 - pos.z) % CLOUD_SPAN) + CLOUD_SPAN) % CLOUD_SPAN) - CLOUD_SPAN / 2;
        const edge = Math.max(Math.abs(x), Math.abs(z)) / (CLOUD_SPAN / 2), grow = c.s * (1 - THREE.MathUtils.smoothstep(edge, 0.8, 1));
        place.set(pos.x + x, c.y, pos.z + z); quat.setFromAxisAngle(up, c.r); scale.set(grow, grow, grow);
        mesh.setMatrixAt(i, matrix.compose(place, quat, scale));
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
    moteUniforms.centre.value.copy(camera.position);
    if (!options.reducedMotion) moteUniforms.drift.value.addScaledVector(air.v, Math.min(0.1, Math.max(0, t - lastT)));
    lastT = t;
    moteUniforms.tint.value.copy(air.tint); moteUniforms.size.value = air.size; moteUniforms.wobble.value = air.wobble;
    moteUniforms.strength.value = nightHalf ? air.night : air.day; moteUniforms.pixels.value = viewportHeight * 0.9;
    state.phase = phase; state.style = style;
    // The shadow map follows the light in small steps; under the Ring it never moves.
    const stamp = nightHalf ? 0 : Math.round(phase * 600);
    state.shadowDirty = stamp !== lastShadow; lastShadow = stamp;
    return state;
  }
  return {
    sun, hemi, uniforms, state, update,
    /** QA and photo mode: pin the breath of the sky to a phase, or null to follow the shared clock. */
    setPhase(value: number | null) { forced = value === null ? null : ((value % 1) + 1) % 1; first = true; },
    dispose() {
      scene.remove(hemi, sun, sun.target, motes, ...clouds);
      skyGroup.remove(dome, stars);
      [dome.geometry, starGeo, moteGeo, ...cloudShapes].forEach((g) => g.dispose());
      [dome.material as THREE.Material, starMat, cloudMat, motes.material as THREE.Material].forEach((m) => m.dispose());
      clouds.forEach((c) => c.dispose());
    },
  };
}
export type Atmosphere = ReturnType<typeof createAtmosphere>;

import { plotFrontage } from "../../server/layer/parcel-frontages.mjs";
import { wardParcels } from "../../server/layer/citaadel-parcels.mjs";
import { fieldText as ft } from "./field-text";
import { fieldRoute } from "./field-route";
import { tr } from "../i18n";
import { useEffect, useRef } from "react";
import {
  Anchor, ArrowBendUpRight, Diamond, FlagPennant, House, Lighthouse, Storefront, Sword, Tent, TreasureChest,
} from "@phosphor-icons/react";
import { BLOCK, SEA_LEVEL, column } from "./world";
import { fieldSites } from "../../server/layer/gotchiverse-world.mjs";
import { expeditionBlock, inExpeditionRegion, MINES } from "../../server/layer/expedition-world.mjs";
import type { Waypoint } from "./WorldAtlas";

const size = 160;
const blocksAcross = 144;
const blocksPerPixel = 2;
const tileBlocks = 32;
const tilePixels = tileBlocks / blocksPerPixel;
const icons: Record<string, typeof House> = {
  home: House, dock: Anchor, camp: Tent, market: Storefront, guardian: Sword, chest: TreasureChest, signal: Lighthouse,
};

// Deliberately stronger boundaries and darker water than the lit Three materials.
// Trail and harbour decking each have a separate ink from sand and the city paving.
const inks: Record<number, number> = {
  [BLOCK.grass]: 0x98b984, [BLOCK.forest]: 0x497e69, [BLOCK.moss]: 0x739071,
  [BLOCK.sand]: 0xdac290, [BLOCK.ochre]: 0xd5ac6d, [BLOCK.harvest]: 0xb0ac68,
  [BLOCK.stone]: 0x988b95, [BLOCK.shale]: 0xab8fab, [BLOCK.basalt]: 0x736c85,
  [BLOCK.rampart]: 0x866c99, [BLOCK.snow]: 0xe6e2e5, [BLOCK.ember]: 0xec9061,
  [BLOCK.marsh]: 0x739e95, [BLOCK.mud]: 0x778c82, [BLOCK.water]: 0x6098ae,
  [BLOCK.coral]: 0xcb979a, [BLOCK.bloom]: 0xbd91bf, [BLOCK.crystal]: 0x84c8c4,
  [BLOCK.path]: 0xe6cfaa, [BLOCK.plank]: 0xbd926c, [BLOCK.brick]: 0x9e8896,
  [BLOCK.wood]: 0x977558, [BLOCK.leaves]: 0x668a70, [BLOCK.lantern]: 0xf3cf80,
  [BLOCK.glass]: 0xa3c4ca, [BLOCK.cactus]: 0x659876, [BLOCK.dirt]: 0x9d8e7a, [BLOCK.loam]: 0xb09c7d,
};

function surface(seed: number, x: number, z: number, localNorth:boolean) {
  const col = column(seed, x, z,localNorth);
  if (inExpeditionRegion(x, z)) {
    // Both excavation sites are physical even on the minimap. The protected
    // expedition floor also carries routes that override ordinary plot grass.
    const mine = MINES.find(m => Math.max(Math.abs(x - m.x), Math.abs(z - m.z)) <= m.radius);
    if (mine) {
      for (let y = 25; y >= 14; y--) {
        const block = expeditionBlock(seed, x, y, z,localNorth);
        if (block !== undefined && block !== BLOCK.air) return { block, height: y };
      }
    }
    return { block: expeditionBlock(seed, x, 14, z,localNorth) ?? col.top, height: 14 };
  }
  return { block: col.height < SEA_LEVEL ? BLOCK.water : col.top, height: col.height };
}

// Quantized immutable chart tiles are reused between the HUD and the larger
// local atlas. A camera pan recomputes just the strip entering the viewport.
const tiles = new Map<string, HTMLCanvasElement>();
function chartTile(seed: number, tx: number, tz: number,localNorth:boolean) {
  const key = (localNorth?"N/":"S/") + seed + "/" + tx + "/" + tz;
  const cached = tiles.get(key);
  if (cached) {
    tiles.delete(key);
    tiles.set(key, cached);
    return cached;
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = tilePixels;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const pixels = ctx.createImageData(tilePixels, tilePixels);
  const stride = tilePixels + 1;
  const samples = [];
  for (let v = -1; v < tilePixels; v++) {
    for (let u = -1; u < tilePixels; u++) {
      samples.push(surface(seed, tx * tileBlocks + u * blocksPerPixel, tz * tileBlocks + v * blocksPerPixel,localNorth));
    }
  }
  const isRoad = (b: number) => b === BLOCK.path || b === BLOCK.plank;
  for (let v = 0; v < tilePixels; v++) {
    for (let u = 0; u < tilePixels; u++) {
      const k = (v + 1) * stride + u + 1;
      const here = samples[k], west = samples[k - 1], north = samples[k - stride];
      const ink = inks[here.block] ?? 0x939895;
      let shade = 1 + Math.max(-0.22, Math.min(0.16, (here.height - (west.height + north.height) * 0.5) * 0.06));
      if (isRoad(here.block)) {
        if (!isRoad(west.block) || !isRoad(north.block)) shade = 0.8;
        else if (here.block === BLOCK.plank && v % 2 === 0) shade = 0.9;
      } else if (here.block === BLOCK.water) {
        shade = 0.82 + Math.max(0, Math.min(0.19, (here.height - 3) * 0.024));
        if (west.block !== BLOCK.water || north.block !== BLOCK.water) shade = 1.24;
      } else if (here.height > 18 && (Math.floor(west.height / 5) !== Math.floor(here.height / 5))) shade *= 0.83;
      const i = (v * tilePixels + u) * 4;
      pixels.data[i] = (ink >>> 16) * shade;
      pixels.data[i + 1] = ((ink >>> 8) & 255) * shade;
      pixels.data[i + 2] = (ink & 255) * shade;
      pixels.data[i + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  if (tiles.size >= 180) tiles.delete(tiles.keys().next().value!);
  tiles.set(key, canvas);
  return canvas;
}

// Surveyed roof centres and axes of the walk-in district. Interactable
// locations are projected separately from the live fieldSites contract below.
const buildings = [
  [6,-17,6,6], [18,-20,7,6], [29,-14,6,6], [38,-4,6,6], [-12,-17,7,6], [-23,-17,6,6],
  [-37,-17,6,6], [24,11,6,6], [25,25,6,7], [-10,24,6,6], [-10,37,6,7], [24,41,6,6],
  [-24,10,6,6], [32,43,6,6], [-34,29,6,6], [-8,95,6,6], [12,-30,5,5], [-36,-27,5,5],
  [-20,-29,17,2], [27,-29,17,2], [-11,65,27,2], [32,65,19,2], [31,98,5,5],
];
type Props = {
  x: number; z: number; heading: number; seed: number; south: boolean;
  target: Waypoint | null; centerX?: number; centerZ?: number; selectedLot?: string;
};
export function FieldMinimap({x,z,heading,seed,south,target,centerX=x,centerZ=z,selectedLot}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cx = Math.round(centerX / 4) * 4, cz = Math.round(centerZ / 4) * 4;
  const left = cx - blocksAcross / 2, top = cz - blocksAcross / 2;
  const scale = size / blocksAcross;
  const project = (xx: number, zz: number) => [(xx - left) * scale, (zz - top) * scale];
  const inView = (px: number, py: number, margin = 0) =>
    px >= -margin && px <= size + margin && py >= -margin && py <= size + margin;

  useEffect(() => {
    const c = canvas.current?.getContext("2d");
    if (!c) return;
    c.imageSmoothingEnabled = false;
    for (let tz = Math.floor(top / tileBlocks); tz <= Math.floor((top + blocksAcross) / tileBlocks); tz++) {
      for (let tx = Math.floor(left / tileBlocks); tx <= Math.floor((left + blocksAcross) / tileBlocks); tx++) {
        c.drawImage(chartTile(seed, tx, tz,!south), 0, 0, tilePixels, tilePixels,
          (tx * tileBlocks - left) * scale, (tz * tileBlocks - top) * scale,
          tileBlocks * scale + 0.45, tileBlocks * scale + 0.45);
      }
    }
    if (south) return;
    for (const [xx, zz, width, depth] of buildings) {
      const ax = (xx - left - width / 2) * scale, az = (zz - top - depth / 2) * scale;
      c.fillStyle = "#594d60";
      c.fillRect(ax, az, width * scale, depth * scale);
      c.fillStyle = depth > 2 ? "#a7899a" : "#b1a2ac";
      c.fillRect(ax + 0.8, az + 0.8, width * scale - 1.7, depth * scale - 1.7);
      if (depth > 2) {
        c.fillStyle = "#dcc1ae";
        c.fillRect(ax + 1, az + 1, width * scale - 2, 1);
      }
    }
  }, [left, top, scale, seed, south]);

  const [px, pz] = project(x, z);
  const route = target ? fieldRoute({x,z}, target, south).map(p => project(p.x,p.z)) : [];
  const dest = target ? project(target.x,target.z) : null;
  const meVisible = inView(px, pz, 6);
  const turn = route.length > 1 ? route[0] : null;
  let flag = dest;
  if (dest && !inView(dest[0], dest[1], -10)) {
    const dx = dest[0] - size / 2, dz = dest[1] - size / 2;
    const ratio = (size / 2 - 10) / Math.max(Math.abs(dx), Math.abs(dz));
    flag = [size / 2 + dx * ratio, size / 2 + dz * ratio];
  }
  return <div style={{position:"relative",width:"100%",aspectRatio:"1"}}>
    <canvas width={size} height={size} ref={canvas} aria-hidden style={{width:"100%",height:"100%",imageRendering:"pixelated",display:"block",borderRadius:8}}/>
    <svg viewBox="0 0 160 160" className="ml-minimap" style={{position:"absolute",inset:0}} role="img"
      aria-label={ft("Local terrain")+(target?" · "+ft(target.name):"")}>
      {!south && wardParcels.map(lot=>{
        const [a,b]=project(lot.x,lot.z), [right,bottom]=project(lot.x+lot.width,lot.z+lot.depth);
        return <rect key={lot.id} x={a} y={b} width={right-a} height={bottom-b} fill={lot.use==="works"?"#bb8542":"#704d7d"} fillOpacity={lot.id===selectedLot?".45":".20"} stroke={lot.id===selectedLot?"#402351":"#514159"} strokeWidth={lot.id===selectedLot?2.4:.85}><title>{lot.name} · {lot.width} × {lot.depth}</title></rect>;
      })}
      {fieldSites(seed,south).map(p=>{
        const Icon=icons[p.id], [a,b]=project(p.x,p.z);
        if(!Icon || !inView(a,b,5)) return null;
        return <g key={p.id}><title>{p.name}</title><circle cx={a} cy={b} r={5.5} fill="#322a42"/>
          <Icon x={a-4.7} y={b-4.7} size={9.4} color="#fff3d7" weight="bold"/></g>;
      })}
      {!south && MINES.map(m=>{
        const [a,b]=project(m.entranceX,m.entranceZ);
        return inView(a,b,5) && <Diamond key={m.id} x={a-5} y={b-5} size={10} color="#16445a" fill="#b1eff2" weight="duotone"/>;
      })}
      {dest && flag && <>
        {meVisible && <path d={`M${px} ${pz} ${route.map(([a,b]) => `L${a} ${b}`).join(" ")}`} fill="none" stroke="#493942" strokeWidth="2.1" strokeDasharray="2.3 4" opacity=".8"/>}
        {turn && inView(turn[0],turn[1],-5) && Math.hypot(turn[0]-flag[0],turn[1]-flag[1])>7 && <g><rect x={turn[0]-4.5} y={turn[1]-4.5} width="9" height="9" rx="2" fill="#284a51"/><ArrowBendUpRight x={turn[0]-4} y={turn[1]-4} size={8} color="#e0fff2" weight="bold"/></g>}
        <FlagPennant x={flag[0]-6} y={flag[1]-10} size={16} color="#402842" fill="#ffdf7e" weight="duotone"/>
      </>}
      {meVisible && <path d="M0 -7 L5 5 L0 3 L-5 5Z" transform={`translate(${px} ${pz}) rotate(${-heading*180/Math.PI})`} fill="#fff9ed" stroke="#34243d" strokeWidth="1.8"/>}
      <g fill="#fff9ef" stroke="#372b3a" strokeWidth="2.5" paintOrder="stroke">
        <text x="6" y="14" fontSize="11" fontWeight="bold">N</text>
        <path d={`M6 148v3h${16*scale}v-3`} fill="none" stroke="#433644" strokeWidth="3"/>
        <path d={`M6 148v3h${16*scale}v-3`} fill="none" stroke="#fff9ef" strokeWidth="1"/>
        <text x="28" y="153" fontSize="7.5" fontWeight="bold">{tr("{0} blocks",{0:16})}</text>
      </g>
    </svg>
  </div>;
}

export function DistrictPlots({selected,onSelect,onTrackFarm}:{onTrackFarm:()=>void;selected:string;onSelect:(id:string,x:number,z:number)=>void}) {
  return <div className="gv-district-plots"><label htmlFor="gv-district-lot"><span><House aria-hidden="true"/>{ft("Lantern Ward parcels")}</span></label>
    <select id="gv-district-lot" value={selected} onChange={e=>{
      const lot=wardParcels.find(p=>p.id===e.target.value);
      if(lot)onSelect(lot.id,lot.x+lot.width/2,lot.z+lot.depth/2);
    }}>
      <option disabled value="">{ft("Choose a parcel")}</option>
      {wardParcels.map(lot=><option key={lot.id} value={lot.id}>{lot.name} · {lot.width} × {lot.depth} · {plotFrontage(lot).owner}</option>)}
    </select>{selected&&<small>{ft("Local plot holder")} · {plotFrontage(wardParcels.find(p=>p.id===selected)!).owner}</small>}{selected==="pump-estate"&&<button className="secondary-button" onClick={onTrackFarm}><FlagPennant/>{ft("Track the works gate")}</button>}</div>;
}

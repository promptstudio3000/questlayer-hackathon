import { Binoculars, Circle, Compass, DoorOpen, Moon, StarFour, SunHorizon } from "@phosphor-icons/react";
import { altarDesk, altarGate, courtGate, atAltarStop, type AltarStop } from "../../server/layer/great-altar.mjs";
import { fieldText as ft } from "./field-text";
type Position={x:number;y:number;z:number};
export type ShrineSave={altar:{lit:boolean;position:Position|null}};

export function GreatAltar({position,lit,busy,note,act,track,overlook}:{
  position:Position;lit:boolean;busy:boolean;note:string;
  act:(action:"altar-light"|"altar-cross",payload:Record<string,string>)=>void;
  track:(place:AltarStop)=>void;overlook:()=>void
}){
  const inCourt=atAltarStop(position,courtGate), inArch=atAltarStop(position,altarGate);
  const atStone=atAltarStop(position,altarDesk), atSanctuary=Math.hypot(position.x-altarDesk.x,position.z-altarDesk.z)<128;
  return <section className="gv-altar-panel">
    <header><SunHorizon weight="duotone" size={32}/><div><small>{ft("The Citaadel")}</small><h2>{ft(atStone?"The offering stone":inCourt?courtGate.name:inArch?altarGate.name:altarDesk.name)}</h2></div></header>
    <p>{ft(atStone ? lit?"Your lantern shines in the crown.":"A brass seal has lost its light. Match the outline cast above the offering stone."
      : inArch?"The colonnade opens onto the offering stone. The arch behind you leads home."
      : inCourt?"Step through the old arch to the heart of the Citaadel. The same arch brings you home."
      : atSanctuary?"Follow the gold inlay to the offering stone.":"The Great Altar rises over the centre of the Citaadel. Reach it by the north road or through Lantern Arch.")}</p>
    <div className="gv-altar-actions">
      {atStone&&!lit&&([["sun",SunHorizon,"Sun"],["crescent",Moon,"Crescent"],["star",StarFour,"Star"]] as const).map(([sigil,Icon,label])=><button key={sigil} disabled={busy} className="secondary-button" onClick={()=>act("altar-light",{sigil})}><Icon size={21}/>{ft(label)}</button>)}
      {(inCourt||inArch)&&<button disabled={busy} className={inCourt?"primary-button":"secondary-button"} onClick={()=>act("altar-cross",{from:inCourt?courtGate.id:altarGate.id})}><DoorOpen/>{ft(inCourt?"Cross to the Great Altar":"Return to Lantern Court")}</button>}
      {!(inCourt||inArch||atStone||atSanctuary)&&<button className="primary-button" onClick={()=>track(courtGate)}><DoorOpen/>{ft("Find Lantern Arch")}</button>}
      {!atStone&&<button className={atSanctuary?"primary-button":"secondary-button"} onClick={()=>track(altarDesk)}><Compass/>{ft(atSanctuary?"Find the offering stone":"Walk the north road")}</button>}
      {atSanctuary&&<button className="secondary-button" onClick={overlook}><Binoculars/>{ft("View the crown")}</button>}
      {atSanctuary&&!inArch&&<button className="secondary-button" onClick={()=>track(altarGate)}><DoorOpen/>{ft("Find the return arch")}</button>}
    </div>
    {!atStone&&lit&&<small><Circle weight="fill"/>{ft("Your lantern shines in the crown.")}</small>}
    <p role="status" aria-live="polite">{note&&ft(note)}</p>
  </section>;
}

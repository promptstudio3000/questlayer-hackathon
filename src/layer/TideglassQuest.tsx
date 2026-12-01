import { Binoculars, CheckCircle, Compass, Drop, Engine, Pipe, Wrench } from "@phosphor-icons/react";
import { farmGate } from "../../server/layer/tideglass.mjs";
import type { RegionalSite, RegionalState } from "./RegionalTrials";
import type { FieldSite } from "./GotchiverseField";
import { fieldText as ft } from "./field-text";
import "./tideglass.css";

export type FarmProgress = {started:boolean;done:boolean;seen:string[]};

export function FarmOffer({progress,open}:{progress:FarmProgress;open:()=>void}) {
  return <button className="secondary-button gv-farm-offer" onClick={open}>
    {progress.done?<CheckCircle weight="duotone"/>:<Drop weight="duotone"/>}
    <span><b>{ft("The empty reservoir")}</b><small>{ft(progress.done?"All four reservoirs are holding.":"Tideglass Works")}</small></span>
  </button>;
}

export function FarmDetail({state,site,track,run}:{state:RegionalState;site:RegionalSite;track:(s:FieldSite)=>void;run:(cmd:string,payload?:Record<string,unknown>)=>void}){
  const f=state.farm;
  const gate=site.id===farmGate.id;
  const seen=f.seen.includes(site.id);
  const lines=state.sites.filter(s=>s.kind==="pipe");
  const isFault=site.id==="tideglass-fomo";
  const observe=(id:string)=>window.dispatchEvent(new CustomEvent("gotchiverse:open",{detail:{id}}));
  const repair=(choice:string)=>run("regional-tideglass-repair",{site:site.id,choice});
  return <article className="gv-trial-detail gv-farm-detail">
    <header><Drop size={30} weight="duotone"/><div><small>{ft("Tideglass Works")}</small><h2>{ft(gate?"The empty reservoir":site.name)}</h2></div></header>
    {f.done && <p className="gv-farm-success"><CheckCircle/>{ft("All four reservoirs are holding.")}</p>}
    {gate ? <>
      {!f.done && <p>{ft("Three tanks filled before dawn. Walk the four lines and find where the fourth load went.")}</p>}
      {!site.near && !f.started && <button className="primary-button" onClick={()=>track(site)}><Compass/>{ft("Track the works gate")}</button>}
      {site.near && !f.started && <button className="primary-button" onClick={()=>run("regional-tideglass-start")}><Wrench/>{ft("Take the shift")}</button>}
      {f.started && !f.done && <p>{ft("Compare the pistons, pipe joints and floats. Select a joint in the yard to examine it.")}</p>}
      {f.started && <details className="gv-pump-directions"><summary>{ft("Directions to a pump line")}</summary><div className="gv-pump-list">{lines.map(line=><button className="secondary-button" key={line.id} onClick={()=>line.near?observe(line.id):track(line)}><Drop weight="duotone"/>{ft(line.name)}{f.seen.includes(line.id)&&<CheckCircle/>}</button>)}</div></details>}
    </> : !site.near ? <button className="primary-button" onClick={()=>track(site)}><Compass/>{ft("Track this place")}</button> :
      !seen ? <button className="primary-button" onClick={()=>run("regional-tideglass-inspect",{site:site.id})}><Binoculars/>{ft("Examine the joint")}</button> :
      f.done || !isFault ? <p>{ft("The joint sits flush. A raised float marks the level in the basin.")}</p> : <>
        <p>{ft("The piston is moving. Pink drops hit the paving under one brass rim. Across the gap the second rim is dry.")}</p>
        <div className="gv-pump-list repair"><button className="secondary-button" onClick={()=>repair("drive")}><Engine/>{ft("Prime the piston")}</button>
        <button className="secondary-button" onClick={()=>repair("couple")}><Pipe/>{ft("Refit the pipe collar")}</button>
        <button className="secondary-button" onClick={()=>repair("drain")}><Drop/>{ft("Shut the tank drain")}</button></div>
      </>}
  </article>;
}

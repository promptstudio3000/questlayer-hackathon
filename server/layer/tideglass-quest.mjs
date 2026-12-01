import { assert } from "../domain.mjs";
import { farmGate, pumpLines } from "./tideglass.mjs";

export function farmProgress(book){
  return book.farm ?? {started:false,done:false,seen:[]};
}
export function farmAction(book,cmd,a,atSite){
  const progress = (book.farm ??= {started:false,done:false,seen:[]});
  if(cmd==="regional-tideglass-start"){
    atSite(farmGate.id);
    progress.started=true;
    return progress.done?"All four reservoirs are holding.":"Shift note collected.";
  }
  const line=pumpLines.find(p=>p.id===a.site);
  assert(line,"Choose a pump line.",409);
  atSite(line.id);
  if(cmd==="regional-tideglass-inspect"){
    progress.started=true;
    if(!progress.seen.includes(line.id))progress.seen.push(line.id);
    return "Line inspected.";
  }
  assert(cmd==="regional-tideglass-repair","Unknown trial action.",409);
  assert(progress.seen.includes(line.id),"Inspect this joint first.",409);
  assert(["couple","drain","drive"].includes(a.choice),"Choose a repair.",409);
  if(progress.done)return "All four reservoirs are holding.";
  if(!line.broken)return "This line is already carrying liquid.";
  if(a.choice==="drain")return "The drain handle is already shut. The basin stays dry.";
  if(a.choice==="drive")return "The piston runs a full stroke. The basin stays dry.";
  progress.done=true;
  return "The collar locks. Watch the pink float rise.";
}

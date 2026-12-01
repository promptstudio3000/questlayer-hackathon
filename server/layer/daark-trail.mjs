// The road ends at the glade, leaving the evidence at its roots for the explorer.
const stop=(id,name,x,z)=>Object.freeze({id,name,x,z});
export const forestTrailhead=stop("daark-trail","Daark Forest",-104.5,-1926.5);
export const forestFork=stop("fork-daark","Foresters’ fork",130.1,-1032.35);
export const forestWalk=Object.freeze([
  forestFork,
  stop("way-sapwood","Sapwood road",30.5,-1288.5),
  stop("way-forest-gate","Daark Forest gate",-43.5,-1489.5),
  stop("way-crown-lookout","Crown overlook",-83.5,-1626.5),
  stop("way-old-birches","Old birch walk",-64.5,-1788.5),
  stop("way-forest-verge","Lanterncap bend",-82.5,-1872.5),
  stop("way-glade","Whispering glade",-97.5,-1915.5),
  forestTrailhead
]);
export const forestGoal=id=>id===forestTrailhead.id||id?.startsWith("fud-");
export const inFudGlade=(x,z)=>x>=-191&&x<=-76&&z>=-1981&&z<=-1908;

// Blend the two clearings into the original forest. Both the renderer and the
// movement validator read this surface, including for saves made before the glade.
export function forestFloor(x,z,original,blocks){
  const d=Math.min(Math.hypot(x+158,z+1953)-30,Math.hypot(x+131,z+1947)-18,
    Math.hypot(x+104,z+1930)-17);
  if(d>=8)return original;
  const t=Math.max(0,d/8),blend=t*t*(3-2*t);
  const soil=original.top===blocks.path||original.top===blocks.plank?original.top:blocks.forest;
  return {...original,height:Math.round(14+(original.height-14)*blend),top:blend>.65?original.top:soil};
}

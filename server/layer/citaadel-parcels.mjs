// This authored local district uses one voxel per historical REALM parcel pixel.
// Public circulation and model placement are separate from player land records.
export const parcelDistrict="Lantern Ward";
const sizes={humble:[8,8],reasonable:[16,16],spacious:[32,64]};
export const wardParcels=Object.freeze([
  ["pump-estate","Tideglass Works","spacious",-83,-24,"works"],
  ["smith-court","Smith Court","reasonable",-43,21,"court"],
  ["cistern-court","Cistern Court","reasonable",20,20,"cistern"],
  ["potter-court","Potter Court","reasonable",-27,6,"court"],
  ["altar-yard","Foundry Yard","reasonable",-38,-10,"altar"],
  ["lantern-home","Lantern Court","humble",2,-21,"home"],
  ["violet-home","Violet Court","humble",-16,-21,"home"],
  ["rose-home","Rose Court","humble",-27,-21,"home"],
  ["copper-home","Copper Court","humble",-41,-21,"home"],
  ["ward-lodge","Survey Lodge","humble",25,-18,"home"],
].map(([id,name,size,x,z,use])=>Object.freeze({id,name,size,x,z,use,width:sizes[size][0],depth:sizes[size][1]})));
// Parallel lanes are joined by public cross-streets. The long frontage is
// entered through the canal gate; its internal service path stays open as well.
export const wardStreets=Object.freeze([
  ["Survey Row",-49,-13,19,-11],
  ["Canal Walk",-50,-27,-45,44],
  ["Resonance Lane",-86,-28,-45,-25],
  ["Dock Cut",-86,40,-26,44],
  ["Mill Steps",-87,-25,-84,41],
].map(([name,x0,z0,x1,z1])=>Object.freeze({name,x0,z0,x1,z1})));
export function wardSurface(x,z){
  if(x< -87 || x>33 || z< -28 || z>44)return null;
  for(const r of wardStreets)if(x>=r.x0 && x<=r.x1 && z>=r.z0 && z<=r.z1)return "path";
  for(const p of wardParcels){
    if(x<p.x || x>=p.x+p.width || z<p.z || z>=p.z+p.depth)continue;
    if(p.use==="works"){
      const u=x-p.x,v=z-p.z;
      if((u>=14&&u<=17)||(v>=28&&v<=32))return "path";
      if(u===3||u===12||u===19||u===28)return "brick";
      return v%14<2?"brick":"harvest";
    }
    return "grass";
  }
  return null;
}

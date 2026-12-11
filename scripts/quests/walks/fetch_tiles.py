import json,math,os,sys,time,urllib.request,urllib.parse
EP='https://overpass.openstreetmap.fr/api/interpreter'
P='/mnt/project-files/quests-wave108/packs/'
st=[s for f in ['cz','es'] for s in json.load(open(P+f+'.json'))['stories']]
S=0.5
tiles=set()
for s in st:
  tiles.add((math.floor(s['lat']/S),math.floor(s['lng']/S)))
POI='''[out:json][timeout:180];
(
 nwr["tourism"="viewpoint"]({b});
 nwr["man_made"="tower"]["tower:type"="observation"]({b});
 nwr["historic"="castle"]({b});
 nwr["historic"="ruins"]({b});
 nwr["natural"="spring"]["name"]({b});
 nwr["waterway"="waterfall"]["name"]({b});
 nwr["natural"="cave_entrance"]["name"]({b});
 nwr["natural"="tree"]["name"]({b});
 nwr["natural"="tree"]["denotation"="natural_monument"]({b});
 nwr["natural"="peak"]["name"]({b});
 nwr["historic"~"^(mine|mine_shaft|adit)$"]["name"]({b});
 nwr["natural"~"^(rock|stone)$"]["name"]({b});
 nwr["tourism"="artwork"]["artwork_type"~"mural|graffiti"]({b});
);
out center tags;'''
TRAIL='''[out:json][timeout:180];
(rel["route"~"^(hiking|foot)$"]["kct_green"="learning"]({b});
 rel["route"~"^(hiking|foot)$"]["name"~"[Nn]aučn|[Ss]endero|[Ii]nterpret|[Ii]tinerari"]({b});)->.t;
foreach.t->.r( .r out tags center; node(r.r)["tourism"="information"]; out tags; );'''
def run(q):
  for k in range(4):
    try:
      req=urllib.request.Request(EP,data=urllib.parse.urlencode({'data':q}).encode(),headers={'User-Agent':'QuestLayerPOI/1.0'})
      return json.load(urllib.request.urlopen(req,timeout=240))
    except Exception as e:
      print('retry',k,e,file=sys.stderr); time.sleep(10*(k+1))
  return None
tiles=sorted(tiles); print(len(tiles),'tiles',flush=True)
for (a,b) in tiles:
  bb=f'{a*S},{b*S},{(a+1)*S},{(b+1)*S}'
  for kind,Q in (('poi',POI),('trail',TRAIL)):
    fn=f'/tmp/osm/tiles/{kind}_{a}_{b}.json'
    if os.path.exists(fn): continue
    r=run(Q.replace('{b}',bb))
    if r is None: print('FAIL',kind,bb,flush=True); continue
    json.dump(r,open(fn,'w')); print(kind,bb,len(r.get('elements',[])),flush=True)
    time.sleep(1)

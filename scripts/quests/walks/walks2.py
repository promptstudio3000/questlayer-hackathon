import json,math,glob,re,collections,sys
P='/mnt/project-files/quests-wave108/packs/'
st=[]
for f in ['cz','es']:
  for s in json.load(open(P+f+'.json'))['stories']:
    s['cc']=f; s['src']='story'; st.append(s)
def d(a,b):
  R=6371000; la1,la2=math.radians(a['lat']),math.radians(b['lat']); dl=math.radians(b['lng']-a['lng']); dp=la2-la1
  return 2*R*math.asin(math.sqrt(math.sin(dp/2)**2+math.cos(la1)*math.cos(la2)*math.sin(dl/2)**2))
# --- OSM POIs
def okind(t):
  if t.get('man_made')=='tower' and t.get('tower:type')=='observation': return 'lookout_tower',3
  if t.get('historic')=='castle' and t.get('castle_type') in ('palace','manor','stately'): return 'chateau',2
  if t.get('historic')=='castle': return ('castle_ruins',3) if t.get('ruins')=='yes' or t.get('castle_type')=='ruins' or 'zřícenina' in t.get('name','').lower() else ('castle',3)
  if t.get('historic')=='ruins': return 'ruins',2
  if t.get('tourism')=='viewpoint': return 'viewpoint',2 if t.get('name') else 1
  if t.get('waterway')=='waterfall': return 'waterfall',3
  if t.get('natural')=='cave_entrance': return 'cave',2
  if t.get('natural')=='peak': return 'peak',2 if t.get('wikidata') else 1
  if t.get('natural')=='tree': return 'tree',2 if t.get('denotation')=='natural_monument' else 1
  if t.get('natural')=='spring': return 'spring',1
  if t.get('historic') in ('mine','mine_shaft','adit'): return 'mine',2
  if t.get('natural') in ('rock','stone'): return 'rock',1
  if t.get('tourism')=='artwork': return 'mural',1
  return None,0
osm={}; trails=[]
for f in glob.glob('/tmp/osm/tiles/poi_*.json'):
  for e in json.load(open(f))['elements']:
    t=e.get('tags',{}); k,w=okind(t)
    if not k: continue
    c=e.get('center') or {'lat':e.get('lat'),'lon':e.get('lon')}
    if c['lat'] is None: continue
    if not t.get('name') and k not in ('viewpoint',): continue
    osm[f"{e['type']}/{e['id']}"]={'id':f"osm:{e['type'][0]}{e['id']}",'name':t.get('name') or 'Vyhlídka','lat':c['lat'],'lng':c['lon'],'category':k,'w':w,'src':'osm','tags':t}
for f in glob.glob('/tmp/osm/tiles/trail_*.json'):
  cur=None
  for e in json.load(open(f))['elements']:
    if e['type']=='relation':
      cur={'id':e['id'],'tags':e.get('tags',{}),'center':e.get('center'),'boards':[]}; trails.append(cur)
    elif cur is not None and e['type']=='node': cur['boards'].append(e)
osm=list(osm.values())
print('osm pois',len(osm),collections.Counter(p['category'] for p in osm).most_common(),file=sys.stderr)
# drop OSM pois that duplicate a story place (merge strength into story)
STRONG_STORY={'castle':3,'ruins':2,'nature_reserve':2,'viewpoint':2,'landmark_tower':3,'museum':2,'observatory':2,'lake_walk':2,'landmark_tree':1,'bridge':1,'park':1,'garden':1,'plaza':1,'fountain':1,'sculpture':1,'artwork':1,'street_art':1}
g=collections.defaultdict(list)
def key(p): return (round(p['lat']*50),round(p['lng']*30))
for i,s in enumerate(st): g[key(s)].append(('s',i))
def nearby(p,r,src=None):
  k=key(p); out=[]
  for a in range(-3,4):
    for b in range(-3,4):
      for x in g.get((k[0]+a,k[1]+b),[]):
        q=st[x[1]] if x[0]=='s' else osm[x[1]]
        if (src is None or x[0]==src) and q is not p and d(p,q)<=r: out.append(x)
  return out
for s in st: s['w']=STRONG_STORY.get(s['category'],0)
keep=[]
for p in osm:
  pn=set(w for w in re.findall(r'\w{4,}',p['tags'].get('name','').lower()))
  dup=[x for x in nearby(p,80,'s') if (pn & set(re.findall(r'\w{4,}',st[x[1]]['name'].lower()))) or (STRONG_STORY.get(st[x[1]]['category'],0)>=2 and d(p,st[x[1]])<40)]
  if dup:
    for x in dup: st[x[1]]['w']=max(st[x[1]]['w'],p['w']); st[x[1]].setdefault('osm',p['tags'])
  else: keep.append(p)
osm=keep
for j,p in enumerate(osm): g[key(p)].append(('o',j))
def obj(x): return st[x[1]] if x[0]=='s' else osm[x[1]]
# --- walk building
MAXR=1800; MAXL=4500
def build(fin, used):
  F=obj(fin)
  cand=[x for x in nearby(F,MAXR) if x not in used]
  stories=[x for x in cand if x[0]=='s']
  if len(stories)<2: return None
  # pick up to 4 stories + up to 1 osm waypoint, prefer variety
  stories.sort(key=lambda x:(-(obj(x)['kind']=='editorial'), d(F,obj(x))))
  picked=[];cats=set()
  for x in stories:
    c=obj(x)['category']
    if c in cats and len(stories)>4: continue
    picked.append(x);cats.add(c)
    if len(picked)==4: break
  if len(picked)<2: picked=stories[:2]
  wps=[x for x in cand if x[0]=='o' and obj(x)['w']>=1 and obj(x)['category']!=F.get('category')]
  wps.sort(key=lambda x:-obj(x)['w'])
  if wps: picked.append(wps[0])
  far=max(picked,key=lambda x:d(F,obj(x)))
  path=[far]; rest=set(picked)-{far}
  while rest:
    c=obj(path[-1]); n=min(rest,key=lambda x:d(c,obj(x))+0.6*d(obj(x),F)); path.append(n); rest.remove(n)
  path.append(fin)
  L=sum(d(obj(a),obj(b)) for a,b in zip(path,path[1:]))*1.3
  while L>MAXL and len(path)>3:
    path=path[1:]; L=sum(d(obj(a),obj(b)) for a,b in zip(path,path[1:]))*1.3
  nst=sum(1 for x in path if x[0]=='s')
  if L>MAXL or len(path)<3 or nst<2: return None
  cats=len(set(obj(x)['category'] for x in path))
  ed=sum(1 for x in path if x[0]=='s' and obj(x)['kind']=='editorial')
  score=F['w']*3+cats*1.5+ed+nst*0.5-abs(L-2500)/1500
  return {'path':path,'L':L,'score':score,'fw':F['w'],'cats':cats}
finals=[('s',i) for i,s in enumerate(st) if s['w']>=1]+[('o',j) for j,p in enumerate(osm) if p['w']>=2]
cands=[w for w in (build(f,set()) for f in finals) if w]
cands.sort(key=lambda w:-w['score'])
used=set(); walks=[]
for w in cands:
  if any(x in used for x in w['path']): 
    w=build(w['path'][-1],used)
    if not w: continue
  walks.append(w); used.update(w['path'])
stories_used=sum(1 for w in walks for x in w['path'] if x[0]=='s')
print('walks',len(walks),'stories used',stories_used)
print('by cc',collections.Counter(obj(w['path'][0]).get('cc') or obj(w['path'][1]).get('cc') for w in walks))
print('finale strength',collections.Counter(w['fw'] for w in walks))
print('finale cat',collections.Counter(obj(w['path'][-1])['category'] for w in walks).most_common(15))
print('finale from osm',sum(1 for w in walks if w['path'][-1][0]=='o'))
print('cats>=3',sum(1 for w in walks if w['cats']>=3),'stops',collections.Counter(len(w['path']) for w in walks))
print('len km',collections.Counter(min(4,int(w['L']//1000)) for w in walks))
C={'Praha':(50.08,14.43,12),'Plzeň':(49.747,13.377,6),'Brno':(49.195,16.608,7),'Madrid':(40.42,-3.70,10),'Granada':(37.18,-3.60,5),'Barcelona':(41.39,2.17,10)}
for n,(la,ln,r) in C.items():
  ws=[w for w in walks if math.hypot((obj(w['path'][-1])['lat']-la)*111,(obj(w['path'][-1])['lng']-ln)*111*math.cos(math.radians(la)))<r]
  print(n,len(ws),'strong',sum(1 for w in ws if w['fw']>=2))
# trails
def tlen(t):
  b=t['boards']; return len(b)
good=[t for t in trails if (t['tags'].get('kct_green')=='learning' or re.search('[Nn]aučn',t['tags'].get('name','')))]
print('CZ educational trails',len({t['id'] for t in good}),'with>=3 boards',len({t['id'] for t in good if len(t['boards'])>=3}))
out=[{'stops':[{'src':x[0],'id':obj(x)['id'],'name':obj(x)['name'],'cat':obj(x)['category'],'lat':obj(x)['lat'],'lng':obj(x)['lng'],'kind':obj(x).get('kind'),'osm':{k:v for k,v in (obj(x).get('tags') or obj(x).get('osm') or {}).items() if k in('name','ele','height','start_date','wikidata','wikipedia','inscription','description','heritage','tower:type','ruins','denotation')}} for x in w['path']],'lengthM':round(w['L']),'finaleWeight':w['fw'],'score':round(w['score'],2)} for w in walks]
json.dump(out,open('/tmp/osm/walks2.json','w'),ensure_ascii=False)
json.dump([{'id':t['id'],'name':t['tags'].get('name'),'boards':len(t['boards']),'center':t['center']} for t in good],open('/tmp/osm/trails_cz.json','w'),ensure_ascii=False)

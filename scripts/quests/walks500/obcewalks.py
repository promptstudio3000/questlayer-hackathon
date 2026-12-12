import json,math,collections,re
P=(49.7475,13.3776)
def dist(a,b): return 6371000*2*math.asin(math.sqrt(math.sin(math.radians(b[0]-a[0])/2)**2+math.cos(math.radians(a[0]))*math.cos(math.radians(b[0]))*math.sin(math.radians(b[1]-a[1])/2)**2))
C=json.load(open('cz_cands.json'))
# exclusions: everything already in the game or in Plzeň dossiers
used=set(); pts=[]
D=json.load(open('/home/user/work/q500/dossiers.json'))
for d in D.values():
  for s in d['stops']: used.add(s['id'][3:])
for s in json.load(open('/home/user/questlayer-hackathon/server/local-stories/cz.json'))['stories']: pts.append((s['lat'],s['lng']))
for w in json.load(open('/home/user/questlayer-hackathon/server/walks/walks.json'))['walks']:
  for s in w['stops']:
    if s['id'].startswith('wd:'): used.add(s['id'][3:])
    pts.append((s['lat'],s['lng']))
# grid index
G=collections.defaultdict(list)
def key(lat,lng): return (int(lat*50),int(lng*33))
for c in C: G[key(c['lat'],c['lng'])].append(c)
def near(lat,lng,r):
  k=key(lat,lng); out=[]
  for i in range(-3,4):
    for j in range(-3,4):
      for c in G[(k[0]+i,k[1]+j)]:
        d=dist((lat,lng),(c['lat'],c['lng']))
        if d<=r: out.append((d,c))
  return sorted(out,key=lambda x:x[0])
PG=collections.defaultdict(list)
for p in pts: PG[key(*p)].append(p)
def taken(c):
  if c['q'] in used: return True
  k=key(c['lat'],c['lng'])
  return any(dist((c['lat'],c['lng']),p)<80 for i in range(-1,2) for j in range(-1,2) for p in PG[(k[0]+i,k[1]+j)])
GOOD={'kostel':3,'kaple':2,'synagoga':3,'židovský hřbitov':2,'rozhledna':3,'významný strom':1,'socha':1,'mariánský sloup':2,'muzeum':2,'vodní mlýn':2,'klášter':3,'fara':1,'přírodní památka v Česku':2,'pomník':1,'památník':1,'most':1,'rybník':1,'hora':2,'kopec':1}

obce=[c for c in C if c['obec'] and not taken(c)]
obce.sort(key=lambda c:dist(P,(c['lat'],c['lng'])))
mine=set(); walks=[]; few=0
for o in obce:
  if o['q'] in mine: continue
  nb=[(d,x) for d,x in near(o['lat'],o['lng'],2000) if x['q'] not in mine and not taken(x) and not x['obec'] and x['name']!=o['name']]
  nb.sort(key=lambda dx:(-max([GOOD.get(t,0) for t in dx[1]['types']]+[0]),dx[0]))
  pick=[x for d,x in nb[:3]]
  if len(pick)<2: few+=1; continue
  order=[o]; rest=pick[:]
  while rest:
    n=min(rest,key=lambda x:dist((x['lat'],x['lng']),(order[-1]['lat'],order[-1]['lng']))); order.append(n); rest.remove(n)
  L=sum(dist((a['lat'],a['lng']),(b['lat'],b['lng'])) for a,b in zip(order,order[1:]))
  if L>6000: continue
  for s in order: mine.add(s['q'])
  walks.append({'stops':order,'lengthM':round(L*1.25),'distKm':round(dist(P,(o['lat'],o['lng']))/1000,1)})
print(len(obce),'obce free;',few,'too few places;',len(walks),'obec walks;',sum(len(w['stops']) for w in walks),'stops')
json.dump(walks,open('obec_walks.json','w'),ensure_ascii=False)

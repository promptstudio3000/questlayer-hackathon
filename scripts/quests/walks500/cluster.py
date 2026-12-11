import json,math,os,re,collections,random
random.seed(7)
P=(49.7475,13.3776)
def dist(a,b):
  return 6371000*2*math.asin(math.sqrt(math.sin(math.radians(b[0]-a[0])/2)**2+math.cos(math.radians(a[0]))*math.cos(math.radians(b[0]))*math.sin(math.radians(b[1]-a[1])/2)**2))
c=json.load(open('cands.json'))
FINALE={'hrad':5,'zřícenina hradu':5,'zámek':4,'rozhledna':5,'klášter':4,'kostel':3,'hora':3,'synagoga':3,'tvrz':3,'hradiště':2,'muzeum':3,'přehradní nádrž':3,'lovecký zámeček':3,'klášterní kostel':3,'městské hradby':3,'radnice':3,'pivovar':3}
def text(it):
  fn=f"wiki/{it['q']}.json"
  if not os.path.exists(fn): return None
  w=json.load(open(fn)); out=[];n=0
  for k,x in w['blocks']:
    if k=='h': out.append(f"[{x}]"); continue
    x=re.sub(r'\[\d+\]','',x); out.append(x); n+=len(x)
    if n>2600: break
  return '\n'.join(out), n
pool=[]
for it in c:
  t=text(it)
  if not t or t[1]<220: continue
  it['source'],it['srcLen']=t
  it['score']=min(t[1],2600)/2600*3+(1 if it['image'] else -2)+max(FINALE.get(x,0) for x in it['types'])*0.4
  if set(it['types'])&{'významný strom','solitér','alej','háj'}: it['score']-=1.2
  pool.append(it)
print('pool',len(pool))
pool.sort(key=lambda x:-x['score'])
used=set(); walks=[]
def ok(a,b,lim): return dist((a['lat'],a['lng']),(b['lat'],b['lng']))<=lim
for seed in pool:
  if seed['q'] in used: continue
  urban=seed['distKm']<7
  lim=1300 if urban else 2600
  grp=[seed]
  while len(grp)<(5 if urban else 4):
    near=[x for x in pool if x['q'] not in used and x not in grp and any(ok(x,g,lim) for g in grp) and not any(x['name']==g['name'] for g in grp)]
    if not near: break
    near.sort(key=lambda x:(min(dist((x['lat'],x['lng']),(g['lat'],g['lng'])) for g in grp)-x['score']*150))
    grp.append(near[0])
  if len(grp)<2: continue
  for g in grp: used.add(g['q'])
  # finale = best finale score; order: nearest-neighbour from farthest from finale
  fin=max(grp,key=lambda x:(max(FINALE.get(t,0) for t in x['types']),x['score']))
  rest=[g for g in grp if g is not fin]
  cur=max(rest,key=lambda x:dist((x['lat'],x['lng']),(fin['lat'],fin['lng'])))
  order=[cur]; rest.remove(cur)
  while rest:
    nx=min(rest,key=lambda x:dist((x['lat'],x['lng']),(order[-1]['lat'],order[-1]['lng']))); order.append(nx); rest.remove(nx)
  order.append(fin)
  L=sum(dist((a['lat'],a['lng']),(b['lat'],b['lng'])) for a,b in zip(order,order[1:]))
  if L>6500: 
    for g in grp: used.discard(g['q'])
    continue
  walks.append({'stops':order,'lengthM':round(L*1.25),'distKm':seed['distKm']})
print('walks',len(walks),'stops',sum(len(w['stops']) for w in walks))
print(collections.Counter(len(w['stops']) for w in walks))
json.dump(walks,open('walks_all.json','w'),ensure_ascii=False)

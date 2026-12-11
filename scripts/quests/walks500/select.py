import csv,json,math,re,collections
P=(49.7475,13.3776)
def dist(a,b):
  return 6371000*2*math.asin(math.sqrt(math.sin(math.radians(b[0]-a[0])/2)**2+math.cos(math.radians(a[0]))*math.cos(math.radians(b[0]))*math.sin(math.radians(b[1]-a[1])/2)**2))
EXCL={'část obce v Česku','katastrální území v Česku','obec v Česku','stejnojmenná jádrová část obce v Česku','potok','železniční stanice','ulice','osada','zaniklá entita','železniční zastávka','silnice','vesnice','obec s pověřeným obecním úřadem','řeka','městys v Česku','zaniklá osada','bitva','správní obvod obce s rozšířenou působností','obec s rozšířenou působností','sídliště','samota','městský obvod v Česku','základní sídelní jednotka v Česku','okres v Česku','geomorfologický celek','římskokatolická farnost','podnik','město v Česku','zaniklá vesnice','gymnázium','přírodní park v Česku','geomorfologický okrsek','geomorfologický podcelek','sportovní klub','fotbalový klub','základní škola','střední škola','vysoká škola','fakulta','organizace','firma','železniční trať','dálnice','silnice I. třídy','silnice II. třídy','zaniklá stavba','tvrziště','zaniklý hrad','železniční tunel','vojenský újezd','katastr','letiště','elektrárna','nemocnice','hřiště','stadion','věznice','úřad','spolek','obchodní centrum','hotel','zaniklý zámek','zaniklá tvrz','zaniklý kostel','zaniklý klášter','zaniklý rybník','pohřebiště','tramvajová trať','trolejbusová trať','autobusové nádraží','škola','vodní tok','plánovaná stavba','volební obvod','náboženská komunita','farní sbor'}
rows=list(csv.DictReader(open('cand.csv')))
items={}
for r in rows:
  q=r['item'].rsplit('/',1)[1]
  m=re.match(r'Point\(([-\d.]+) ([-\d.]+)\)',r['coord'])
  if not m: continue
  it=items.setdefault(q,{'q':q,'name':r['itemLabel'],'lat':float(m.group(2)),'lng':float(m.group(1)),'article':r['article'],'image':r['image'],'types':set(),'inception':r['inception'],'heritage':r['heritage']})
  it['types'].add(r['typeLabel'])
  if r['image'] and not it['image']: it['image']=r['image']
ex=[]
cz=json.load(open('/home/user/questlayer-hackathon/server/local-stories/cz.json'))['stories']
for s in cz: ex.append((s['lat'],s['lng'],s.get('name','')))
for w in json.load(open('/home/user/questlayer-hackathon/server/walks/walks.json'))['walks']:
  for s in w['stops']: ex.append((s['lat'],s['lng'],s['name']))
ex=[e for e in ex if dist(P,e[:2])<52000]
out=[];why=collections.Counter()
for it in items.values():
  t=it['types']-{''}
  if not t or t & EXCL: why['type']+=1; continue
  if re.match(r'^Q\d+$',it['name']): why['nolabel']+=1; continue
  d=dist(P,(it['lat'],it['lng']))
  if d>50000: continue
  if any(dist((it['lat'],it['lng']),e[:2])<80 for e in ex): why['dup']+=1; continue
  it['distKm']=round(d/1000,1); it['types']=sorted(t)
  out.append(it)
print(len(out),why)
print(collections.Counter(t for o in out for t in o['types']).most_common(60))
print('with image',sum(1 for o in out if o['image']),'plzen<8km',sum(1 for o in out if o['distKm']<8))
json.dump(out,open('cands.json','w'),ensure_ascii=False,indent=0)

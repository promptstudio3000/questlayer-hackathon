import json,csv,re,math,hashlib,collections,sys
exec(open('build.py').read().split("THEMES=")[0].split("D=json.load")[0])  # imports
CAT={}
exec(re.search(r"^CAT=.*$",open('build.py').read(),re.M).group(0))
def dist(a,b):
  return 6371000*2*math.asin(math.sqrt(math.sin(math.radians(b[0]-a[0])/2)**2+math.cos(math.radians(a[0]))*math.cos(math.radians(b[0]))*math.sin(math.radians(b[1]-a[1])/2)**2))
munis=[]
for r in csv.DictReader(open('cand.csv')):
  if r['typeLabel'] in('obec v Česku','město v Česku','městys v Česku','statutární město v Česku'):
    m=re.match(r'Point\(([-\d.]+) ([-\d.]+)\)',r['coord']); munis.append((float(m.group(2)),float(m.group(1)),r['itemLabel']))
munis.append((49.7475,13.3776,'Plzeň'))
photos=json.load(open('photos.json'))
W=json.load(open('walks_all.json'))
for w in W: w['q']=sum(s['score'] for s in w['stops'])/len(w['stops'])+0.25*min(len(w['stops']),4)
W.sort(key=lambda w:-w['q'])
TARGET=int(sys.argv[1]) if len(sys.argv)>1 else 500
pick=[];n=0;plz=0
for w in [w for w in W if w['distKm']<7]+[w for w in W if w['distKm']>=7]:
  if n>=TARGET: break
  urban=w['distKm']<7
  if urban and plz>=200: continue
  pick.append(w); n+=len(w['stops']); plz+=len(w['stops']) if urban else 0
pick.sort(key=lambda w:(w['distKm']))
D={}
for i,w in enumerate(pick):
  s0=w['stops'][0]
  area='Plzeň' if w['distKm']<7 else min(munis,key=lambda m:dist((m[0],m[1]),(s0['lat'],s0['lng'])))[2]
  wid='walk-p5-'+hashlib.sha1('|'.join(s['q'] for s in w['stops']).encode()).hexdigest()[:10]
  stops=[]
  for s in w['stops']:
    typ=sorted(s['types'],key=lambda t:t not in CAT)[0]
    stops.append({'id':'wd:'+s['q'],'name':s['name'],'type':', '.join(s['types']),'category':CAT.get(typ,'historic_building'),'lat':round(s['lat'],6),'lng':round(s['lng'],6),'source':s['source'],'url':s['article'],'photo':photos.get(s['q'])})
  D[wid]={'id':wid,'area':area,'lengthM':w['lengthM'],'distKm':w['distKm'],'author':'claude' if i%2==0 else 'near-ai','stops':stops}
json.dump(D,open('dossiers.json','w'),ensure_ascii=False,indent=0)
c=collections.Counter((d['author']) for d in D.values()); s=collections.Counter()
for d in D.values(): s[d['author']]+=len(d['stops'])
print(len(D),'walks',n,'stops',c,s,'plzen stops',plz)
print(collections.Counter(d['area'] for d in D.values()).most_common(15))

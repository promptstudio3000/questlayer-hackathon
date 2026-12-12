# usage: python3 mkbatch.py <batchno> <from> <to>
import json,sys,os,re,hashlib,math,csv,concurrent.futures as cf
sys.path.insert(0,'.')
import fetchwiki
exec(re.search(r"^CAT=.*$",open('build.py').read(),re.M).group(0))
CAT.update({'obec v Česku':'plaza','město v Česku':'plaza','městys v Česku':'plaza'})
b,a,z=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3])
OBEC=os.environ.get('KIND')=='obec'
W=json.load(open('obec_walks.json' if OBEC else 'castle_walks.json'))[a:z]
need=[s for w in W for s in w['stops'] if not os.path.exists(f"wiki/{s['q']}.json")]
with cf.ThreadPoolExecutor(4) as ex: list(ex.map(fetchwiki.get,need))
def text(q):
  fn=f"wiki/{q}.json"
  if not os.path.exists(fn): return None,0
  out=[];n=0
  for k,x in json.load(open(fn))['blocks']:
    if k=='h': out.append(f"[{x}]"); continue
    x=re.sub(r'\[\d+\]','',x); out.append(x); n+=len(x)
    if n>2600: break
  return '\n'.join(out),n
OBEC_NOTE='\nThis walk introduces a Czech village or town: the first stop is the municipality itself. The title and teaser name it, and the walk as a whole should help the player get to know it and sum it up (its age, size, landmarks, what it is known for), using only the dossier.\n'
D=json.load(open('dossiers.json')) if os.path.exists('dossiers.json') else {}
new={}; i=0
for w in W:
  stops=[]
  for s in w['stops']:
    t,n=text(s['q'])
    if not t or n<200: continue
    typ=sorted(s['types'],key=lambda x:x not in CAT)[0] if s['types'] else ''
    cat='castle_ruins' if s.get('kind')=='ruin' else 'castle' if s.get('kind')=='castle' else 'chateau' if s.get('kind')=='chateau' else CAT.get(typ,'historic_building')
    stops.append({'id':'wd:'+s['q'],'name':s['name'],'type':', '.join(s['types']) or 'place','category':cat,'lat':round(s['lat'],6),'lng':round(s['lng'],6),'source':t,'url':s['article'],'photo':None,'image':s.get('image')})
  if OBEC:
    if len(stops)<3 or stops[0]['id']!='wd:'+w['stops'][0]['q']: continue
  else:
    if len(stops)<3 or not stops[-1]['category'] in ('castle','castle_ruins','chateau','historic_building'): continue
    if stops[-1]['id']!='wd:'+w['stops'][-1]['q']: continue
  wid='walk-cz-'+hashlib.sha1('|'.join(s['id'] for s in stops).encode()).hexdigest()[:10]
  new[wid]={'id':wid,'area':stops[0 if OBEC else -1]['name'],'lengthM':w['lengthM'],'distKm':w['distKm'],'author':'claude' if i%2==0 else 'near-ai','stops':stops,'batch':b}; i+=1
D.update(new); json.dump(D,open('dossiers.json','w'),ensure_ascii=False)
brief=open('/home/user/questlayer-hackathon/scripts/quests/walks500/AUTHORING.md').read().replace('in and around Plzeň (Czech Republic)','in the Czech Republic')
if OBEC: brief+=OBEC_NOTE
near=[{'id':k,'area':d['area'],'stops':[{'id':s['id'],'name':s['name'],'type':s['type'],'source':s['source']} for s in d['stops']]} for k,d in new.items() if d['author']=='near-ai']
RQ=f'cz-obce-{b-100}' if OBEC else f'cz-castles-{b}'
json.dump({'batch':RQ,'brief':brief,'walks':near},open(f'/home/user/questlayer-hackathon/server/walks/authoring/{RQ}.json','w'),ensure_ascii=False)
cl=[(k,{'id':k,'area':d['area'],'stops':[{'id':s['id'],'name':s['name'],'type':s['type'],'source':s['source']} for s in d['stops']]}) for k,d in new.items() if d['author']=='claude']
N=max(1,math.ceil(len(cl)/12))
for j in range(N): json.dump(dict(cl[j::N]),open(f'in/b{b}-{j}.json','w'),ensure_ascii=False,indent=1)
print('batch',b,'walks',len(new),'stops',sum(len(d['stops']) for d in new.values()),'near',len(near),'claude',len(cl),'claude files',N)

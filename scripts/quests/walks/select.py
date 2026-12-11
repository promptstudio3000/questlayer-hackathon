import json,re,collections,math
W=json.load(open('pilot2.json'))
CUT=re.compile(r'(\b[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]\.|\b(pol|stol|tehd|pův|r|l|tzv|např|ing|bud|středověk|Nep|sv)\.)\s*$')
ENG=re.compile(r'\b(the|and|of|was|she|he|by|with|about)\b',re.I)
def clean(fact,lang):
  if not fact: return None
  if lang=='cs' and len(ENG.findall(fact))>=3 and not re.search('[ěščřžýáíéůú]',fact): return None
  # split into sentences on '. ' followed by capital, keep whole sentences, drop trailing cut one
  parts=re.split(r'(?<=[.!?])\s+(?=[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ¿¡])',fact.strip())
  while parts and CUT.search(parts[-1]): parts=parts[:-1]
  out=' '.join(parts).strip()
  return out if len(out.split())>=5 else None
for w in W:
  for s in w['stops']: s['fact']=clean(s['fact'],s['lang'])
used=set(); keep=[]
for w in sorted(W,key=lambda w:-len([s for s in w['stops'] if s['fact']])):
  ids=[s['id'] for s in w['stops']]
  if any(i in used for i in ids): 
    w['stops']=[s for s in w['stops'] if s['id'] not in used]
    if not w['stops'] or w['stops'][-1]['id']!=ids[-1]: continue
  if len(w['stops'])<3 or sum(1 for s in w['stops'] if s['fact'])<2: continue
  used.update(s['id'] for s in w['stops']); keep.append(w)
order=[w for c in ('plzen','praha','madrid') for w in keep if w['city']==c]
print(len(order),collections.Counter(w['city'] for w in order),'facts',sum(1 for w in order for s in w['stops'] if s['fact']),'chars',sum(len(s['fact']) for w in order for s in w['stops'] if s['fact']))
json.dump(order,open('pilot4.json','w'),ensure_ascii=False)
def dump(ws,fn):
  L=[]
  for w in ws:
    L.append(f"## {w['id']} {w['city']}")
    for i,s in enumerate(w['stops']):
      extra={k:v for k,v in {**s['osm'],**s['wd']}.items() if k in('height','ele','start_date','inception','csD','esD','description')}
      if 'inception' in extra: extra['inception']=extra['inception'][:4]
      cl=s['clue_en'] if s['clue_en'] and not s['clue_en'].startswith(('Find '+s['name'][:5],'Walk to')) else None
      L.append(f"{i} [{s['cat']}] {s['name']}" + (f" | look: {cl}" if cl else '') + (f" | {extra}" if extra else ''))
      if s['fact']: L.append(f"   F: {s['fact']}")
  open(fn,'w').write('\n'.join(L))
import os
for f in os.listdir('.'):
  if f.startswith('batch'): os.remove(f)
for k in range(0,len(order),12): dump(order[k:k+12],f'batch{k//12}.txt')
print(sorted(f for f in os.listdir('.') if f.startswith('batch')))

import json,re,collections,statistics
R=json.load(open('report.json')); P=json.load(open('pack-new.json'))
raw={}
for f in ['out/near-ai.json']+[f'out/claude-{i}.json' for i in range(6)]:
  raw.update(json.load(open(f)))
D=json.load(open('dossiers.json'))
m={}
for au in ('claude','near-ai'):
  per=R['per'][au]; W=[w for w in P if w['author']==au]; S=[s for w in W for s in w['stops']]
  rw=[raw[k] for k,d in D.items() if d['author']==au and k in raw]
  looks=[s.get('look') or '' for o in rw for s in o.get('stops',[]) if isinstance(s,dict)]
  meta=sum(1 for l in looks if re.search(r'\b(source|story of this place|article|wikipedia|text says|mentioned)\b',l,re.I))
  admin=sum(1 for s in S if re.search(r'kulturní památk|památkově chrán|nemovitou kulturní',s['fact']['text']))
  m[au]={'walks requested':sum(1 for d in D.values() if d['author']==au),'walks answered':per.get('walks',0),'walks in game':len(W),
   'stops requested':sum(len(d['stops']) for d in D.values() if d['author']==au),'stops in game':len(S),
   'facts not verbatim (dropped)':per.get('fact-not-verbatim',0),'stop missing in reply':per.get('stop-missing',0),
   'quiz rejected (answer not in fact / bad options)':sum(v for k,v in per.items() if k.startswith('game-') and k!='game-null'),
   'stops without quiz':per.get('game-null',0),'finale ok':per.get('finale-ok',0),
   'look tasks that talk about the source instead of the place':meta,'facts that are only “it is a listed monument”':admin,
   'avg title length':round(statistics.mean(len(w['title']) for w in W),1) if W else 0,
   'avg look length':round(statistics.mean(len(l) for l in looks),1) if looks else 0}
json.dump(m,open('compare.json','w'),ensure_ascii=False,indent=1)
for k in m['claude']: print(f"{k:60} {m['claude'][k]:>8} {m['near-ai'][k]:>8}")

# usage: python3 check.py in/claude-0.json out/claude-0.json  -> lists problems (empty = ok)
import json,sys,re,unicodedata
def norm(s): return re.sub(r'\s+',' ',unicodedata.normalize('NFC',s or '')).strip()
I=json.load(open(sys.argv[1])); O=json.load(open(sys.argv[2])); bad=0
for k,w in I.items():
  o=O.get(k)
  if not o: print(k,'MISSING walk'); bad+=1; continue
  ids=[s['id'] for s in w['stops']]; oid=[s.get('id') for s in o.get('stops',[])]
  if ids!=oid: print(k,'stop ids/order differ'); bad+=1
  for s,os_ in zip(w['stops'],o.get('stops',[])):
    t=norm((os_.get('fact') or {}).get('text'))
    if not t or t not in norm(s['source']): print(k,s['name'],'FACT NOT VERBATIM:',t[:90]); bad+=1
    g=os_.get('game')
    if g and (len(g.get('options',[]))!=3 or g.get('answer') not in g.get('options',[])): print(k,s['name'],'game answer not in 3 options'); bad+=1
  f=o.get('finale') or {}
  if not isinstance(f.get('from'),int) or not (0<=f['from']<len(ids)-1) or f.get('answer') not in f.get('options',[]): print(k,'finale invalid'); bad+=1
print('problems:',bad)

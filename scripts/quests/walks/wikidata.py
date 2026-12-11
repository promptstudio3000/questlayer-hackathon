import json,sys,urllib.request,urllib.parse,time
W=json.load(open('/tmp/osm/walks2.json'))
import os
prev=json.load(open('/tmp/osm/wikidata.json')) if os.path.exists('/tmp/osm/wikidata.json') else {}
ids=sorted({s['osm'].get('wikidata') for w in W for s in w['stops'] if s['osm'].get('wikidata','').startswith('Q')})
ids=[i for i in ids if i not in prev]
print(len(ids),'wikidata ids',file=sys.stderr)
Q='''SELECT ?item ?inception ?height ?ele ?csL ?esL ?enL ?csD ?esD ?enD ?cswiki ?eswiki WHERE {
 VALUES ?item { %s }
 OPTIONAL { ?item wdt:P571 ?inception }
 OPTIONAL { ?item wdt:P2048 ?height }
 OPTIONAL { ?item wdt:P2044 ?ele }
 OPTIONAL { ?item rdfs:label ?csL FILTER(lang(?csL)="cs") }
 OPTIONAL { ?item rdfs:label ?esL FILTER(lang(?esL)="es") }
 OPTIONAL { ?item rdfs:label ?enL FILTER(lang(?enL)="en") }
 OPTIONAL { ?item schema:description ?csD FILTER(lang(?csD)="cs") }
 OPTIONAL { ?item schema:description ?esD FILTER(lang(?esD)="es") }
 OPTIONAL { ?item schema:description ?enD FILTER(lang(?enD)="en") }
 OPTIONAL { ?cswiki schema:about ?item; schema:isPartOf <https://cs.wikipedia.org/> }
 OPTIONAL { ?eswiki schema:about ?item; schema:isPartOf <https://es.wikipedia.org/> }
}'''
out=dict(prev)
for i in range(0,len(ids),150):
  q=Q%' '.join('wd:'+x for x in ids[i:i+150])
  req=urllib.request.Request('https://query.wikidata.org/sparql?'+urllib.parse.urlencode({'query':q,'format':'json'}),headers={'User-Agent':'QuestLayerBot/1.0 (https://questlayer.promptstudio3000.com)','Accept':'application/sparql-results+json'})
  for k in range(5):
    try:
      r=json.load(urllib.request.urlopen(req,timeout=120)); break
    except Exception as e:
      print('retry',e,file=sys.stderr); time.sleep(70)
  for b in r['results']['bindings']:
    k=b['item']['value'].rsplit('/',1)[1]; o=out.setdefault(k,{})
    for f,v in b.items():
      if f!='item' and f not in o: o[f]=v['value']
  time.sleep(65)
json.dump(out,open('/tmp/osm/wikidata.json','w'),ensure_ascii=False)
import collections
print('got',len(out),'inception',sum('inception' in o for o in out.values()),'height',sum('height' in o for o in out.values()),'ele',sum('ele' in o for o in out.values()),'cswiki',sum('cswiki' in o for o in out.values()),'eswiki',sum('eswiki' in o for o in out.values()))

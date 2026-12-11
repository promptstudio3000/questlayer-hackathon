# Validate author outputs against dossiers and build walk entries.
# usage: python3 build.py  -> pack.json + report.json
import json,re,math,os,glob,hashlib,unicodedata,collections
D=json.load(open('dossiers.json'))  # {walkId: {...walk, stops:[{id,name,type,category,lat,lng,source,url,photo}], author}}
CAT={'kostel':'church','klášterní kostel':'church','kaple':'chapel','loretánská kaple':'chapel','zámek':'chateau','lovecký zámeček':'chateau','hrad':'castle','zřícenina hradu':'castle_ruins','tvrz':'historic_building','hradiště':'ruins','rozhledna':'lookout_tower','vysílač':'landmark_tower','hora':'peak','kopec':'peak','významný strom':'landmark_tree','solitér':'landmark_tree','alej':'tree','háj':'nature_reserve','přírodní památka v Česku':'nature_reserve','přírodní rezervace v Česku':'nature_reserve','chráněné území':'nature_reserve','národní přírodní památka':'nature_reserve','synagoga':'place_of_worship','židovský hřbitov':'memorial','hřbitov':'memorial','hrobka':'memorial','památník':'memorial','pomník':'memorial','socha':'sculpture','mariánský sloup':'monument','morový sloup':'monument','muzeum':'museum','hornické muzeum':'museum','vodní mlýn':'historic_building','rybník':'lake_walk','chovný rybník':'lake_walk','jezero':'lake_walk','přehradní nádrž':'lake_walk','pramen':'spring','most':'bridge','silniční most':'bridge','železniční most':'bridge','klášter':'church','křížová cesta':'chapel','naučná stezka':'trailhead','městské hradby':'historic_building','radnice':'historic_building','budova divadla':'music_venue','pivovar':'historic_building'}
JUNK={'kraj v Československu','kraj v Česku','bouře, downburst','sídelní útvar','geomorfologická oblast, upland','bývalá administrativní územní jednotka, vojenský výcvikový prostor','zaniklé sídlo','čtvrť','část města','byt','křižovatka','nakladatelství, univerzita, veřejná vysoká škola, vydavatel s otevřeným přístupem, česká výzkumná organizace','lokalita, místní část, rekreační oblast','městská památková zóna','krajinná památková zóna','biosférická rezervace, chráněná krajinná oblast v Česku, chráněné území','čerpací stanice pohonných hmot','underground storage tank','rozhlasová stanice','vysokoškolský ústav','výzkumné centrum','vysokoškolský ústav, výzkumné centrum','fakulta humanitních věd','právnická fakulta','administrativní budova, univerzitní budova'}
THEMES={'town','faith','castles','palaces','nature','trees','water','industry','memory','heights','art','stone'}
def norm(s): return re.sub(r'\s+',' ',unicodedata.normalize('NFC',s or '')).strip()
def fold(s): return unicodedata.normalize('NFKD',s.lower()).encode('ascii','ignore').decode()
STOP={'the','and','with','from','that','this','into','over','them','were','was','its','his','her','their','built','which','for','than','about','more'}
def grounded(ans,fact):
  a=fold(ans); t=fold(fact['text']+' '+fact.get('en',''))
  digits=re.findall(r'\d+',a)
  if digits: return all(d in t for d in digits)
  ws=[w for w in re.findall(r'[a-z]{4,}',a) if w not in STOP]
  if not ws: return fold(ans).strip() in t
  return sum(1 for w in ws if w[:5] in t)>=max(1,(len(ws)+1)//2)
def game_ok(g,fact):
  if not isinstance(g,dict): return False,'missing'
  o=g.get('options'); a=g.get('answer'); p=g.get('prompt')
  if not p or len(p)>140: return False,'prompt'
  if not isinstance(o,list) or len(o)!=3 or len(set(o))!=3 or a not in o: return False,'options'
  if any(len(x)>60 for x in o): return False,'option-long'
  if not grounded(a,fact): return False,'ungrounded'
  return True,None
rej=collections.Counter(); per=collections.defaultdict(collections.Counter); walks=[]; issues=collections.defaultdict(list)
for f in sorted(glob.glob('out/*.json')):
  for wid,out in json.load(open(f)).items():
    d=D.get(wid)
    if not d or not isinstance(out,dict): continue
    au=d['author']; per[au]['walks']+=1
    so={s['id']:s for s in out.get('stops',[]) if isinstance(s,dict)}
    stops=[];
    for i,s in enumerate(d['stops']):
      per[au]['stops']+=1
      if s['type'] in JUNK: per[au]['stop-not-a-place']+=1; continue
      o=so.get(s['id'])
      if not o: per[au]['stop-missing']+=1; issues[au].append((wid,s['id'],'stop missing')); continue
      fact=o.get('fact') or {}
      txt=norm(fact.get('text'))
      if not txt or txt not in norm(s['source']) or len(txt)<30 or len(txt)>420:
        per[au]['fact-not-verbatim']+=1; issues[au].append((wid,s['name'],'fact not verbatim: '+txt[:120])); continue
      en=norm(fact.get('en'))
      if not en or len(en)>520: per[au]['no-translation']+=1; continue
      look=norm(o.get('look'))
      if not look or len(look)>170: per[au]['look']+=1; look=None
      g=o.get('game'); game=None
      if g is not None:
        ok,why=game_ok(g,{'text':txt,'en':en})
        if ok: game={'type':'quiz','prompt':norm(g['prompt']),'options':[norm(x) for x in g['options']],'answer':norm(g['answer'])}
        else: per[au]['game-'+why]+=1; issues[au].append((wid,s['name'],'game '+why+': '+json.dumps(g,ensure_ascii=False)[:160]))
      else: per[au]['game-null']+=1
      st={'id':s['id'],'name':s['name'],'category':s['category'],'lat':s['lat'],'lng':s['lng'],'look':look,'fact':{'text':txt,'lang':'cs','en':en,'source':{'url':s['url'],'publisher':'Wikipedie, otevřená encyklopedie (CC BY-SA 4.0)'}},'about':None,'game':game}
      if s.get('photo'): st['photo']=s['photo']
      st['_i']=i; stops.append(st); per[au]['stops-ok']+=1
    if len(stops)<2: per[au]['walk-dropped']+=1; continue
    fin=out.get('finale')
    if isinstance(fin,dict) and isinstance(fin.get('from'),int):
      src=[x for x in stops[:-1] if x['_i']==fin['from']]
      if src:
        ok,why=game_ok(fin,src[0]['fact'])
        if ok:
          k=stops.index(src[0])
          stops[-1]['game']={'type':'notebook','prompt':norm(fin['prompt']),'options':[norm(x) for x in fin['options']],'answer':norm(fin['answer']),'from':k}
          per[au]['finale-ok']+=1
        else: per[au]['finale-'+why]+=1; issues[au].append((wid,'finale',why+': '+json.dumps(fin,ensure_ascii=False)[:160]))
      else: per[au]['finale-from']+=1
    else: per[au]['finale-missing']+=1
    if stops[-1].get('game',{}) is None or (stops[-1].get('game') or {}).get('type')!='notebook':
      k=next((i for i,x in enumerate(stops[:-1]) if x.get('game')),None)
      if k is None: per[au]['walk-dropped-no-finale']+=1; continue
      g=stops[k]['game']; stops[-1]['game']={'type':'notebook','prompt':'Think back to '+stops[k]['name']+': '+g['prompt'],'options':g['options'],'answer':g['answer'],'from':k}
      per[au]['finale-fallback']+=1
    if len(stops)<3: per[au]['walk-dropped-short']+=1; continue
    for x in stops: x.pop('_i')
    L=sum(6371000*2*math.asin(math.sqrt(math.sin(math.radians(b['lat']-a['lat'])/2)**2+math.cos(math.radians(a['lat']))*math.cos(math.radians(b['lat']))*math.sin(math.radians(b['lng']-a['lng'])/2)**2)) for a,b in zip(stops,stops[1:]))
    d=dict(d,lengthM=round(L*1.25))
    title=norm(out.get('title'))[:70]; teaser=norm(out.get('teaser'))[:220]
    theme=out.get('theme') if out.get('theme') in THEMES else 'town'
    if not title or not teaser: per[au]['walk-dropped']+=1; continue
    walks.append({'id':wid,'city':'plzen','cityName':d['area'],'country':'CZ','lang':'cs','title':title,'theme':theme,'teaser':teaser,'lengthM':d['lengthM'],'author':au,'stops':stops})
    per[au]['walks-ok']+=1
json.dump(walks,open('pack-new.json','w'),ensure_ascii=False,indent=1)
json.dump({'per':per,'issues':issues},open('report.json','w'),ensure_ascii=False,indent=1)
for a,c in per.items(): print(a,dict(c))

import json,urllib.request,urllib.parse,hashlib,re,time,os,concurrent.futures as cf
c=json.load(open('cands.json')); D=json.load(open('dossiers.json'))
want={s['id'][3:] for d in D.values() for s in d['stops']}
out=json.load(open('photos.json'))
todo=[(it['q'],urllib.parse.unquote(it['image'].rsplit('/',1)[1])) for it in c if it['q'] in want and it['image'] and it['q'] not in out]
print('todo',len(todo),flush=True)
UA={'User-Agent':'QuestLayerImport/1.0 (https://questlayer.promptstudio3000.com; walk photos)'}
LIC=[(r'cc-by-sa-4\.0','CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0'),(r'cc-by-sa-3\.0','CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0'),(r'cc-by-sa-2\.5','CC BY-SA 2.5','https://creativecommons.org/licenses/by-sa/2.5'),(r'cc-by-sa-2\.0','CC BY-SA 2.0','https://creativecommons.org/licenses/by-sa/2.0'),(r'cc-by-4\.0','CC BY 4.0','https://creativecommons.org/licenses/by/4.0'),(r'cc-by-3\.0','CC BY 3.0','https://creativecommons.org/licenses/by/3.0'),(r'cc-by-2\.0','CC BY 2.0','https://creativecommons.org/licenses/by/2.0'),(r'cc-zero|cc0','CC0','https://creativecommons.org/publicdomain/zero/1.0/'),(r'pd-self|pd-old|pd-author|public domain|pd-','Public domain',None)]
def clean(a):
  a=re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',a); a=re.sub(r'\[https?://\S+ ([^\]]*)\]',r'\1',a)
  a=re.sub(r'\{\{(?:[Uu]ser|[Cc]reator):?([^}|]*)[^}]*\}\}',r'\1',a); a=re.sub(r'\{\{[^}]*\}\}','',a); a=re.sub(r'<[^>]+>','',a)
  a=re.sub(r'^User:','',a.strip()); return re.sub(r'\s+',' ',a).strip()[:80]
def one(x):
  q,f=x; f=f.replace(' ','_')
  for k in range(6):
    try:
      w=urllib.request.urlopen(urllib.request.Request('https://commons.wikimedia.org/wiki/File:'+urllib.parse.quote(f)+'?action=raw',headers=UA),timeout=30).read().decode('utf8'); break
    except urllib.error.HTTPError as e:
      if e.code==404: return
      time.sleep(5*(k+1))
    except Exception: time.sleep(5)
  else: return
  m=re.search(r'\|\s*[Aa]uthor\s*=\s*(.+)',w); author=clean(m.group(1)) if m else ''
  low=w.lower(); lic=next(((n,u) for p,n,u in LIC if re.search(r'\{\{[^}]*(?:'+p+')',low)),None)
  if not lic: return
  md=hashlib.md5(f.encode()).hexdigest(); ef=urllib.parse.quote(f)
  thumb=f'https://thumb.wikimedia.org/wikipedia/commons/thumb/{md[0]}/{md[:2]}/{ef}/330px-{ef}'+('.png' if f.lower().endswith(('.svg','.tif','.tiff')) else '')
  out[q]={'thumb':thumb,'page':'https://commons.wikimedia.org/wiki/File:'+ef,'author':author or 'Wikimedia Commons','license':lic[0],'licenseUrl':lic[1]}
with cf.ThreadPoolExecutor(3) as ex: list(ex.map(one,todo))
json.dump(out,open('photos.json','w'),ensure_ascii=False)
print('have',sum(1 for q in want if q in out),'of',len(want))

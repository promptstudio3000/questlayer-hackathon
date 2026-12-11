import json,os,re,sys,time,urllib.request,html,concurrent.futures as cf
from html.parser import HTMLParser
os.makedirs('wiki',exist_ok=True)
c=json.load(open('cands.json'))
class P(HTMLParser):
  def __init__(s):
    super().__init__(); s.out=[]; s.cur=None; s.depth=0; s.skip=0; s.h=None
  def handle_starttag(s,t,a):
    a=dict(a)
    if t in('sup','style','script') or (t=='span' and 'mw-editsection' in (a.get('class') or '')) or (t=='table') or (t=='div' and any(k in (a.get('class') or '') for k in ('navbox','reflist','thumb','infobox','hatnote'))): s.skip+=1; s.stk=getattr(s,'stk',[]); s.stk.append(t); return
    if s.skip: 
      if t==s.stk[-1]: s.skip+=1; s.stk.append(t)
      return
    if t in('p','li'): s.cur=[]; s.tag=t
    if t in('h2','h3'): s.h=[]
  def handle_endtag(s,t):
    if s.skip:
      if t==s.stk[-1]: s.skip-=1; s.stk.pop()
      return
    if t in('p','li') and s.cur is not None:
      x=re.sub(r'\s+',' ',''.join(s.cur)).strip()
      if len(x)>40: s.out.append(('p',x))
      s.cur=None
    if t in('h2','h3') and s.h is not None:
      s.out.append(('h',''.join(s.h).strip())); s.h=None
  def handle_data(s,d):
    if s.skip: return
    if s.cur is not None: s.cur.append(d)
    elif s.h is not None: s.h.append(d)
def get(it):
  fn=f"wiki/{it['q']}.json"
  if os.path.exists(fn): return
  url=it['article']
  for i in range(4):
    try:
      r=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'QuestResearch/1.0 (walk research)'}),timeout=30)
      h=r.read().decode('utf8'); break
    except Exception as e:
      time.sleep(5*(i+1)); h=None
  if not h: print('fail',url); return
  m=h.find('mw-parser-output'); p=P(); p.feed(h[m:])
  blocks=[]; 
  for k,x in p.out:
    if k=='h' and x in('Odkazy','Reference','Literatura','Externí odkazy','Související články','Poznámky'): break
    blocks.append([k,x])
  json.dump({'q':it['q'],'url':url,'blocks':blocks},open(fn,'w'),ensure_ascii=False)
with cf.ThreadPoolExecutor(4) as ex: list(ex.map(get,c))

import json
P='/home/user/questlayer-hackathon/server/walks/walks.json'
w=json.load(open(P)); new=json.load(open('pack-new.json'))
ids={x['id'] for x in new}
w['walks']=[x for x in w['walks'] if x['id'] not in ids and not x['id'].startswith('walk-p5-')]+new
w['release']='walks-plzen500-2026-12-12'
w['attribution']=("Facts: the local sources named on each stop; Plzeň region facts: Czech Wikipedia (CC BY-SA 4.0), quoted with a link. "
 "Places: © OpenStreetMap contributors (ODbL), Wikidata (CC0). Photos: Wikimedia Commons, author and licence on each photo. "
 "Walk texts and translations: QuestLayer (Plzeň region batch written half by Claude, half by NEAR AI, marked per walk).")
json.dump(w,open(P,'w'),ensure_ascii=False,indent=1)
print(len(w['walks']),sum(len(x['stops']) for x in w['walks']))

"""Current placement outcomes are visible without becoming prior-year model inputs."""
import json,urllib.request,urllib.parse
from pathlib import Path
base='http://127.0.0.1:8081/api'
def get(path):
    with urllib.request.urlopen(base+path,timeout=30) as r:return json.load(r)['data']
checks=[]
def ok(message):checks.append(message);print('PASS',message,flush=True)
for school,code,subject,score,interval in [
    ('0378','03','历史类',562,[5562,5670]),
    ('0142','A1','物理类',571,[23442,23787])]:
    options=get('/explore/schools/'+school+'/options')['items']
    item=next(o for o in options if o['majorCode']==code and o['subject']==subject)
    placement=item['placement']
    assert placement['year']==2026 and placement['score']==score
    assert placement['type']=='PLACEMENT_MINIMUM' and placement['rankKind']=='SCORE_BAND_INTERVAL'
    assert [placement['rankLow'],placement['rankHigh']]==interval and 'rank' not in placement
    assert all(h['year']<2026 for h in item['history'])
    segments=get('/scores/distribution?year=2026&subject='+urllib.parse.quote(subject))['items']
    segment=next(s for s in segments if s['low']<=score<=s['high'])
    assert [segment['rankLow'],segment['rankHigh']]==interval
    ok(item['school']+' '+code+': current score and corresponding interval correct; prior outcomes kept separate')
    old=get('/catalog/schools/'+school+'/options?year=2025')['items']
    assert all(o.get('placement') is None for o in old)
ok('2026 placement results are not attached to 2025 options')
missing=0;matched=0
for school in ['0001','0140','0141','0142','0145','0378','0320']:
    for item in get('/explore/schools/'+school+'/options')['items']:
        if item.get('placement') is None:missing+=1
        else:
            matched+=1
            assert item['placement']['year']==item['year']==2026
            assert all(h['year']<2026 for h in item['history'])
assert matched>0 and missing>0
assert next(o for o in get('/explore/schools/0320/options')['items'] if o['majorCode']=='2E' and o['subject']=='物理类')['placement'] is None
ok('missing outcomes remain absent instead of being filled with estimates')
Path('docs/placement2026-verification.json').write_text(json.dumps({'passed':len(checks),'checks':checks,'matchedInSample':matched,'missingInSample':missing},ensure_ascii=False,indent=2),encoding='utf8')

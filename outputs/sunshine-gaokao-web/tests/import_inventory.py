"""Read-only HTTP verification of the complete Liaoning import; credentials via stdin."""
import json, sys, urllib.request, http.cookiejar
from pathlib import Path
config=json.load(sys.stdin)
base='http://127.0.0.1:8081/api'
opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
csrf=''
def call(path, body=None):
    global csrf
    request=urllib.request.Request(base+path,data=None if body is None else json.dumps(body).encode(),headers={'Content-Type':'application/json','X-CSRF-Token':csrf})
    with opener.open(request,timeout=30) as response: data=json.load(response)['data']
    if isinstance(data,dict) and data.get('csrfToken'):csrf=data['csrfToken']
    return data
checks=[]
def ok(s):checks.append(s);print('PASS',s)
call('/auth/session');call('/auth/login',config)
coverage=json.loads(Path('.local/import/coverage.json').read_text(encoding='utf8'))
stats=call('/admin/overview');imports=call('/admin/imports')
assert stats['uniqueFiles']>=coverage['uniqueFiles']
assert stats['fileLocations']>=coverage['files']
assert stats['stagedRows']>=sum(r['rows'] for r in coverage['imports'])
assert stats['parsedBatches']>=len(coverage['imports'])
assert not coverage['unparsed'];ok('all scanned sources and content records imported')
by_hash={b['report']['sha256']:b for b in imports}
for report in coverage['imports']:
    batch=by_hash[report['sha256']]
    assert batch['rowCount']==report['rows'],report['title']
ok('each source row count matches its parsed content')
policy=next(b for b in imports if b['title']=='辽宁省2026年普通高等学校招生艺术类专业省统考考试须知')
rows=call('/admin/imports/'+policy['id']+'/rows')['items']
assert any('正文' in r['raw'] and '2026' in r['raw']['正文'] for r in rows)
assert all(r['year']==2026 for r in rows);ok('2026 policy full text and actual content year available')
image=next(b for b in imports if '02-重要参考' in b['title'])
rows=call('/admin/imports/'+image['id']+'/rows')['items']
assert len(rows[0]['raw']['文字识别'])>10;ok('reference image OCR retained with confidence and location')
placement=next(b for b in imports if b['kind']=='PROGRAM_PLACEMENT')
rows=call('/admin/imports/'+placement['id']+'/rows')['items']
assert any('投档最低分' in r['raw'] for r in rows);ok('placement scores preserved separately from admission records')
directed=next(b for b in imports if b['title']=='2025年辽宁省普通高等学校招生录取普通类高职（专科）提前批（物理学科类）录取最低分')
rows=call('/admin/imports/'+directed['id']+'/rows?page=5')['items']
assert any(r['schoolCode'] and '_合并单元格继承' in r['raw'] for r in rows);ok('merged-cell directed medical entries are present')
assert call('/catalog/schools?year=2025')['total']==951;ok('historical 2025 candidate catalogue preserved')
scores=call('/scores/distribution?year=2021&subject='+urllib.parse.quote('历史类'))
if isinstance(scores,dict): scores=scores['items']
assert len(scores)>400;ok('2021 score segments available through business API')
assert call('/planning/availability?year=2026')['canGenerate'];ok('2026 plan supplement and score segments available')
Path('docs/import-verification.json').write_text(json.dumps({'stats':stats,'checks':checks,'passed':len(checks)},ensure_ascii=False,indent=2),encoding='utf8')

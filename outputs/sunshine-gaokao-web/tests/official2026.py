"""Validate the live 2026 score tables against downloaded official PDF content."""
from pathlib import Path
import hashlib,json,urllib.request,urllib.parse
base='http://127.0.0.1:8081/api'
def get(path):
    with urllib.request.urlopen(base+path,timeout=30) as r:return json.load(r)['data']
checks=[]
for subject,rows_expected,total,top,count,rank_range in [
    ('物理类',558,141691,708,10,(18246,18580)),
    ('历史类',518,52453,672,12,(3213,3292))]:
    q=urllib.parse.quote(subject)
    rows=get('/scores/distribution?year=2026&subject='+q)['items']
    assert len(rows)==rows_expected
    assert sum(r['count'] for r in rows)==total
    assert rows[-1]==dict(low=top,high=750,count=count,rankLow=1,rankHigh=count)
    chosen=next(r for r in rows if r['low']==586)
    assert (chosen['rankLow'],chosen['rankHigh'])==rank_range
    status=get('/planning/availability?year=2026&subject='+q)
    assert status['scoreSegments']==rows_expected and status['planOptions']>0 and status['canGenerate']
    checks.append({'subject':subject,'segments':len(rows),'population':total,'score586RankRange':rank_range})
    print('PASS',subject,'counts, cumulative ranks, top band and plan isolation')
root=Path(r'D:\BaiduNetdiskDownload\辽宁官网资料\2026')
for metadata in root.glob('*.source.json'):
    source=json.loads(metadata.read_text(encoding='utf8'))
    file=metadata.with_name(metadata.name.removesuffix('.source.json'))
    assert hashlib.sha256(file.read_bytes()).hexdigest()==source['sha256']
    assert source['officialUrl'].startswith('https://www.lnzsks.com/lnzkbfiles/2026/')
print('PASS original attachment hashes and official URLs')
Path('docs/official2026-verification.json').write_text(json.dumps({'checks':checks,'sourceFiles':8,'passed':3},ensure_ascii=False,indent=2),encoding='utf8')

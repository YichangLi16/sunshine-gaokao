from pathlib import Path
import json,re,zipfile,hashlib
from collections import Counter
import openpyxl
B=Path(__file__).parent;ROOT=B.parent.parent;out=ROOT/'outputs/gaokao-documents-20261110'
data=json.loads((B/'update-data.json').read_text(encoding='utf8'))
test=next(out.glob('*测试成绩书*.xlsx'));rtm=next(out.glob('*需求跟踪矩阵*.xlsx'))
report={}
for p in [test,rtm]:
    w=openpyxl.load_workbook(p,data_only=False)
    assert 'codex' not in p.name.lower()
    leaked=[];errors=[]
    for s in w:
        assert all(r.max_row<=1048576 and r.max_col<=16384 for r in s.merged_cells.ranges)
        for row in s:
            for c in row:
                if isinstance(c.value,str) and 'codex' in c.value.lower():leaked.append((s.title,c.coordinate))
                if c.data_type=='e':errors.append((s.title,c.coordinate,c.value))
                if isinstance(c.value,str):assert not re.search(r'sk-[a-zA-Z0-9]{20,}',c.value)
    assert not leaked and not errors
    olddir='gaokao-test-report-20261109' if p==test else 'gaokao-rtm-20261109'
    original=next((ROOT/'outputs'/olddir).glob('*.xlsx'));ow=openpyxl.load_workbook(original)
    assert w.sheetnames==ow.sheetnames
    for s in ow:
        ns=w[s.title];assert ns.freeze_panes==s.freeze_panes
        # All original merges are preserved; only appended evidence regions add merges.
        assert set(map(str,s.merged_cells.ranges))<=set(map(str,ns.merged_cells.ranges))
    expected_images=8 if p==test else 5
    assert sum(len(s._images) for s in w)==expected_images
    report[p.name]={'bytes':p.stat().st_size,'worksheets':len(w.sheetnames),'images':expected_images,'nameChecks':'PASS','xmlReopen':'PASS','nativeLayoutPreserved':'PASS','sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
w=openpyxl.load_workbook(test,data_only=True);s=w['测试项目'];cases={}
for row in range(6,181):
    cid=s.cell(row,2).value.split('\n')[0];assert cid not in cases;cases[cid]=s.cell(row,5).value
assert cases=={c['id']:c['status'] for c in data['cases']}
assert Counter(cases.values())=={'OK':147,'NG':1,'未执行':27}
assert [w['运行'].cell(6,c).value for c in range(2,7)]==[175,147,1,0,27]
req={r[0] for r in data['rows']};assert len(req)==90
trace=w['运行'];assert {trace.cell(i,2).value for i in range(81,171)}==req
for i in range(81,171):
    for col,expected in [(4,'OK'),(6,'notOK')]:
        for cid in re.findall(r'TC-\d{3}',trace.cell(i,col).value or ''):
            assert cid in cases
            assert (cases[cid]=='OK')==(expected=='OK')
r=openpyxl.load_workbook(rtm,data_only=True)['设计用RTM']
assert {r.cell(i,2).value for i in range(6,96)}==req
for i,row in enumerate(data['rows'],6):assert r.cell(i,6).value==row[4]
report['content']={'requirements':90,'cases':175,'OK':147,'NG':1,'notExecuted':27,'blocked':0,'crossReferences':'PASS'}
(B/'final-check.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps(report,ensure_ascii=False,indent=2))

from pathlib import Path
import json,re,zipfile,datetime
from collections import Counter
from openpyxl import load_workbook
B=Path(__file__).parent
D=json.loads((B/'report-data.json').read_text(encoding='utf8'))
L=json.loads((B/'layout.json').read_text(encoding='utf8'))
O=B.parent.parent/'outputs/gaokao-test-report-20261109'
F=O/'阳光高考志愿智能填报系统_测试成绩书_2026-11-09.xlsx'
W=load_workbook(F,data_only=False); V=load_workbook(F,data_only=True)
assert W.sheetnames==['文件封面','测试项目','UI界面','运行']
T=W['测试项目']; rows=list(T.iter_rows(min_row=6,max_row=L['last'],min_col=2,max_col=9,values_only=True))
assert len(rows)==130
ids={r[0].split('\n')[0] for r in rows};assert len(ids)==130
assert Counter(r[3] for r in rows)=={'OK':101,'NG':1,'阻塞':1,'未执行':27}
for r,c in zip(rows,D['cases']):
    assert r[0].split('\n')[0]==c['id'] and r[3]==c['status']
    if c['status'] in ('OK','NG'):assert isinstance(r[4],datetime.datetime) and r[4].date()==datetime.date(2026,11,9)
    else:assert r[4] is None
assert W['文件封面']['A17'].value.date()==datetime.date(2026,11,9)
assert [V['运行'].cell(6,c).value for c in range(2,7)]==[130,101,1,1,27]
assert all(W['运行'].cell(6,c).data_type=='f' for c in range(2,7))
assert T.freeze_panes=='C6';assert len(T.data_validations.dataValidation)==1
assert len(T.conditional_formatting)==1
assert len(W['UI界面']._images)==7
traces=list(W['运行'].iter_rows(min_row=L['traceStart'],max_row=L['traceEnd'],min_col=2,max_col=10,values_only=True))
assert len(traces)==90 and len({r[0] for r in traces})==90
assert {r[0] for r in traces}=={r[0] for r in D['traces']}
raw=(B/'requirements.json').read_text(encoding='utf8')
for r in traces:
    assert r[0] in raw
    for tc in re.findall(r'TC-\d{3}',str(r)):assert tc in ids
for s in W:
    for row in s:
        for cell in row:
            assert cell.data_type!='e',str(cell)
            if isinstance(cell.value,str):
                assert not re.search(r'sk-[A-Za-z0-9]{20,}',cell.value),'Credential pattern in workbook'
                assert not any(x in cell.value for x in ('旧衣回收','车载系统','第xx小组_xxx项目_测试成绩书.xlsxx'))
for p in (O/'evidence').rglob('*'):
    if p.is_file() and p.suffix in ('.json','.xml','.log','.mjs','.py'):
        assert not re.search(r'sk-[A-Za-z0-9]{20,}',p.read_text(encoding='utf8',errors='replace')),'Credential pattern in evidence'
for f in ['junit.json','parser.json','http-current.json','current2026-results.json','official2026-verification.json','import-verification.json','ui.json','visual-review.json','collect.py','ui.mjs']:
    assert (O/'evidence'/f).is_file(),f
assert len(list((O/'evidence/junit').glob('TEST-*.xml')))==5
assert len(list((O/'evidence').glob('ui-*.png')))==7
with zipfile.ZipFile(F) as z:assert len([n for n in z.namelist() if n.startswith('xl/media/')])==7
print(json.dumps({'verified':True,'cases':130,'OK':101,'NG':1,'blocked':1,'notRun':27,'requirements':90,'screenshots':7,'sizeBytes':F.stat().st_size},ensure_ascii=False))

from pathlib import Path
from collections import Counter
import json,re,zipfile
import openpyxl

base=Path(__file__).parent
srs=json.loads((base/'requirements.json').read_text(encoding='utf-8'))
data=json.loads((base/'matrix-data.json').read_text(encoding='utf-8'))
p=base.parent.parent/'outputs/gaokao-rtm-20261109/阳光高考志愿智能填报系统_需求跟踪矩阵_2026-11-09.xlsx'
w=openpyxl.load_workbook(p,data_only=False)
v=openpyxl.load_workbook(p,data_only=True)
s=w['设计用RTM']
ids=[s.cell(r,2).value for r in range(6,96)]
assert len(ids)==90 and len(set(ids))==90
expected=[r[0] for r in srs['tables'][5][1:]]
expected += [r[0] for t in srs['tables'][107:113] for r in t[1:]]
expected += ['DR-%02d'%i for i in range(1,6)]
expected += [r[0] for r in srs['tables'][105][1:]]
assert set(ids)==set(expected),(set(expected)-set(ids),set(ids)-set(expected))
for row in srs['tables'][120][1:]:
    position=ids.index(row[0])+6
    assert row[5] in s.cell(position,4).value,(row[0],row[5])
for i,row in enumerate(data['rows'],6):
    for j,val in enumerate(row,2):
        actual=s.cell(i,j).value
        if j==10: val=val.replace('、','\n')
        assert actual==val,(i,j)
counts={label:dict(Counter(s.cell(r,c).value for r in range(6,96))) for label,c in [('PD',7),('COD',8),('UT',9)]}
for r,label in [(26,'PD'),(27,'COD'),(28,'UT')]:
    for c,symbol in [(2,'○'),(3,'△'),(4,'×')]:
        assert v.worksheets[0].cell(r,c).value==counts[label].get(symbol,0)
assert v.worksheets[0]['H28'].value==90
errors=[]
for ws in v:
    for row in ws:
        for c in row:
            if c.data_type=='e':errors.append((ws.title,c.coordinate,c.value))
assert not errors,errors
text='\n'.join(str(c.value) for ws in w for row in ws for c in row if c.value is not None)
assert not re.search(r'sk-[a-zA-Z0-9]{20,}|旧衣|碳减排|积分商城',text)
with zipfile.ZipFile(p) as z: media=[n for n in z.namelist() if n.startswith('xl/media/')]
assert len(media)==5,media
assert s.data_validations.count>=1
assert len(s.conditional_formatting)>=1
print(json.dumps({'file':str(p),'bytes':p.stat().st_size,'sheets':w.sheetnames,'rows':len(ids),'status':counts,'images':len(media),'freeze':s.freeze_panes,'validations':s.data_validations.count,'conditional_formats':len(s.conditional_formatting),'formula_errors':errors},ensure_ascii=False))
print('All original requirement IDs and 52 acceptance references verified.')

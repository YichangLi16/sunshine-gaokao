from pathlib import Path
root=Path(__file__).resolve().parents[1]/'outputs/sunshine-gaokao-web'
for name in ['README.md','docs/测试记录.md','docs/接口与阶段范围.md']:
 p=root/name;s=p.read_text(encoding='utf-8')
 for a,b in [('105 个','106 个'),('83 个','84 个'),('7 个','8 个'),('7个','8个'),('112,650','134,193'),('|105|','|106|'),('|83|','|84|'),('|7|','|8|')]:s=s.replace(a,b)
 s=s.replace('有关的四个目录','有关的四个目录及根目录的 `辽宁.xlsx`')
 s=s.replace('4,306 条 2022–2025 一分一段记录。','4,306 条 2022–2025 一分一段记录，以及根目录 `辽宁.xlsx` 中 21,543 条综合计划与历史字段记录。')
 p.write_text(s,encoding='utf-8')
p=root/'tests/integration.py';s=p.read_text(encoding='utf-8').replace("overview['uniqueFiles']==83 and overview['fileLocations']==105 and overview['stagedRows']==112650 and overview['parsedBatches']==7","overview['uniqueFiles']==84 and overview['fileLocations']==106 and overview['stagedRows']==134193 and overview['parsedBatches']==8")
s=s.replace("assert len(admin.call('/admin/audit'))>0;", "composite=next(x for x in imports if x['kind']=='COMPOSITE_PLAN_HISTORY');composite_rows=admin.call('/admin/imports/'+composite['id']+'/rows');assert composite_rows['items'][0]['sourceRow']==3 and '2024最低分' in composite_rows['items'][0]['raw'];checks.append('two-row composite header retained with historical fields')\nassert len(admin.call('/admin/audit'))>0;")
p.write_text(s,encoding='utf-8')

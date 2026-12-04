import json,shutil,zipfile,hashlib,xml.etree.ElementTree as E
from pathlib import Path
B=Path(__file__).parent
O=(B.parents[1]/'outputs'/'gaokao-database-design-20261113').resolve()
inspection=O/'阳光高考志愿智能填报系统_数据库表结构.xlsx.inspect.ndjson'
if inspection.exists():
    assert inspection.resolve().parent==O
    inspection.unlink()
assert len(E.parse(O/'阳光高考志愿智能填报系统_ER图.drawio').getroot().findall('diagram'))==9
dest=Path('C:/Users/ROG/Desktop/阳光高考志愿智能填报系统_数据库设计')
if dest.exists():raise RuntimeError('Desktop destination already exists; preserve it.')
shutil.copytree(O,dest)
files=sorted(p for p in dest.rglob('*') if p.is_file())
assert len(files)==23,len(files)
for p in files:
    assert 'codex' not in p.name.lower()
    src=O/p.relative_to(dest)
    assert hashlib.sha256(src.read_bytes()).digest()==hashlib.sha256(p.read_bytes()).digest()
archive=Path(str(dest)+'.zip')
if archive.exists():raise RuntimeError('Archive already exists; preserve it.')
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for p in files:z.write(p,Path(dest.name)/p.relative_to(dest))
with zipfile.ZipFile(archive) as z:assert z.testzip() is None
result={'directory':str(dest),'archive':str(archive),'files':len(files),'zipBytes':archive.stat().st_size,'hashVerified':True}
(B/'delivery.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(result,ensure_ascii=False))

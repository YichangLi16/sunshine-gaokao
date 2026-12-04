"""Scan the user's Liaoning source directory without changing originals.
Workbook content supplies admission years. Duplicate file hashes are parsed once.
Unsupported layouts/documents stay indexed and are listed in coverage.json.
"""
from pathlib import Path
from collections import Counter
import hashlib,json,re,openpyxl,os
root=Path(os.environ.get('GK_SOURCE_ROOT',r'D:\BaiduNetdiskDownload'))
project=Path(__file__).resolve().parents[1]
out=project/'.local'/'import';out.mkdir(parents=True,exist_ok=True)
KNOWN={'25分数线与招生计划','21-24数据','一分一段表'}
EXT={'.xlsx','.xls','.csv','.pdf','.docx','.doc','.txt','.jpg','.jpeg','.png','.zip','.rar'}
def relevant(p):
 rel=p.relative_to(root)
 return '辽宁' in str(rel) or rel.parts[0] in KNOWN

def sha(p):
 h=hashlib.sha256()
 with p.open('rb') as f:
  for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
 return h.hexdigest()
def kind(p):
 n=p.name
 if n=='辽宁.xlsx':return 'COMPOSITE_PLAN_HISTORY'
 if '一分一段' in n:return 'SCORE_SEGMENT'
 if '招生计划' in n:return 'ENROLLMENT_PLAN'
 if '专业' in n and ('分数' in n or '录取' in n):return 'PROGRAM_RECORD'
 if '省控线' in n:return 'CONTROL_LINE'
 if '投档' in n or '院校' in n and ('分数' in n or '录取' in n):return 'INSTITUTION_RECORD'
 return 'POLICY' if p.suffix.lower() in {'.pdf','.docx','.doc'} else 'OTHER'
def text(raw,*names):return next((str(raw[n]).strip() for n in names if raw.get(n) is not None),'')
def integer(v):
 try:
  n=float(v);return int(n) if n.is_integer() else None
 except (TypeError,ValueError):return None
files=[];hashes=set();reports=[];unparsed=[]
for p in sorted(root.rglob('*')):
 if not p.is_file() or p.name.startswith('~$') or p.suffix.lower() not in EXT or not relevant(p):continue
 h=sha(p);selected=p.suffix.lower()=='.xlsx' and h not in hashes
 files.append({'path':str(p),'title':p.stem,'fileType':p.suffix[1:].lower(),'bytes':p.stat().st_size,'sha256':h,'kind':kind(p),'filenameYears':sorted(set(re.findall(r'20\d{2}',p.name))),'selected':selected})
 metadata=p.with_name(p.name+'.source.json')
 if metadata.exists():
  provenance=json.loads(metadata.read_text(encoding='utf-8'))
  if provenance.get('sha256')!=h:raise ValueError('Downloaded source hash changed: '+str(p))
  for key in ('title','officialUrl','announcementUrl','downloadedAt'): 
   if provenance.get(key):files[-1][key]=provenance[key]
 hashes.add(h)
 if not selected and p.suffix.lower()!='.xlsx':unparsed.append({'path':str(p),'reason':'已登记原文件；该格式未转为业务数据'})
with (out/'rows.jsonl.tmp').open('w',encoding='utf-8') as dest:
 for asset in files:
  if not asset['selected']:continue
  p=Path(asset['path']);counts=Counter();subjects=Counter();issues=Counter();rowcount=0;blank=0;unsupported=[]
  try:
   book=openpyxl.load_workbook(p,read_only=True,data_only=True)
   for sheet in book:
    sheet.reset_dimensions();iterator=iter(sheet.iter_rows(values_only=True));prefix=[];headers=None;start=1
    for i in range(15):
     row=next(iterator,None)
     if row is None:break
     values=[str(x).strip().replace('\n','') if x is not None else '' for x in row];prefix.append(values)
     if any(x in values for x in ['年份','招生年份']) and any(x in values for x in ['学校','院校名称','科类','科目','类别','考生类别']):headers=values;start=i+2;break
    if headers is None:
     unsupported.append(sheet.title);continue
    for row_number,row in enumerate(iterator,start):
     if not any(v is not None and str(v).strip() for v in row):blank+=1;continue
     raw={headers[i] or f'未命名列{i+1}':v for i,v in enumerate(row) if i<len(headers)}
     year=integer(text(raw,'年份','招生年份'));year=year if year is not None and 2014<=year<=2035 else None
     subject=text(raw,'科目','科类','考生类别','类别');school=text(raw,'院校名称','学校');code=text(raw,'院校代码','招生代码')
     issue='MISSING_YEAR' if not year else 'MISSING_SCHOOL_CODE' if asset['kind'] not in ['SCORE_SEGMENT','CONTROL_LINE'] and (not school or not code) else None
     record={'sha256':asset['sha256'],'kind':asset['kind'],'sheet':sheet.title,'row':row_number,'year':year,'subject':subject,'batch':text(raw,'批次','录取批次'),'schoolCode':code or None,'schoolName':school or None,'majorCode':text(raw,'专业代码') or None,'majorName':text(raw,'专业','专业全称','专业名称','专业类名') or None,'issue':issue,'raw':raw}
     dest.write(json.dumps(record,ensure_ascii=False,default=str)+'\n');rowcount+=1;counts[str(year)]+=1;subjects[subject]+=1
     if issue:issues[issue]+=1
   book.close()
  except Exception as e:unsupported.append(str(e))
  if unsupported:unparsed.append({'path':str(p),'reason':'部分工作表无可识别的逐行年度/字段结构','sheets':unsupported})
  if rowcount==0:asset['selected']=False
  else:reports.append({'title':asset['title'],'sha256':asset['sha256'],'kind':asset['kind'],'rows':rowcount,'blankRowsIgnored':blank,'years':dict(counts),'subjects':dict(subjects),'issues':dict(issues),'unsupportedSheets':unsupported})
  print(json.dumps({'title':asset['title'],'rows':rowcount,'years':dict(counts),'unsupportedSheets':len(unsupported)},ensure_ascii=False),flush=True)
(out/'rows.jsonl.tmp').replace(out/'rows.jsonl')
(out/'manifest.json').write_text(json.dumps(files,ensure_ascii=False),encoding='utf-8')
summary={'sourceRoot':str(root),'files':len(files),'uniqueFiles':len(hashes),'duplicateLocations':len(files)-len(hashes),'imports':reports,'unparsed':unparsed,'contentYears':sorted({int(y) for r in reports for y in r['years'] if y!='None'})}
(out/'coverage.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in summary.items() if k not in ['imports','unparsed']},ensure_ascii=False))

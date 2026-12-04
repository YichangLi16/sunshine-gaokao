"""Restore template-native styles and print/view metadata lost by XLSX export.
All new cell values and image contents were authored with Artifact Tool.
"""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
from copy import deepcopy
import json,re
from lxml import etree as ET
import openpyxl

B=Path(__file__).parent;d=json.loads((B/'data.json').read_text(encoding='utf8'));out=B.parent.parent/'outputs/gaokao-template-corrected-20261111'
S='http://schemas.openxmlformats.org/spreadsheetml/2006/main'; ns={'s':S}
tag=lambda x:'{'+S+'}'+x
def strings(z):
 if 'xl/sharedStrings.xml' not in z:return []
 return [''.join(t.itertext()) for t in ET.fromstring(z['xl/sharedStrings.xml']).findall('s:si',ns)]
def value(c,ss):
 if c is None:return None
 if c.get('t')=='s':return ss[int(c.find('s:v',ns).text)]
 if c.get('t')=='inlineStr':return ''.join(c.find('s:is',ns).itertext())
 return c.findtext('s:v',default=None,namespaces=ns)
def inline(c,text):
 for x in list(c):c.remove(x)
 c.set('t','inlineStr');t=ET.SubElement(ET.SubElement(c,tag('is')),tag('t'));t.set('{http://www.w3.org/XML/1998/namespace}space','preserve');t.text=text
def restore(k):
 path=out/('阳光高考志愿智能填报系统_'+('测试成绩书'if k=='test'else'需求跟踪矩阵')+'.xlsx')
 with ZipFile(d['templates'][k]['path'])as z:original={n:z.read(n)for n in z.namelist()}
 with ZipFile(path)as z:edited={n:z.read(n)for n in z.namelist()}
 oldss=strings(original);newss=strings(edited)
 edited['xl/styles.xml']=original['xl/styles.xml']
 for n in original:
  if n.startswith('xl/theme/'):edited[n]=original[n]
 for i,name in enumerate(d['templates'][k]['sheets'],1):
  p=f'xl/worksheets/sheet{i}.xml';a=ET.fromstring(original[p]);b=ET.fromstring(edited[p])
  # Preserve the complete original geometry, display settings and page setup.
  for nameTag in ['sheetPr','sheetViews','sheetFormatPr','cols','sheetProtection','autoFilter','printOptions','pageMargins','pageSetup','headerFooter','rowBreaks','colBreaks']:
   for el in b.findall('s:'+nameTag,ns):b.remove(el)
   item=a.find('s:'+nameTag,ns)
   if item is not None:b.append(deepcopy(item))
  oldCells={c.get('r'):c for c in a.findall('.//s:sheetData/s:row/s:c',ns)}
  for c in b.findall('.//s:sheetData/s:row/s:c',ns):
   address=c.get('r');match=re.fullmatch(r'([A-Z]+)(\d+)',address);col,r=match[1],int(match[2])
   old=oldCells.get(address)
   if old is None:
    if k=='test' and i==2 and r>=55:old=oldCells.get(col+'5')
    elif k=='rtm' and i==3 and r>=48:old=oldCells.get(col+'6')
   c.attrib.pop('s',None)
   if old is not None and old.get('s') is not None:c.set('s',old.get('s'))
   newval=value(c,newss)
   # Keep original rich text runs for unchanged labels.
   if old is not None and old.get('r')==address and newval==value(old,oldss) and old.get('t')=='s':
    si=ET.fromstring(original['xl/sharedStrings.xml']).findall('s:si',ns)[int(old.find('s:v',ns).text)]
    for child in list(c):c.remove(child)
    c.set('t','inlineStr');isnode=ET.SubElement(c,tag('is'))
    for child in si:isnode.append(deepcopy(child))
   elif c.get('t')=='s':inline(c,newval)
  # Template row metadata is retained, with authored heights for longer content.
  oldrows={r.get('r'):r for r in a.findall('s:sheetData/s:row',ns)}
  for r in b.findall('s:sheetData/s:row',ns):
   old=oldrows.get(r.get('r'));height=r.get('ht')
   if old is not None:
    r.attrib.clear();r.attrib.update(old.attrib)
    if height is not None:r.set('ht',height);r.set('customHeight','1')
  if k=='rtm' and i==3:
   for el in b.findall('s:dataValidations',ns):b.remove(el)
   dv=deepcopy(a.find('s:dataValidations',ns))
   for x in dv:
    if x.get('type')=='list':x.set('sqref','G6:I95')
   b.append(dv)
   # The template legend retains its own font and border formatting.
   for c in b.findall('s:sheetData/s:row[@r="97"]/s:c',ns):
    old=oldCells.get(re.sub(r'97$','49',c.get('r')))
    if old is not None and old.get('s'):c.set('s',old.get('s'))
  order=['sheetPr','dimension','sheetViews','sheetFormatPr','cols','sheetData','sheetCalcPr','sheetProtection','protectedRanges','scenarios','autoFilter','sortState','dataConsolidate','customSheetViews','mergeCells','phoneticPr','conditionalFormatting','dataValidations','hyperlinks','printOptions','pageMargins','pageSetup','headerFooter','rowBreaks','colBreaks','customProperties','cellWatches','ignoredErrors','smartTags','drawing','legacyDrawing','legacyDrawingHF','picture','oleObjects','controls','webPublishItems','tableParts','extLst']
  ordered=sorted(list(b),key=lambda el:order.index(ET.QName(el).localname)if ET.QName(el).localname in order else 999)
  for el in list(b):b.remove(el)
  for el in ordered:b.append(el)
  edited[p]=ET.tostring(b,xml_declaration=True,encoding='utf-8',standalone=True)
 # Preserve workbook print titles and view metadata if the template includes them.
 wa=ET.fromstring(original['xl/workbook.xml']);wb=ET.fromstring(edited['xl/workbook.xml'])
 for label in ['bookViews','definedNames']:
  old=wa.find('s:'+label,ns);new=wb.find('s:'+label,ns)
  if new is not None:wb.remove(new)
  if old is not None:
   cp=deepcopy(old)
   if label=='definedNames':
    for x in list(cp):
     if not x.get('name','').startswith('_xlnm.Print_'):cp.remove(x)
   wb.append(cp)
 order=['fileVersion','fileSharing','workbookPr','workbookProtection','bookViews','sheets','functionGroups','externalReferences','definedNames','calcPr','oleSize','customWorkbookViews','pivotCaches','smartTagPr','smartTagTypes','webPublishing','fileRecoveryPr','webPublishObjects','extLst']
 kids=sorted(list(wb),key=lambda e:order.index(ET.QName(e).localname)if ET.QName(e).localname in order else 999)
 for x in list(wb):wb.remove(x)
 for x in kids:wb.append(x)
 edited['xl/workbook.xml']=ET.tostring(wb,xml_declaration=True,encoding='utf-8',standalone=True)
 if 'docProps/core.xml'in edited:
  core=ET.fromstring(edited['docProps/core.xml'])
  for el in core:
   if ET.QName(el).localname in ['creator','lastModifiedBy']:el.text='方羽林' if k=='test' else '李祎畅'
  edited['docProps/core.xml']=ET.tostring(core,xml_declaration=True,encoding='utf-8',standalone=True)
 with ZipFile(path,'w',ZIP_DEFLATED)as z:
  for n,v in edited.items():z.writestr(n,v)
 # Read-only semantic checks on the final saved file.
 a=openpyxl.load_workbook(d['templates'][k]['path']);b=openpyxl.load_workbook(path)
 assert a.sheetnames==b.sheetnames
 result=[]
 for s in a:
  t=b[s.title];assert str(s.column_dimensions)==str(t.column_dimensions),(s.title,'column geometry')
  assert str(s.page_setup)==str(t.page_setup),(s.title,'page settings')
  assert str(s.sheet_view)==str(t.sheet_view),(s.title,'view settings')
  sample=0
  for row in list(s)[:48]:
   for c in row:
    if c.has_style:
     q=t[c.coordinate]
     # Check all native style components rather than engine-specific style indices.
     for attr in ['font','fill','alignment','border','number_format','protection']:
      assert str(getattr(c,attr))==str(getattr(q,attr)),(s.title,c.coordinate,attr)
     sample+=1
  result.append({'sheet':s.title,'styleCellsVerified':sample,'columns':'identical','pageSetup':'identical','view':'identical'})
 text='\n'.join(str(c.value)for s in b for row in s for c in row if c.value is not None)
 assert not re.search('Codex|待复核|待确认|待补充|当前交付|验收签认',text,re.I)
 if k=='test':
  s=b['测试项目'];assert sum(s[f'AM{r}'].value=='OK'for r in range(5,180))==147
  assert sum(s[f'AM{r}'].value=='NG'for r in range(5,180))==1
  assert sum(s[f'AM{r}'].value is None for r in range(5,180))==27
  assert s['B179'].value==175
  for r in range(5,180):assert s.row_dimensions[r].height>=75
 else:assert b['设计用RTM']['B95'].value==90
 return result
checks={k:restore(k)for k in ['test','rtm']}
(B/'format-verification.json').write_text(json.dumps(checks,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps(checks,ensure_ascii=False))

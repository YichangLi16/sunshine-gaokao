from pathlib import Path
import re, json, hashlib
from docx import Document
from pypdf import PdfReader
from PIL import Image,ImageDraw
here=Path(__file__).parent
doc=Document(here/'outline.docx'); desk=Path.home()/'Desktop'
source=Document(next(desk.glob('*需求定义书*.docx')))
fr=set(re.findall(r'FR-M\d+-\d+','\n'.join(p.text for p in source.paragraphs)))
model=json.loads((here.parent.parent/'work/database-review/model.json').read_text(encoding='utf8'))
body=[(p.style.name,p.text) for p in doc.paragraphs]
rowtext=['|'.join(c.text for c in row.cells) for t in doc.tables for row in t.rows]
full='\n'.join(s for _,s in body)+'\n'+'\n'.join(rowtext)
assert fr <= set(re.findall(r'FR-M\d+-\d+',full)), sorted(fr-set(re.findall(r'FR-M\d+-\d+',full)))
assert not any(v in full for v in ['TRAIN-SHOWCASE','优秀项目展示','项目图片表','教师端','版权必究'])
assert len(doc.inline_shapes)==18
assert len([p for sty,p in body if sty=='Heading 1'])==6
dbtables=[t for t in doc.tables if [c.text for c in t.rows[0].cells]==['字段','类型','约束','键','说明']]
assert len(dbtables)==len(model['tables'])==41
for t,spec in zip(dbtables,model['tables']):assert [r.cells[0].text for r in t.rows[1:]]==[c['name'] for c in spec['columns']]
pdf=PdfReader(here/'outline.pdf')
assert int(doc.tables[0].cell(0,1).text)==len(pdf.pages)
assert all(len(pg.extract_text().strip())>30 for pg in pdf.pages)
base=here/'approved'; files=sorted(base.glob('page-*.png'))
assert len(files)==len(pdf.pages)
for group in range(0,len(files),24):
    batch=files[group:group+24];width=195;height=284
    out=Image.new('RGB',(width*6,height*((len(batch)+5)//6)),'#ddd')
    for idx,f in enumerate(batch):
        im=Image.open(f);im.thumbnail((width-3,height-14));out.paste(im,(idx%6*width,idx//6*height));ImageDraw.Draw(out).text((idx%6*width+70,idx//6*height+height-14),str(group+idx+1),fill='black')
    out.save(base/f'contact-{group//24}.jpg')
print({'pages':len(files),'sections':len(doc.sections),'figures':len(doc.inline_shapes),'functions':len(fr),'fields':sum(len(t.rows)-1 for t in dbtables),'dbtables':len(dbtables)})

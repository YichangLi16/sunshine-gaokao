import json,xml.etree.ElementTree as E,zipfile,re
from pathlib import Path
from PIL import Image,ImageOps,ImageDraw,ImageFont
B=Path(__file__).parent
O=B.parents[1]/'outputs'/'gaokao-database-design-20261113'
m=json.loads((B/'model.json').read_text(encoding='utf-8'))
ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
headers=['类型','大小','名称','非空','默认值','补充','描述','扩展','左','类型','右','List显示','特殊取值描述','追加日期','追加原因']
checks=[]
with zipfile.ZipFile(O/'阳光高考志愿智能填报系统_数据库表结构.xlsx') as z:
    wb=E.fromstring(z.read('xl/workbook.xml'));sheets=wb.findall('s:sheets/s:sheet',ns)
    assert [s.attrib['name'] for s in sheets]==[t['name'] for t in m['tables']]
    ss=[]
    if 'xl/sharedStrings.xml' in z.namelist():
        ss=[''.join(e.itertext()) for e in E.fromstring(z.read('xl/sharedStrings.xml'))]
    for i,t in enumerate(m['tables'],1):
        r=E.fromstring(z.read(f'xl/worksheets/sheet{i}.xml'))
        cells={c.attrib['r']:c for c in r.findall('.//s:sheetData/s:row/s:c',ns)}
        def value(ref):
            c=cells.get(ref)
            if c is None:return ''
            if c.attrib.get('t')=='inlineStr':return ''.join(c.find('s:is',ns).itertext())
            v=c.find('s:v',ns)
            if v is None:return ''
            return ss[int(v.text)] if c.attrib.get('t')=='s' else v.text
        assert [value(chr(ord('B')+j)+'4') for j in range(15)]==headers,t['name']
        assert [value('D'+str(j+5)) for j in range(len(t['columns']))]==[c['name'] for c in t['columns']],t['name']
        assert value('A'+str(len(t['columns'])+7))=='END',t['name']
        merges={e.attrib['ref'] for e in r.findall('s:mergeCells/s:mergeCell',ns)}
        assert {'C2:D2','C3:D3','E2:G2','E3:G3','H2:N2','H3:N3'}<=merges,t['name']
        checks.append({'sheet':t['name'],'columns':len(t['columns']),'headersAndFieldsCorrect':True})
drawio=E.parse(O/'阳光高考志愿智能填报系统_ER图.drawio').getroot()
assert len(drawio.findall('diagram'))==9
fks=[f['name'] for t in m['tables'] for f in t['fks']]
edge_ids=[e.attrib['id'] for d in drawio.findall('diagram')[1:] for e in d.findall('.//mxCell') if e.attrib.get('edge')=='1']
assert sorted(edge_ids)==sorted(fks)
sql=(O/'阳光高考志愿智能填报系统_数据库.sql').read_text(encoding='utf-8')
assert re.findall(r'CREATE TABLE `([^`]+)`',sql)==[t['name'] for t in m['tables']]
assert not re.search(r'\b(DROP|TRUNCATE)\b',sql,re.I)
result={'workbookSheets':len(checks),'fieldCount':sum(t['columns'] for t in checks),'diagramPages':9,'diagramForeignKeys':len(edge_ids),'sqlTables':41,'passed':True}
(B/'artifact-audit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
q=B/'qa';q.mkdir(exist_ok=True)
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',18)
files=sorted((B/'sheet-previews').glob('*.png'))
for start in range(0,len(files),6):
    canvas=Image.new('RGB',(1520,1890),'#e1e7eb');draw=ImageDraw.Draw(canvas)
    for j,p in enumerate(files[start:start+6]):
        im=Image.open(p).convert('RGB');x=10+(j%2)*755;y=10+(j//2)*625
        draw.text((x+8,y+5),p.stem,fill='#182a3b',font=font)
        # Inspect the header, representative body and END independently at readable scale.
        top=im.crop((0,0,im.width,min(500,im.height)))
        mid_y=max(0,im.height//2-175);mid=im.crop((0,mid_y,im.width,min(mid_y+350,im.height)))
        tail=im.crop((0,max(0,im.height-280),im.width,im.height))
        pieces=[top,mid,tail];pos=y+32
        for piece in pieces:
            piece.resize((735,round(piece.height*735/piece.width))).save(q/'_temp.png') if False else None
            small=piece.resize((735,round(piece.height*735/piece.width)))
            canvas.paste(small,(x,pos));pos+=small.height+8
    canvas.save(q/f'workbook-{start//6+1}.png')
erfiles=sorted((O/'ER图').glob('*.png'))
for start in range(0,len(erfiles),3):
    canvas=Image.new('RGB',(1800,1950),'#e1e7eb');draw=ImageDraw.Draw(canvas)
    for j,p in enumerate(erfiles[start:start+3]):
        im=Image.open(p).convert('RGB');im.thumbnail((1770,600));y=j*650
        draw.text((20,y+5),p.stem,fill='#182a3b',font=font);canvas.paste(im,((1800-im.width)//2,y+35))
    canvas.save(q/f'er-{start//3+1}.png')
print(json.dumps(result))

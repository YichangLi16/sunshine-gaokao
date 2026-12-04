from pathlib import Path
import importlib.util,os,sys
from PIL import Image,ImageDraw
here=Path(__file__).resolve().parent
deps=Path(sys.executable).parent.parent
os.environ['PATH']=str(deps/'native/poppler/Library/bin')+os.pathsep+os.environ['PATH']
skill=Path.home()/'.codex/plugins/cache/openai-primary-runtime/documents/26.1119.11507/skills/documents/render_docx.py'
sp=importlib.util.spec_from_file_location('doc_renderer',skill); r=importlib.util.module_from_spec(sp);sp.loader.exec_module(r)
# The bundle has Poppler but no LibreOffice. Use the PDF from Word's own layout engine.
def word_pdf(doc_path,*args,**kwargs):return (str(Path(doc_path).with_suffix('.pdf')),'Word export')
r.convert_to_pdf=word_pdf
out=here/'pages'
imgs=r.rasterize(str(here/'outline.docx'), str(out), 135, False,False)
for i in range(0,len(imgs),15):
    paths=imgs[i:i+15]; sheet=Image.new('RGB',(5*202,((len(paths)+4)//5)*300),'#c9c9c9');draw=ImageDraw.Draw(sheet)
    for j,p in enumerate(paths):
        im=Image.open(p).convert('RGB');im.thumbnail((198,279));xy=(202*(j%5),300*(j//5));sheet.paste(im,xy);draw.text((xy[0]+72,xy[1]+280),str(i+j+1),fill='black')
    sheet.save(out/f'sheet-{i//15}.jpg')
print('Pages rendered', len(imgs))

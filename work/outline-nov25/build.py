from pathlib import Path
from copy import deepcopy
import json, re
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from PIL import Image,ImageDraw,ImageFont
from content import modules, components
from dbchapter import database

here=Path(__file__).resolve().parent
root=here.parents[1]; desk=Path.home()/'Desktop'
name='阳光高考志愿智能填报系统'; date='2026-11-25'
source=desk/'概要设计说明书.docx'; doc=Document(source)
req=Document(next(desk.glob('*需求定义书*.docx')))
reqs={}
for para in req.paragraphs:
    hit=re.match(r'(FR-(M\d+)-\d+)\s+(.+?)\s*——\s*(.*)',para.text)
    if hit: reqs[hit[1]]=(hit[2],hit[3],hit[4])
model=json.loads((root/'work/database-review/model.json').read_text(encoding='utf8')); tables=model['tables']
ref=Document(source)
old=list(doc.element.body); end=old[-1]
for el in old[21:-1]: doc.element.body.remove(el)
for rel in list(doc.part.rels.values()):
    if rel.reltype.endswith('/image'):doc.part.drop_rel(rel.rId)
def fmt(run,size=10.5,bold=False,font='宋体'):
    run.font.name='Times New Roman';run._element.get_or_add_rPr().rFonts.set(qn('w:eastAsia'),font);run.font.size=Pt(size);run.bold=bold;run.font.color.rgb=RGBColor(0,0,0)
def cover(para,text):
    if para.runs:
        para.runs[0].text=text
        for extra in para.runs[1:]: extra.text=''
    else: para.add_run(text)
for idx,tx in {1:'文档编号：DDS-YGGK-01',2:'项目名称：'+name,3:'项目编号：YGGK',8:name,9:'版本：V1.1',10:date,15:'软件工程综合实训项目组',16:'李祎畅  刘俊锋  郑济坤  隋铠良  方羽林'}.items():cover(doc.paragraphs[idx],tx)
# Use one of the existing blank cover lines for the document kind.
pp=doc.paragraphs[7];pp.alignment=WD_ALIGN_PARAGRAPH.CENTER;fmt(pp.add_run('概要设计说明书'),19,True,'楷体')
for run in doc.paragraphs[8].runs:run.font.size=Pt(38)
table0=doc.tables[0]
for i,tx in [(1,'0'),(3,'0'),(5,'0'),(7,date)]:cover(table0.cell(0,i).paragraphs[0],tx)
cover(table0.cell(1,1).paragraphs[0],'项目组');cover(table0.cell(1,5).paragraphs[0],'（待评审）')
for run in table0.cell(0,7).paragraphs[0].runs:
    run.font.size=Pt(9);run.font.name='Times New Roman'
for p in doc.paragraphs:
    if p._p.xpath('./w:pPr/w:sectPr'):
        sec=p._p.xpath('./w:pPr/w:sectPr')[0]
        el=sec.find(qn('w:type'))
        if el is None: el=OxmlElement('w:type');sec.insert(0,el)
        el.set(qn('w:val'),'nextPage')
def paragraph(text='',center=False,keep=False):
    para=doc.add_paragraph();para.alignment=WD_ALIGN_PARAGRAPH.CENTER if center else WD_ALIGN_PARAGRAPH.LEFT
    pr=para.paragraph_format;pr.space_after=Pt(4);pr.line_spacing=1.2;pr.keep_with_next=keep;pr.keep_together=True;fmt(para.add_run(text))
    if ('接口说明' in text and center) or text=='表字段设计':
        para.runs[-1].bold=True;pr.space_before=Pt(6);pr.space_after=Pt(3);pr.keep_with_next=True
    return para
def heading(level,text,page=False):
    para=doc.add_heading(text,level);para.paragraph_format.page_break_before=page and text not in ('系统结构图','数据库设计','接口设计','修订说明');para.paragraph_format.keep_with_next=True
    para.paragraph_format.space_before=Pt(8);para.paragraph_format.space_after=Pt(5)
    return para
def title(text,page=False):
    para=paragraph(text,True,True);para.paragraph_format.page_break_before=page;fmt(para.runs[0],16,True,'黑体');return para
def grid(headers,rows,widths,size=10):
    # Adjacent OOXML tables merge when opened in Word. Keep each template matrix independent.
    if doc.element.body[-2].tag==qn('w:tbl'):
        pad=doc.add_paragraph();pad.paragraph_format.space_after=Pt(0);pad.paragraph_format.line_spacing=Pt(4);pad.paragraph_format.keep_with_next=True
    vertical=headers[0]=='函数名'
    if '级联规则' in headers:widths=[0.9,2.5,2.51,2.63,1.25,1.87,2.54]
    if headers[:2]==['字段','类型']:widths=[3.15,2.72,2.35,1.12,4.86]

    tab=doc.add_table(rows=1,cols=len(headers));tab.style='Table Grid';tab.alignment=WD_TABLE_ALIGNMENT.CENTER;tab.autofit=False
    for col,width in zip(tab.columns,widths):col.width=Cm(width)
    for i,values in enumerate([headers,*rows]):
        row=tab.rows[0] if i==0 else tab.add_row()
        props=row._tr.get_or_add_trPr();props.append(OxmlElement('w:cantSplit'))
        if i==0:props.append(OxmlElement('w:tblHeader'))
        for cell,text,width in zip(row.cells,values,widths):
            cell.width=Cm(width);cell.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER;para=cell.paragraphs[0]
            para.paragraph_format.space_before=Pt(2);para.paragraph_format.space_after=Pt(2);para.paragraph_format.line_spacing=1.12
            para.paragraph_format.keep_with_next=False;para.paragraph_format.keep_together=True
            head=(cell._tc is row.cells[0]._tc) if vertical else i==0
            para.alignment=WD_ALIGN_PARAGRAPH.CENTER if head else WD_ALIGN_PARAGRAPH.LEFT
            if '级联规则' in headers or headers[:2]==['字段','类型']:
                mar=OxmlElement('w:tcMar')
                for side in ['left','right']:
                    edge=OxmlElement('w:'+side);edge.set(qn('w:w'),'55');edge.set(qn('w:type'),'dxa');mar.append(edge)
                cell._tc.get_or_add_tcPr().append(mar)
            fmt(para.add_run(str(text)),size,head)
            if head:
                shade=OxmlElement('w:shd');shade.set(qn('w:fill'),'E6E6E6' if vertical else 'CCCCCC');cell._tc.get_or_add_tcPr().append(shade)
    return tab
def cap(text):return paragraph(text,True)
def fig(path,width=14):
    para=paragraph('',True,True);para.add_run().add_picture(str(path),width=Cm(width));para.paragraph_format.space_after=Pt(1)
def line(draw,start,end):
    draw.line((start,end),fill='#45627c',width=4)
    x,y=end;draw.polygon([(x-10,y-6),(x,y),(x-10,y+6)],fill='#45627c')
fontfile='C:/Windows/Fonts/msyh.ttc'
def font(size):return ImageFont.truetype(fontfile,size)
def center(draw,x,y,txt,sz=25,limit=365):
    f=font(sz)
    while draw.textlength(txt,font=f)>limit and sz>12:sz-=1;f=font(sz)
    draw.text((x,y),txt,font=f,anchor='mm',fill='#172b43')
def diagram(label,nodes,operations=None):
    count=len(nodes);width=1200; height=224 if operations else 165;pic=Image.new('RGB',(width,height),'white');draw=ImageDraw.Draw(pic)
    outer=8;gap=36;box=(width-2*outer-(count-1)*gap)//count
    for i,node in enumerate(nodes):
        x=outer+i*(gap+box);top=26;bottom=height-26
        draw.rounded_rectangle((x,top,x+box,bottom),radius=6,outline='#4d6881',width=3,fill='#edf4fa')
        if operations:
            center(draw,x+box/2,top+45,node,32);draw.line((x,top+81,x+box,top+81),fill='#7891a5',width=2)
            for k,op in enumerate(operations[i].split(' / ')):center(draw,x+box/2,top+108+29*k,op,24)
        else:
            for k,tx in enumerate(node.split('\n')):center(draw,x+box/2,(top+bottom)/2+(k-(len(node.split('\n'))-1)/2)*30,tx,28 if len(tx)<14 else 21,box-20)
        if i<count-1 and not operations:line(draw,(x+box+2,(top+bottom)//2),(x+box+gap-2,(top+bottom)//2))
        if i<count-1 and operations:
            draw.line((x+box+1,(top+bottom)//2,x+box+gap-1,(top+bottom)//2),fill='#8c9cac',width=3)
    path=here/(label+'.png');pic.save(path);return path
def classfigure(idx,classes):
    pic=Image.new('RGB',(1200,286),'white');draw=ImageDraw.Draw(pic)
    bounds=[(5,65,380,220),(712,2,1196,132),(712,152,1196,282)]
    for frame,(class_name,methods) in zip(bounds,classes):
        left,top,right,bottom=frame
        draw.rectangle(frame,fill='#f4f7fa',outline='#4c6b81',width=3)
        center(draw,(left+right)/2,top+27,class_name,31)
        draw.line((left,top+51,right,top+51),fill='#6f879b',width=2)
        for j,method in enumerate(methods.split(' / ')):center(draw,(left+right)/2,top+77+30*j,'+ '+method,23)
    for offset,y in enumerate([67,217]):
        left=380;mid=470
        draw.line((left,142,mid,142,mid,y,705,y),fill='#516e84',width=3)
        line(draw,(680,y),(708,y));center(draw,590,y-18,'调用',19)
    path=here/f'c{idx}.png';pic.save(path);return path
def erfigure():
    pic=Image.new('RGB',(1200,360),'white');draw=ImageDraw.Draw(pic)
    for tx,x,y in [('1 : N',400,85),('1 : N',789,85),('N : 1',985,181),('N : 1',606,181),('1 : N',203,181)]:
        center(draw,x,y,tx,20)
    entity=[('sys_user','user_id',10,20),('volunteer_plan','plan_id / owner_id',425,20),('plan_item','item_id / plan_id',840,20),('applicant_profile','profile_id / user_id',10,228),('admission_path','path_id',425,228),('admission_option','option_id / path_id',840,228)]
    for nm,cols,x,y in entity:
        draw.rounded_rectangle((x,y,x+350,y+100),radius=6,outline='#4c6b81',fill='#f2f6fa',width=3);center(draw,x+175,y+28,nm,26)
        draw.line((x,y+51,x+350,y+51),fill='#8798a8',width=2);center(draw,x+175,y+74,cols,23)
    for xy in [(360,70,425,70),(775,70,840,70),(185,120,185,228),(600,120,600,228),(1015,120,1015,228)]:draw.line(xy,fill='#4c6b81',width=3)
    path=here/'er-main.png';pic.save(path);return path
def field(para,code,placeholder=''):
    run=para.add_run();a=OxmlElement('w:fldChar');a.set(qn('w:fldCharType'),'begin');run._r.append(a)
    codepart=OxmlElement('w:instrText');codepart.set(qn('xml:space'),'preserve');codepart.text=' '+code+' ';run._r.append(codepart)
    a=OxmlElement('w:fldChar');a.set(qn('w:fldCharType'),'separate');run._r.append(a);para.add_run(placeholder)
    a=OxmlElement('w:fldChar');a.set(qn('w:fldCharType'),'end');para.add_run()._r.append(a)
title('文件修改控制')
revision=deepcopy(ref.tables[1]._tbl)
end.addprevious(revision)
from docx.table import Table
revtable=Table(revision,doc)
for j,row in enumerate([['1','V1.0','建立首版，说明系统模块、数据库与接口。','2026-11-18'],['2','V1.1','补充方案沙盘与双端接口；细化表间关系、数据字典和函数规格。',date]],1):
    for c,v in zip(revtable.rows[j].cells,row):cover(c.paragraphs[0],v)
title('目  录',True);field(paragraph(),'TOC \\o "1-3" \\h \\z','目录')
footer=doc.sections[-1].footer
footer.is_linked_to_previous=False
foot=footer.paragraphs[0];foot.alignment=WD_ALIGN_PARAGRAPH.CENTER;field(foot,'PAGE','2')
heading(1,'文档概述',True);heading(2,'文档目的和范围')
paragraph('编写目的：为阳光高考志愿智能填报系统约定模块职责、数据结构和接口，供开发成员实施、测试成员设计用例及项目组评审使用。')
paragraph('项目背景：辽宁考生需要在相同的报考路径下比较院校与专业。单看院校最低分会掩盖专业、年份、选科与校区差异，因此系统将具体招生选项作为检索、编排和保存的单位。')
paragraph('文档范围：当前实现面向 2026 年辽宁普通类本科，覆盖 Web、原生 Android、Java 服务及管理端。艺术、体育、提前批、征集属于完整设计；各路径须具备相应招生计划、资格和计分规则后开放。系统不向官方平台提交志愿。')
paragraph('核心功能：考生建立档案、查询院校专业与历史位次、生成和调整冲稳保方案，再用沙盘比对其他选择。当前年度已公布的投档结果只支持事后对照，不能作为填报前预测能力的证明。管理端按来源和批次核对资料。')
paragraph('文档组织：第 2 章给出系统分层；第 3 章将需求书 M1 至 M11 归入八个设计模块；第 4 章说明运行库边界与完整设计库；第 5 章描述函数契约；第 6 章记录修订。')
heading(2,'术语/缩略语');grid(['序号','术语/缩略语','说明'],[[i+1,*r] for i,r in enumerate([('SSM','Spring 管理服务及事务；Spring MVC 接收请求；MyBatis 映射数据库操作。'),('招生选项','特定年度和路径下的院校、专业与方向组合；同名不一定同项。'),('同分位次区间','同一分段可能覆盖多名考生，端点不等于考生精确位次。'),('事后参照','使用已经发布的本年投档结果解释匹配，不能当作填报前预测。'),('冻结快照','保存一版方案时保留其输入、条目和解释；读取旧版不触发重新推荐。')])],[1.2,3.1,9.9])
heading(2,'参考文档');grid(['序号','文档名','作者','时间','版本'],[[1,'阳光高考志愿智能填报系统需求定义书','项目组','2026-11-03','V1.0.0'],[2,'数据库表结构、ER 图与建库 SQL','项目组','2026-11-13','数据库设计包'],[3,'Web 与 Android 源代码及验证记录','项目组','2026-11-18','Web / Android 0.1.4'],[4,'概要设计说明书与模块分层、接口设计教学视频','课程资料','—','教学参考']],[1,6.2,2,2.5,2.5])
heading(1,'系统结构图',True);paragraph('系统的两个客户端共用 Java 接口，不共享客户端内存或本地数据库。一次保存先校验身份、版本和条目，再由事务提交；读取采用同一业务服务解释数据口径。')
fig(diagram('arch',['Web React\nAndroid Compose','Spring MVC\n会话与请求校验','业务服务\n资格、推荐、方案','数据访问\nMyBatis / JDBC','数据存储\nMySQL']),14.3);cap('图 2-1  客户端至数据库的调用关系')
grid(['层次','组件与输入输出','边界'],[['表现层','React、Kotlin + Jetpack Compose；输入档案与偏好，输出检索、趋势、草案及冲突提示。','不保存模型密钥，不直接写库。'],['接入层','内嵌 Tomcat、SecurityFilter、Endpoints 等控制器；接收 JSON、建立会话、生成请求标识。','写请求按会话校验 CSRF，管理操作另验角色。'],['业务层','Profiles、PlanningData、Generator、Plans、Assistant；分别处理档案、资料、推荐、版本和问答。','规则先执行；模型只在有效候选及解释范围内工作。'],['数据与外部服务','Store 和专项数据访问组件连接 MySQL。DeepSeek 由 Java 调用；图片由本地索引、缓存或远端资源提供。','数据库是业务事实来源。Redis 属于目标缓存设计。'],['部署','同机 Java 供应 Web 静态文件和 /api；移动端通过模拟器地址或 USB 转发访问同服务。','临时演示入口仅用于考生功能。']],[2.5,6.5,5.2])
heading(1,'模块详细概述',True);paragraph('功能定义表对应需求定义书的功能编号，表示设计覆盖；每节开头说明当前边界。结构图展示从输入到处理和存储的路径，类图列出协作类及其方法。')
for idx,(label,domains,desc,structure,classes,apis) in enumerate(modules,1):
    heading(2,label);paragraph(desc);heading(3,label+'功能定义')
    feature=[(rid,v[1],v[2]) for rid,v in reqs.items() if v[0] in domains.split('、')]
    grid(['序号','功能点','功能点详细说明'],feature,[2.6,3.6,8])
    heading(3,label+'模块结构');fig(diagram('m'+str(idx),structure));cap(f'图 3-{idx*2-1}  {label}结构图')
    grid(['组件（包路径）','职责说明'],components[label],[5.6,8.6])
    heading(3,label+'类图');fig(classfigure(idx,classes));cap(f'图 3-{idx*2}  {label}的协作类与主要操作')
    paragraph(f'表 3-{idx}  {label}接口说明',True,True);grid(['序号','模块名称','接口函数','函数说明'],[[i+1,label,item[0],item[5]] for i,item in enumerate(apis)],[1.1,3.9,3.5,5.7])
database(globals())
heading(1,'接口设计',True);heading(2,'全局变量')
paragraph('对外业务请求统一以 /api 开头。Web 会话使用 Cookie，前端写操作附 X-CSRF-Token；Android 共用 Java 服务，认证凭证由设备侧安全存储处理。下表列出跨模块共享的约定。')
grid(['常量','取值','说明'],[['目标年度','2026','普通本科生成入口使用当年计划与成绩分布。'],['CAPACITY','112','仅适用于本期辽宁普通本科志愿草案。'],['业务响应','data、meta 或 error','失败使用 HTTP 状态和业务错误码，导出返回 JSON 文件。'],['进度','0…6 个阶段','返回已完成阶段、总阶段、状态和百分比。'],['写冲突','HTTP 409','保留客户端编辑，不静默覆写其他端。'],['模型密钥','服务端私有配置','不写入 Web 静态资源、APK 或数据库设计脚本。']],[3.4,3.7,7.1])
heading(2,'模块间接口函数设计');paragraph('以下列出各模块的代表性 HTTP 入口或 Java 内部方法。路由以 /api 为前缀；标为“服务内部方法”或“本机导入命令”的条目不对浏览器直接开放。')
for idx,(label,domains,desc,structure,classes,apis) in enumerate(modules,1):
    heading(3,label)
    for portion in range(0,len(apis),2):
        block=apis[portion:portion+2]
        rows=[[key,*[r[pos] for r in block]] for key,pos in [('文件名',1),('功能概要',2),('参数',3),('返回值',4),('详细说明',5),('使用注意事项',6)]]
        rows.append(['//',*['//' for _ in block]])
        grid(['函数名',*[r[0] for r in block]],rows,[2.8,*[11.4/len(block)]*len(block)])
heading(1,'修订说明',True)
paragraph('V1.0（2026 年 11 月 18 日）：建立系统分层、八个模块、数据库设计与接口基线；记录双端档案、方案的锁定、只读快照与指定版本导出。')
paragraph('V1.1（2026 年 11 月 25 日）：补入 Web 与 Android 0.1.4 的方案沙盘。考生可调整地域、专业和组内排序侧重，预览新增、退出和换位项，确认后另存新案。原案版本变化、试算过期或锁定项与新条件冲突时，服务返回相应错误。')
paragraph('本次修订同时补全设计库各表的用途、键、引用列与级联规则，并按模块补充函数参数、返回值及异常条件。数据库章节对应独立物理设计，不能据此认定全部设计表均已用于运行服务。')
paragraph('按需求定义书第 7.4 节，李祎畅负责项目协调与需求，刘俊锋负责 Web 前端与原型，郑济坤负责后端、数据库与架构，隋铠良负责 Android 开发，方羽林负责测试与配置。')
doc.core_properties.title=name+' 概要设计说明书';doc.core_properties.author='阳光高考项目组';doc.core_properties.subject='软件工程综合实训';doc.core_properties.comments=''
doc.save(here/'outline.docx')

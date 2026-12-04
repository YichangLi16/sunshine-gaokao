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
from content import modules

here=Path(__file__).resolve().parent
root=here.parents[1]; desk=Path.home()/'Desktop'
name='阳光高考志愿智能填报系统'; date='2026-11-18'
source=desk/'概要设计说明书.docx'; doc=Document(source)
req=Document(next(desk.glob('*需求定义书*.docx')))
reqs={}
for para in req.paragraphs:
    hit=re.match(r'(FR-(M\d+)-\d+)\s+(.+?)\s*——\s*(.*)',para.text)
    if hit: reqs[hit[1]]=(hit[2],hit[3],hit[4])
model=json.loads((root/'work/database-review/model.json').read_text(encoding='utf8')); tables=model['tables']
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
for idx,tx in {1:'文档编号：DDS-YGGK-01',2:'项目名称：'+name,3:'项目编号：YGGK',8:name,9:'概要设计说明书',10:'版本：V1.0    '+date,15:'软件工程综合实训项目组',16:'李祎畅  刘俊锋  郑济坤  隋铠良  方羽林'}.items():cover(doc.paragraphs[idx],tx)
for run in doc.paragraphs[8].runs:run.font.size=Pt(30)
for run in doc.paragraphs[9].runs:run.font.size=Pt(20)
for pidx in [4,5,6,7,11,12,13,14,17,18]:
    doc.paragraphs[pidx].paragraph_format.space_after=Pt(0);doc.paragraphs[pidx].paragraph_format.line_spacing=Pt(18)
table0=doc.tables[0]
for i,tx in [(1,'0'),(3,'0'),(5,'0'),(7,date)]:cover(table0.cell(0,i).paragraphs[0],tx)
cover(table0.cell(1,1).paragraphs[0],'项目组');cover(table0.cell(1,5).paragraphs[0],'')
for p in doc.paragraphs:
    if p._p.xpath('./w:pPr/w:sectPr'):
        sec=p._p.xpath('./w:pPr/w:sectPr')[0]
        el=sec.find(qn('w:type'))
        if el is None: el=OxmlElement('w:type');sec.insert(0,el)
        el.set(qn('w:val'),'nextPage')
def paragraph(text='',center=False,keep=False):
    para=doc.add_paragraph();para.alignment=WD_ALIGN_PARAGRAPH.CENTER if center else WD_ALIGN_PARAGRAPH.LEFT
    pr=para.paragraph_format;pr.space_after=Pt(4);pr.line_spacing=1.2;pr.keep_with_next=keep;fmt(para.add_run(text));return para
def heading(level,text,page=False):
    para=doc.add_heading(text,level);para.paragraph_format.page_break_before=page;para.paragraph_format.keep_with_next=True
    para.paragraph_format.space_before=Pt(8);para.paragraph_format.space_after=Pt(5)
    return para
def title(text,page=False):
    para=paragraph(text,True,True);para.paragraph_format.page_break_before=page;fmt(para.runs[0],16,True,'黑体');return para
def grid(headers,rows,widths,size=9):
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
            fmt(para.add_run(str(text)),size,i==0)
            if i==0:
                shade=OxmlElement('w:shd');shade.set(qn('w:fill'),'D8D8D8');cell._tc.get_or_add_tcPr().append(shade)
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
        line(draw,(680,y),(708,y));center(draw,590,y-18,'调用' if idx!=2 or offset==0 else '读取',19)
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
grid(['修改编号','版本','修改条款及内容','修改日期'],[['1','V1.0','依据需求定义书、Web 与 Android 实现和数据库设计，建立第一版概要设计。',date],*([['','','','']]*9)],[1.8,1.5,8.1,2.8],10)
title('目  录',True);field(paragraph(),'TOC \\o "1-2" \\h \\z','目录')
footer=doc.sections[-1].footer
footer.is_linked_to_previous=False
foot=footer.paragraphs[0];foot.alignment=WD_ALIGN_PARAGRAPH.CENTER;field(foot,'PAGE','2')
heading(1,'文档概述',True);heading(2,'文档目的和范围')
paragraph('本说明书供项目组开发、测试和课程评审使用，说明如何把辽宁考生的档案、招生选项与志愿草案联系起来。考生在 Web 或 Android 填写成绩与选科，以同一账号获取同一套方案；管理端承担资料导入和来源追踪。系统不向官方志愿平台提交数据。')
paragraph('实现基线为 2026 年辽宁普通类本科。往年录取用于趋势分析；已公布的当年投档结果可供事后参照。艺术、体育、提前批、征集及跨路径约束属于完整设计，须具备各路径计划、资格、公式与发布版本后逐项开放。')
paragraph('需求书分为 M1 至 M11，本说明书把相互调用的功能归为八个设计模块。第 3 章说明功能、类与职责；第 4 章给出完整目标数据库及运行库边界；第 5 章列出核心接口契约。')
heading(2,'术语/缩略语');grid(['序号','术语/缩略语','说明'],[[i+1,*r] for i,r in enumerate([('SSM','Spring 管理服务及事务；Spring MVC 接收请求；MyBatis 映射数据库操作。'),('招生选项','特定年度和路径下的院校、专业与方向组合；同名不一定同项。'),('同分位次区间','同一分段可能覆盖多名考生，端点不等于考生精确位次。'),('事后参照','使用已经发布的本年投档结果解释匹配，不能当作填报前预测。'),('冻结快照','保存一版方案时保留其输入、条目和解释；读取旧版不触发重新推荐。')])],[1.2,3.1,9.9])
heading(2,'参考文档');grid(['序号','文档名','作者','时间','版本/标识'],[[1,'阳光高考志愿智能填报系统需求定义书','项目组','2026-11-03','V1.0.0'],[2,'数据库表结构、ER 图与建库 SQL','项目组','2026-11-13','数据库设计包'],[3,'Web 与 Android 源代码及验证记录','项目组','2026-11-18','本期基线'],[4,'概要设计说明书与模块分层、接口设计教学视频','课程资料','—','教学参考']],[1,6.2,2,2.5,2.5])
heading(1,'系统结构图',True);paragraph('系统的两个客户端共用 Java 接口，不共享客户端内存或本地数据库。一次保存先校验身份、版本和条目，再由事务提交；读取采用同一业务服务解释数据口径。')
fig(diagram('arch',['Web React\nAndroid Compose','Spring MVC\n会话与请求校验','业务服务\n资格、推荐、方案','数据访问\nMyBatis / JDBC','数据存储\nMySQL']),14.3);cap('图 2-1  客户端至数据库的调用关系')
grid(['层次','组件与输入输出','边界'],[['表现层','React、Kotlin + Jetpack Compose；输入档案与偏好，输出检索、趋势、草案及冲突提示。','不保存模型密钥，不直接写库。'],['接入层','内嵌 Tomcat、SecurityFilter、Endpoints 等控制器；接收 JSON、建立会话、生成请求标识。','写请求按会话校验 CSRF，管理操作另验角色。'],['业务层','Profiles、PlanningData、Generator、Plans、Assistant；分别处理档案、资料、推荐、版本和问答。','规则先执行；模型只在有效候选及解释范围内工作。'],['数据与外部服务','Store 和专项数据访问组件连接 MySQL。DeepSeek 由 Java 调用；图片由本地索引、缓存或远端资源提供。','数据库是业务事实来源。Redis 属于目标缓存设计。'],['部署','同机 Java 供应 Web 静态文件和 /api；移动端通过模拟器地址或 USB 转发访问同服务。','临时演示入口仅用于考生功能。']],[2.5,6.5,5.2])
heading(1,'模块详细概述',True);paragraph('功能定义表对应桌面需求书的功能编号，表示设计覆盖；每节开头说明当前边界。结构图展示从输入到处理和存储的路径，类图列出协作类及其方法。')
for idx,(label,domains,desc,structure,classes,apis) in enumerate(modules,1):
    heading(2,label);paragraph(desc);heading(3,label+'功能定义')
    feature=[(rid,v[1],v[2].split('；')[0].rstrip('。')+'。') for rid,v in reqs.items() if v[0] in domains.split('、')]
    grid(['序号','功能点','功能点详细说明'],feature,[2.6,3.6,8])
    heading(3,label+'模块结构');fig(diagram('m'+str(idx),structure));cap(f'图 3-{idx*2-1}  {label}结构图')
    grid(['组件（包路径）','职责说明'],[[structure[0],'接收操作者输入，显示查询结果、状态或错误。'],[structure[1],feature[0][1]+'的调用入口与范围检查。'],[structure[2],desc.split('。')[0]+'。'],[structure[3],'向前级提供本模块需要的数据、计算结果或外部能力。']],[5,9.2])
    heading(3,label+'类图');fig(classfigure(idx,classes));cap(f'图 3-{idx*2}  {label}的协作类与主要操作')
    paragraph(f'表 3-{idx}  {label}接口说明',True,True);grid(['序号','模块名称','接口函数','函数说明'],[[i+1,label,item[0],item[5]] for i,item in enumerate(apis)],[1.1,3.9,3.5,5.7])
heading(1,'数据库设计',True);heading(2,'数据库引擎概述')
paragraph('运行系统使用 liaoning_gaokao_dev，包含 16 张业务表及 Flyway 迁移记录表。下文列出的 sunshine_gaokao_design 是依据需求书第 4.2 节建立的独立物理设计：28 张核心表和 13 张支撑表，共 41 表、487 个字段、110 个外键、72 个检查约束。设计库没有代替运行库。')
paragraph('目标引擎 MySQL 8.4 / InnoDB，统一使用 utf8mb4。更新方案时在同一事务检查归属及版本，写入条目与冻结副本。跨端并发以版本决定写入结果；缓存只能提高读性能，不决定方案版本。')
heading(2,'命名规范');grid(['规范项','约定','说明'],[['表名与列名','小写 snake_case','避免同义字段在不同模块承担不同语义。'],['主外键','*_id；组合关系用复合键','账号、档案、路径与版本成组校验。'],['院校与专业代码','字符型','保留前导零和字母代码。'],['缺失值','允许空的业务字段使用 NULL','不把缺失投档分数写作零分。'],['计数口径','planned_count / remaining_count / admitted_count','计划、征集剩余和实际录取人数分别保存。']],[2.8,5.4,6])
heading(2,'实体关系与关联设计');paragraph('下图以方案为主线展示关键关系。账号拥有档案与方案，方案引用招生路径；条目指向当年招生选项，历史结果另行关联。每次保存生成独立版本，不能用当前条目覆盖旧版内容。完整关系分九个视图，随数据库设计包提供。')
fig(erfigure(),14);cap('图 4-1  方案选项与档案的关键关系（框内列出主键及主要外键）')
grid(['主表','从表','外键或关系','说明'],[[t['fks'][0]['table'],t['name'],', '.join(t['fks'][0]['cols']),'父记录可关联多条业务明细。'] for t in tables if t['name'] in ('applicant_profile','applicant_exam_score','enrollment_plan','plan_item','plan_revision','source_location')],[3.6,3.9,3.3,3.4])
heading(2,'数据表清单');paragraph('按完整设计包的表序列出，用途和主键与 SQL 保持一致。字段、外键说明及唯一约束见下一节。')
grid(['序号','表名','中文名','主键'],[(i+1,t['name'],t['label'],'、'.join(t['pk'])) for i,t in enumerate(tables)],[1,5.5,4.4,3.3])
heading(2,'数据表详细设计')
for t in tables:
    heading(3,t['label']+'表（'+t['name']+'）');paragraph(t['description'],keep=True)
    dbrows=[]
    for c in t['columns']:
        k=[]
        if c['name'] in t['pk']:k.append('PK')
        if any(c['name'] in fk['cols'] for fk in t['fks']):k.append('FK')
        if any(c['name'] in uk for uk in t['unique']):k.append('UK')
        cons='可空' if c['nullable'] else '非空'
        if c.get('auto'):cons+='，自增'
        if c.get('default') is not None:cons+='，默认 '+str(c['default'])
        if c.get('generated'):cons+='，生成列'
        dbrows.append([c['name'],c['type'],cons,' / '.join(k) or '—',c['description']])
    grid(['字段','类型','约束','键','说明'],dbrows,[3.6,2.8,1.9,1.2,4.7],8.5)
    if t['unique']:paragraph('唯一键：'+'；'.join('（'+', '.join(keys)+'）' for keys in t['unique'])+'。')
    if t['indexes']:paragraph('普通索引：'+'；'.join('（'+', '.join(keys)+'）' for keys in t['indexes'])+'。')
heading(2,'状态机、索引与外键汇总');paragraph('导入批次先暂存并检查，再生成可发布版本；实际对外可读内容由活动版本指针决定。方案编号与递增版本共同定位一份快照。设计中的完整状态取值由对应 SQL CHECK 约束限定。')
paragraph('按院校／路径、用户／更新时间等查询条件建索引；全库 110 个单列或复合外键约束父子记录及归属。审批通过或发布本身不意味着冻结的旧记录被回写。全关系及字段级约束见 ER 图与 SQL。')
heading(2,'建库建表 SQL');paragraph('用受控的 MySQL 客户端连接独立开发实例，选择数据库设计包中的“阳光高考志愿智能填报系统_数据库.sql”并完整执行。脚本创建独立设计库，先建表、后加外键；重复执行前应另选空库。不要将建库目标改为正在使用的 liaoning_gaokao_dev。')
heading(1,'接口设计',True);heading(2,'全局变量')
paragraph('对外业务请求统一以 /api 开头。Web 会话使用 Cookie，前端写操作附 X-CSRF-Token；Android 共用 Java 服务，认证凭证由设备侧安全存储处理。下表列出跨模块共享的约定。')
grid(['常量或约定','取值','说明'],[['目标年度','2026','普通本科生成入口使用当年计划与成绩分布。'],['CAPACITY','112','仅适用于本期辽宁普通本科志愿草案。'],['业务响应','data、meta 或 error','失败使用 HTTP 状态和业务错误码，导出返回 JSON 文件。'],['进度','0…6 个阶段','返回已完成阶段、总阶段、状态和百分比。'],['写冲突','HTTP 409','保留客户端编辑，不静默覆写其他端。'],['模型密钥','服务端私有配置','不写入 Web 静态资源、APK 或数据库设计脚本。']],[3.4,3.7,7.1])
heading(2,'模块间接口函数设计');paragraph('以下列出各模块的代表性 HTTP 入口或 Java 内部方法。路由以 /api 为前缀；标为“服务内部方法”或“本机导入命令”的条目不对浏览器直接开放。')
for idx,(label,domains,desc,structure,classes,apis) in enumerate(modules,1):
    heading(3,label)
    for portion in range(0,len(apis),2):
        block=apis[portion:portion+2]
        rows=[[key,*[r[pos] for r in block]] for key,pos in [('文件名',1),('功能概要',2),('输入参数',3),('返回值',4),('详细说明',5),('使用注意事项',6)]]
        grid(['函数名',*[r[0] for r in block]],rows,[2.8,*[11.4/len(block)]*len(block)])
heading(1,'修订说明');paragraph('V1.0 对应 2026 年 11 月 18 日的项目基线。数据库章节对应 11 月 13 日独立设计库；未迁移的完整模型和多路径能力不列为已上线功能。本期补入 Web 条目锁定、方案历史列表、只读预览及指定版本 JSON 导出。')
paragraph('需求书 7.4 分工：李祎畅负责项目协调与需求，刘俊锋负责 Web 前端，郑济坤负责后端与数据库，隋铠良负责 Android，方羽林负责测试与配置。后续功能变更须同步修改接口契约、数据字典及相应测试用例。')
paragraph('本期 Web 联调：锁定第 1 项后交换顺序被阻止；保存第 3 版后，导出的第 2 版保留原顺序和当时的锁定状态。预览冻结版本时，当前尚未保存的修改保持不变。')
paragraph('Android 0.1.3 使用同一 Java 接口列出、预览及导出历史版本。移动端已执行 19 项测试，包含 Java 接口联调；本轮未进行真机操作验收。')
doc.core_properties.title=name+' 概要设计说明书';doc.core_properties.author='阳光高考项目组';doc.core_properties.subject='软件工程综合实训';doc.core_properties.comments=''
doc.save(here/'outline.docx')

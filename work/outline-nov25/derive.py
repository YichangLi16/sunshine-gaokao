from pathlib import Path
f=Path(__file__).resolve().parent
s=(f.parent/'outline-nov18'/'build.py').read_text(encoding='utf8')
def section(a,b,new):
    global s
    start=s.index(a); end=s.index(b,start); s=s[:start]+new+s[end:]
s=s.replace("from content import modules","from content import modules, components\nfrom dbchapter import database")
s=s.replace("date='2026-11-18'","date='2026-11-25'")
s=s.replace("old=list(doc.element.body)","ref=Document(source)\nold=list(doc.element.body)")
section('for idx,tx in {1:', 'table0=doc.tables[0]',"""for idx,tx in {1:'文档编号：DDS-YGGK-01',2:'项目名称：'+name,3:'项目编号：YGGK',8:name,9:'版本：V1.1',10:date,15:'软件工程综合实训项目组',16:'李祎畅  刘俊锋  郑济坤  隋铠良  方羽林'}.items():cover(doc.paragraphs[idx],tx)
# Use one of the existing blank cover lines for the document kind.
pp=doc.paragraphs[7];pp.alignment=WD_ALIGN_PARAGRAPH.CENTER;fmt(pp.add_run('概要设计说明书'),19,True,'楷体')
for run in doc.paragraphs[8].runs:run.font.size=Pt(38)
""")
s=s.replace("cover(table0.cell(1,5).paragraphs[0],'')","cover(table0.cell(1,5).paragraphs[0],'（待评审）')")
s=s.replace("def grid(headers,rows,widths,size=9):","""def grid(headers,rows,widths,size=10):
    # Adjacent OOXML tables merge when opened in Word. Keep each template matrix independent.
    if doc.element.body[-2].tag==qn('w:tbl'):
        pad=doc.add_paragraph();pad.paragraph_format.space_after=Pt(0);pad.paragraph_format.line_spacing=Pt(4);pad.paragraph_format.keep_with_next=True
    vertical=headers[0]=='函数名'""")
section('            fmt(para.add_run(str(text)),size,i==0)', '    return tab',"""            head=(cell._tc is row.cells[0]._tc) if vertical else i==0
            if head:para.alignment=WD_ALIGN_PARAGRAPH.CENTER
            fmt(para.add_run(str(text)),size,head)
            if head:
                shade=OxmlElement('w:shd');shade.set(qn('w:fill'),'E6E6E6' if vertical else 'CCCCCC');cell._tc.get_or_add_tcPr().append(shade)
""")
section("grid(['修改编号'", "title('目  录'", """revision=deepcopy(ref.tables[1]._tbl)
end.addprevious(revision)
from docx.table import Table
revtable=Table(revision,doc)
for j,row in enumerate([['1','V1.0','建立首版，说明系统模块、数据库与接口。','2026-11-18'],['2','V1.1','补充方案沙盘与双端接口；细化表间关系、数据字典和函数规格。',date]],1):
    for c,v in zip(revtable.rows[j].cells,row):cover(c.paragraphs[0],v)
""")
s=s.replace('"1-2"', '"1-3"')
section("paragraph('本说明书供", "heading(2,'术语/缩略语')","""paragraph('编写目的：为阳光高考志愿智能填报系统约定模块职责、数据结构和接口，供开发成员实施、测试成员设计用例及项目组评审使用。')
paragraph('项目背景：辽宁考生需要在相同的报考路径下比较院校与专业。单看院校最低分会掩盖专业、年份、选科与校区差异，因此系统将具体招生选项作为检索、编排和保存的单位。')
paragraph('文档范围：当前实现面向 2026 年辽宁普通类本科，覆盖 Web、原生 Android、Java 服务及管理端。艺术、体育、提前批、征集属于完整设计；各路径须具备相应招生计划、资格和计分规则后开放。系统不向官方平台提交志愿。')
paragraph('核心功能：考生建立档案、查询院校专业与历史位次、生成和调整冲稳保方案，再用沙盘比对其他选择。当前年度已公布的投档结果只支持事后对照，不能作为填报前预测能力的证明。管理端按来源和批次核对资料。')
paragraph('文档组织：第 2 章给出系统分层；第 3 章将需求书 M1 至 M11 归入八个设计模块；第 4 章说明运行库边界与完整设计库；第 5 章描述函数契约；第 6 章记录修订。')
""")
s=s.replace("'版本/标识'","'版本'").replace("'11-18','本期基线'","'11-18','本期基线'").replace("'2026-11-18','本期基线'","'2026-11-18','Web / Android 0.1.4'")
s=s.replace("对应桌面需求书","对应需求定义书").replace("v[2].split('；')[0].rstrip('。')+'。'","v[2]")
s=s.replace("grid(['组件（包路径）','职责说明'],[[structure[0]", "grid(['组件（包路径）','职责说明'],[[structure[0]")
section("    grid(['组件（包路径）','职责说明']", "    heading(3,label+'类图')","    grid(['组件（包路径）','职责说明'],components[label],[5.6,8.6])\n")
s=s.replace("'调用' if idx!=2 or offset==0 else '读取'","'调用'")
section("heading(1,'数据库设计'", "heading(1,'接口设计'", "database(globals())\n")
s=s.replace("'常量或约定','取值'", "'常量','取值'").replace("('输入参数',3)", "('参数',3)")
s=s.replace("        grid(['函数名'", "        rows.append(['//',*['//' for _ in block]])\n        grid(['函数名'")
section("heading(1,'修订说明');", "doc.core_properties.title", """heading(1,'修订说明',True)
paragraph('V1.0（2026 年 11 月 18 日）：建立系统分层、八个模块、数据库设计与接口基线；记录双端档案、方案的锁定、只读快照与指定版本导出。')
paragraph('V1.1（2026 年 11 月 25 日）：补入 Web 与 Android 0.1.4 的方案沙盘。考生可调整地域、专业和组内排序侧重，预览新增、退出和换位项，确认后另存新案。原案版本变化、试算过期或锁定项与新条件冲突时，服务返回相应错误。')
paragraph('本次修订同时补全设计库各表的用途、键、引用列与级联规则，并按模块补充函数参数、返回值及异常条件。数据库章节对应独立物理设计，不能据此认定全部设计表均已用于运行服务。')
paragraph('按需求定义书第 7.4 节，李祎畅负责项目协调与需求，刘俊锋负责 Web 前端与原型，郑济坤负责后端、数据库与架构，隋铠良负责 Android 开发，方羽林负责测试与配置。')
""")
s=s.replace("def cap(text):return paragraph(text,True)", """def cap(text):return paragraph(text,True)""")
s=s.replace("fmt(para.add_run(text));return para","""fmt(para.add_run(text))
    if ('接口说明' in text and center) or text=='表字段设计':
        para.runs[-1].bold=True;pr.space_before=Pt(6);pr.space_after=Pt(3);pr.keep_with_next=True
    return para""")
s=s.replace("pr.keep_with_next=keep;fmt", "pr.keep_with_next=keep;pr.keep_together=True;fmt")
s=s.replace("para.paragraph_format.page_break_before=page;para.paragraph_format.keep_with_next=True", "para.paragraph_format.page_break_before=page and text not in ('系统结构图','数据库设计','接口设计','修订说明');para.paragraph_format.keep_with_next=True")
s=s.replace("    vertical=headers[0]=='函数名'", """    vertical=headers[0]=='函数名'
    if '级联规则' in headers:widths=[0.9,2.5,2.51,2.63,1.25,1.87,2.54]
    if headers[:2]==['字段','类型']:widths=[3.15,2.72,2.35,1.12,4.86]
""")
s=s.replace('if head:para.alignment=WD_ALIGN_PARAGRAPH.CENTER', '''para.alignment=WD_ALIGN_PARAGRAPH.CENTER if head else WD_ALIGN_PARAGRAPH.LEFT
            if '级联规则' in headers or headers[:2]==['字段','类型']:
                mar=OxmlElement('w:tcMar')
                for side in ['left','right']:
                    edge=OxmlElement('w:'+side);edge.set(qn('w:w'),'55');edge.set(qn('w:type'),'dxa');mar.append(edge)
                cell._tc.get_or_add_tcPr().append(mar)''')
s=s.replace("for p in doc.paragraphs:", """for run in table0.cell(0,7).paragraphs[0].runs:
    run.font.size=Pt(9);run.font.name='Times New Roman'
for p in doc.paragraphs:""")
(f/'build.py').write_text(s,encoding='utf8')

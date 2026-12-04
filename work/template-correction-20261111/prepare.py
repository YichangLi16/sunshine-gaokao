from pathlib import Path
import json,re,xml.etree.ElementTree as ET
import openpyxl
from PIL import Image,ImageDraw,ImageFont

B=Path(__file__).parent;ROOT=B.parent.parent;E=ROOT/'work/doc-followup-20261110/evidence'
d=json.loads((ROOT/'work/doc-followup-20261110/update-data.json').read_text(encoding='utf8'))
reqs=json.loads((ROOT/'work/rtm-20261109/requirements.json').read_text(encoding='utf8'))
# Read exact workbook geometry; openpyxl is used only for inspection.
templates={k:next(Path('C:/Users/ROG/Desktop').glob(p)) for k,p in [('test','*_测试成绩书.xlsx'),('rtm','*_需求跟踪矩阵.xlsx')]}
meta={}
for k,p in templates.items():
 w=openpyxl.load_workbook(p);s=w['测试项目' if k=='test' else '设计用RTM']
 meta[k]={'path':str(p),'bodyMerges':[str(x)for x in s.merged_cells if x.min_row==(5 if k=='test' else 6)],'sheets':w.sheetnames}

ui_names=['ui-home.png','ui-schools.png','ui-history.png','ui-score.png','ui-planner.png','ui-delete.png','ui-ai.png','campus-media-20261110.png']
ui_titles=['首页与登录状态','院校检索','专业详情与历史位次','成绩输入与分布曲线','方案生成入口','删除方案确认','AI顾问','校园图片与学校官网']
ui=[]
for i,(f,t) in enumerate(zip(ui_names,ui_titles),1):
 im=Image.open(E/f);ui.append({'path':str(E/f),'title':f'图{i} {t}','width':im.width,'height':im.height})

# Evidence pages contain the retained test output, with no invented execution.
groups=[('J02','Java单元测试',sorted((E/'java-20261110').glob('TEST-*.xml'))),
 ('P01','资料解析测试',[E/'parser.json']),('H01','Java接口测试',[E/'http-current.json']),
 ('H05','2026方案生成与编辑',[E/'current2026-results.json']),('H03','2026一分一段表',[E/'official2026-verification.json']),
 ('H04','资料导入',[E/'import-verification.json']),('P03','新增资料解析',[E/'parser-current.log']),
 ('D02','2026计划与历史入库',[E/'desktop-data-verification.json']),('P02','2026投档与历史隔离',[E/'placement2026-verification.json']),
 ('AI02','AI辅助排序',[E/'desktop-ai-verification.json']),('A01','Android测试',sorted((E/'android-20261110').glob('TEST-*.xml'))),
 ('M02','Web图片测试',[E/'web-media-current.log']),('M01','院校图片与官网',[E/'media-full-audit.json']),
 ('A02','Android构建检查',[E/'android-20261110/lint-results-debug.txt']),('U01','Web交互测试',[E/'ui.json'])]
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',18);big=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',24)
proofs=[];proofmap={}
for n,(key,title,files)in enumerate(groups,1):
 lines=[]
 for p in files:
  if p.suffix=='.xml':
   t=ET.parse(p).getroot();lines.append(p.stem.replace('TEST-',''))
   lines.append('tests='+t.attrib['tests']+'  failures='+t.attrib['failures']+'  errors='+t.attrib['errors'])
   lines.extend(x.attrib['name']+' : '+('NG' if x.find('failure') is not None or x.find('error') is not None else 'OK') for x in t.findall('testcase'))
  elif p.suffix=='.json':
   obj=json.loads(p.read_text(encoding='utf-8-sig'))
   if key=='M01':obj={'summary':obj['summary']}
   if key=='AI02':obj={k:v for k,v in obj.items() if k not in ['plan','items','snapshot']}
   lines.extend(json.dumps(obj,ensure_ascii=False,indent=2).splitlines())
  else:lines.extend(p.read_text(encoding='utf-8-sig',errors='replace').splitlines())
 # Exclude terminal control sequences; keep the actual recorded result text.
 lines=[re.sub(r'\x1b\[[0-9;]*m','',x)for x in lines]
 wrapped=[]
 for line in lines:
  part=''
  for ch in line:
   if font.getlength(part+ch)>1160:wrapped.append(part);part=''
   part+=ch
  wrapped.append(part)
 # Continue tall logs in separate numbered image panels inside the same sheet.
 for j,start in enumerate(range(0,len(wrapped),55)):
  chunk=wrapped[start:start+55];img=Image.new('RGB',(1220,85+len(chunk)*27),'white');dr=ImageDraw.Draw(img)
  label=f'图{n} {title}'+(f'（{j+1}）' if len(wrapped)>55 else '')
  dr.text((24,14),label,font=big,fill='black');dr.line((24,54,1190,54),fill='#888888')
  for q,line in enumerate(chunk):dr.text((24,65+q*27),line,font=font,fill='#111111')
  file=B/f'proof-{n}-{j}.png';img.save(file);proofs.append({'path':str(file),'title':label,'width':img.width,'height':img.height})
 proofmap[key]=f'见运行图{n}'

cases=[]
for i,c in enumerate(d['cases'],1):
 text=c['steps'].replace('前置：','前置条件：');parts=text.split('\n')
 if parts[0].startswith('前置条件：'):pre=parts.pop(0).split('：',1)[1]
 else:
  pre='系统正常启动，测试环境可用。' if c['layer'] not in ['Java单元','资料解析','Android自动化','Web媒体单元'] else '测试夹具和运行环境准备完成。'
 steps='；'.join(parts).replace('步骤1：','1. ').replace('步骤2：','2. ')
 if not re.match(r'\d+[.、]',steps):steps='1. '+steps
 method=f"用例标题：{c['title']}\n前置条件：{pre}\n操作步骤：{steps}"
 result=c['expected']
 if c['status']=='NG':result='1440×1000页面中，学费98000被拆为9800和0两行。'
 done=c['status'] in ['OK','NG']
 proof=''
 if done:
  key=re.match(r'[A-Z]+\d+',c['proof'])
  proof=proofmap.get(key.group() if key else '', '')
  m=re.search(r'ui-[a-z]+\.png',c['proof'])
  if m and m.group()in ui_names:proof=f'见UI界面图{ui_names.index(m.group())+1}'
  if not proof:raise ValueError(c['id']+' missing proof')
 issue=c['issue'] if c['status']=='NG' else None
 cases.append({'number':i,'method':method,'result':result,'status':c['status'] if done else None,'date':c['date'] if done else None,'tester':'方羽林','issue':issue,'proof':proof})

submodules={1:['账号','权限','档案','偏好','账号'],2:['检索','详情','收藏对比','政策公告'],3:['年度规则','选科校验','批次校验','资格说明'],4:['成绩定位','候选匹配','风险分层','推荐解释','偏好排序'],5:['方案管理','方案编辑','方案校验','双端同步','保存导出','方案生成'],6:['历史趋势','历史波动','组合诊断'],7:['政策问答','官网导航','引用核验','模型调用'],8:['资料导入','质量检查','版本发布','规则配置','来源目录'],9:['账号管理','审计日志','运行监测'],10:['招生路径','分类档案','艺术类','体育类','提前批','志愿结构','征集志愿','填报窗口','历史匹配','兼报检查'],11:['时间校验','历史回放','重现审计']}
rows=[]
for i,r in enumerate(d['rows'],1):
 rid,module,_,title,detail,pd,cod,ut,owner,_=r
 desc=detail.splitlines()[0].removeprefix('需求：')
 m=re.match(r'FR-M(\d+)-(\d+)',rid)
 if m:sub=submodules[int(m[1])][int(m[2])-1];module=re.sub(r'^M\d+ ','',module)
 else:sub='质量要求' if rid.startswith('NFR') else '数据规则' if rid.startswith('DR') else '页面交互'
 if rid=='FR-M5-06':desc='动作：按2026年辽宁普通本科计划和考生偏好生成112个志愿位置；规则校验资格和冲稳保，AI辅助合格候选排序，生成后允许修改。'
 if rid=='FR-M11-02':desc='2026年统一查询院校专业；进入具体专业后展示历年录取数据和位次变化曲线。'
 if rid=='FR-M3-03':desc='按2026年对应类别和批次检查志愿单元、数量及重复项；普通本科方案最多112项。'
 if rid=='FR-M7-02':desc='动作：点击学校官网链接打开对应官方网站；院系导航进入相应院系页面。'
 if rid=='NFR-A02':desc='每日备份，恢复点目标不超过24小时，恢复时间目标不超过4小时；在隔离环境恢复MySQL、规则、映射和原始资料，核对账号、方案及版本引用。'
 if rid=='NFR-U01':desc='Web覆盖Chrome、Edge及375至1920像素宽度；Android按机型清单测试登录、档案、推荐、方案编辑、同步和导出，关键状态无截断及不可操作控件。'
 if rid.startswith('UI'):
  descs={
   'UI-01':('账号界面','form','登录与注册','账号和密码输入框，密码以圆点遮蔽。动作：点击登录提交校验，点击注册切换表单，空凭据不可提交。'),
   'UI-02':('报考档案界面','form','成绩与选科','参照图1，输入文化成绩、个人位次和选考科目。动作：输入分数或拖动曲线同步定位同分位次区间，保存到个人档案。'),
   'UI-03':('院校检索界面','search / cards','院校搜索与卡片','参照图2，输入学校或专业关键词，按学校显示校园图片和官网链接。动作：点击学校进入专业列表，搜索无匹配时显示空结果。'),
   'UI-04':('专业详情界面','detail / chart','专业与历年录取','参照图3，显示当年计划、学费、选科和历年位次曲线。动作：悬停或点击年份查看对应数值，当年投档单独显示。'),
   'UI-05':('推荐方案界面','form / actions','偏好与智能生成','参照图4，设置专业、地域、预算和风险倾向。动作：点击生成形成2026方案，可选择相关专业、邻近地区和AI辅助排序。'),
   'UI-06':('推荐方案界面','list / actions','方案编辑与删除','参照图4，展示有序志愿及冲稳保分布。动作：调整顺序、移除、锁定、保存；删除须确认，旧版本保存发生冲突时提示重载。'),
   'UI-07':('推荐方案界面','actions','方案快照与导出','动作：保存时冻结档案及方案版本，导出所选方案；新数据发布后主动刷新并查看版本差异，失败时提示重试。'),
   'UI-08':('AI顾问界面','chat / actions','提问与官网导航','参照图5，输入高考政策或院校专业问题。动作：发送后显示回答，可查看关联来源和官网链接，加载和调用失败分别提示。'),
   'UI-09':('数据管理界面','upload / table','导入与质量检查','动作：上传原始资料、设置字段映射、预览暂存数据；以表格显示错误行和覆盖情况，可定位并修正问题。'),
   'UI-10':('数据管理界面','versions / actions','数据规则发布','展示版本差异、审核及边界测试结果。动作：审核后发布，切换活动版本，必要时回滚至上一有效版本。'),
   'UI-11':('系统管理界面','form / table','账号与来源维护','显示账号角色、状态、来源站点和公告有效期。动作：按权限修改账号状态、维护来源目录及发布公告。'),
   'UI-12':('系统管理界面','logs / status','审计与运行状态','显示操作追踪号、版本、任务失败、模型配额和依赖状态。动作：筛选审计日志，查看任务与异常详情。'),
   'UI-13':('招生路径界面','filters / timeline','类别批次与轮次','显示年度、类别、批次、轮次和填报窗口。动作：切换适用路径，查看征集剩余计划、资格条件和兼报冲突。')}
  module,sub,title,desc=descs[rid]
 rows.append([i,module,sub,title,desc,pd,cod,ut,owner.replace('、','\n'),'李祎畅'])

output={'templates':meta,'cases':cases,'rows':rows,'ui':ui,'proofs':proofs,'rtmImages':[ui[3],ui[1],ui[2],ui[4],ui[6]]}
(B/'data.json').write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({'cases':len(cases),'requirements':len(rows),'proofPanels':len(proofs)},ensure_ascii=False))


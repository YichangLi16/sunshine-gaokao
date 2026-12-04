import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {FileBlob,SpreadsheetFile} from '@oai/artifact-tool';
process.on('uncaughtException',e=>{console.error(e.name+': '+e.message);process.exit(1);});
const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'../..');
const input={rtm:path.join(root,'outputs/gaokao-rtm-20261109/阳光高考志愿智能填报系统_需求跟踪矩阵_2026-11-09.xlsx'),test:path.join(root,'outputs/gaokao-test-report-20261109/阳光高考志愿智能填报系统_测试成绩书_2026-11-09.xlsx')};
if(process.argv.includes('--inspect')){
 for(const [key,file]of Object.entries(input)){
  if(process.argv.includes('--test-only')&&key==='rtm')continue;
  const w=await SpreadsheetFile.importXlsx(await FileBlob.load(file));
  console.log(key,(await w.inspect({kind:'sheet',include:'id,name',maxChars:1800})).ndjson);
  const sheetName=key==='rtm'?'设计用RTM':'测试项目',range=key==='rtm'?'B1:K8':'B1:I8';
  const b=await w.render({sheetName,range,scale:1,format:'png'});
  await fs.writeFile(path.join(here,key+'-before.png'),new Uint8Array(await b.arrayBuffer()));
 }
}else{
 const d=JSON.parse(await fs.readFile(path.join(here,'update-data.json'),'utf8'));
 const out=path.join(root,'outputs/gaokao-documents-20261110');await fs.mkdir(out,{recursive:true});
 const set=(s,a,v)=>s.getRange(a).values=[[v]];
 const merge=(s,a,v)=>{s.mergeCells(a);set(s,a.split(':')[0],v);};
 const units=t=>Array.from(String(t)).reduce((a,c)=>a+(c.charCodeAt(0)>255?2:1),0);
 const lines=(t,width)=>String(t).split('\n').reduce((a,s)=>a+Math.max(1,Math.ceil(units(s)/width)),0);
 const serial=date=>(Date.parse(date+'T00:00:00Z')-Date.UTC(1899,11,30))/86400000;
 const now=serial('2026-11-10');
 const results={};
 const font='Microsoft YaHei';
 const newEvidence=[
  ['J02','Java单元27项','evidence/java-20261110/TEST-*.xml','11月10日留存：原23项与新增特殊资格、投档区间等4项均通过。'],
  ['H05','真实2026接口11项','evidence/current2026-results.json','974院校、两科112项生成、编辑导出删除、偏好及年度/版本保护。'],
  ['D02','计划与历史5项核对','evidence/desktop-data-verification.json','全量15274选项、115937名额、23646条明确关联历史。'],
  ['P02','当年投档4项','evidence/placement2026-verification.json','当年投档与往年录取独立；保留同分位次区间和缺项。'],
  ['P03','资料解析4项','evidence/parser-current.log','11月10日本次重跑通过；内容年份、生源地、计划/录取字段与代码。'],
  ['AI02','真实AI排序留存','evidence/desktop-ai-verification.json','一次DeepSeek APPLIED，33个合格候选；不替代规则和完整RAG验收。'],
  ['A01','Android自动化18项','evidence/android-20261110/TEST-*.xml','7 HTTP＋7 Compose语义＋3媒体＋1真实Java联调；零失败错误跳过。'],
  ['A02','Android构建与Lint','evidence/android-20261110/lint-results-debug.txt','0.1.2 Debug APK 18309886字节，Lint无问题；无真机安装证据。'],
  ['M01','全量图片与官网核对','evidence/media-full-audit.json','974/974主图可用且均有官网；937远程、37原本地，934校有备用图。'],
  ['M02','Web媒体回归3项','evidence/web-media-current.log','11月10日本次重跑通过；规格、备用顺序、安全地址及CDN。']
 ];
 for(const [key,file]of Object.entries(input)){
  if(process.argv.includes('--test-only')&&key==='rtm')continue;
  const w=await SpreadsheetFile.importXlsx(await FileBlob.load(file));
  for(const [typ,sheet,cell,value]of d.clean)if(typ===key)set(w.worksheets.getItem(sheet),cell,value);
  const renders=[];
  if(key==='rtm'){
   const cover=w.worksheets.getItem('需求跟踪矩阵封面'),log=w.worksheets.getItem('变更履历'),rtm=w.worksheets.getItem('设计用RTM');
   set(cover,'C10','RTM-YGGK-V1.1');set(cover,'C11',now);
   set(cover,'A17','当前交付：辽宁2026普通本科Web前后端与原生Android0.1.2共用Java/MySQL。学校专业统一查看历年数据；Android接口已联调，真机验收待完成。');
   set(cover,'A20','数据进展：2026普通本科15274个选项、974个院校代码、115937个计划名额。两科真实112项生成通过；候选不足留缺口，AI仅辅助合格候选排序。');
   set(cover,'A30','PD：设计评审通过记○；COD：完整实现记○；UT：完整需求验收通过记○。部分检查或接口通过仍记△，真机、多类别及专项验收不以单项成功替代。');
   set(cover,'A33','最新证据：27项Java单元、11项2026核心接口、18项Android自动化通过；974所院校主图与官网全量覆盖。本次重跑4项资料解析和3项网页媒体检查。');
   set(cover,'A49','本轮更新39项需求现状及关联证据，未改变90项需求范围。成员责任沿用7.4；组号、设计评审与验收签认仍待项目组补齐。');
   for(const r of [17,20,30,33,49])cover.getRange(`A${r}:H${r+1}`).format.rowHeight=31;
   set(rtm,'B2','RTM-YGGK-V1.1 · 状态基准2026-11-10 · 2026普通本科已接入 · Web与Android共用Java后端，真机待验收');
   d.rows.forEach((row,i)=>{
    const r=i+6;rtm.getRange(`B${r}:K${r}`).values=[row.map((v,j)=>j===8?v.replaceAll('、','\n'):v)];
    rtm.getRange(`B${r}:K${r}`).format.rowHeight=Math.max(84,lines(row[4],88)*14+16,lines(row[2],21)*14+16);
   });
   set(rtm,'B98','证据E1—E11保留历史基线；E12—E16为11月10日补充，详见变更履历。图2为本轮校园图片抽查，其余图注明历史日期。');
   log.getRange('B5:P5').copyFrom(log.getRange('B4:P4'),'all');
   log.getRange('B5:P5').values=[[2,now,'更新39项实现现状，关闭缺2026计划阻塞；补记Android、全目录图片及最新测试证据。需求范围未增删。','RTM-YGGK-V1.1','沿用SRS实际内容','待李祎畅复核',90,0,0,0,null,null,'范围保持90项','更新证据与验收缺口','进入普通本科双端与专项验收']];
   log.getRange('L5').formulas=[['=H5+I5-J5']];log.getRange('M5').formulas=[['=IF(H5=0,"n.a.",SUM(I5:K5)/H5)']];log.getRange('C5').setNumberFormat('yyyy-mm-dd');log.getRange('M5').setNumberFormat('0.0%');log.getRange('B5:P5').format.rowHeight=98;
   set(log,'B6','最新会话约定与进度更新（需求范围未改，原审批记录保留）');
   set(log,'B7','C-01 终端：原先Web先行；按后续要求已建立原生Android0.1.2并接Java后端。18项自动化通过，真机/弱网与系统交互后续验收。');
   set(log,'B12','C-06 数据：新增桌面资料已导入。当前2026普通本科15274选项、974院校代码；资料准确性确认与完整资格、规则发布验收分别记录。');
   set(log,'C26','资料覆盖历史基线\n2026-11-09，已由E12更新');set(log,'K26','原92批次838539条为历史基线；当时缺2026计划，现已解除该数据阻塞。');
   set(log,'B30','本表汇总11月9日与11月10日的留存测试证据。本次仅重跑4项解析和3项Web媒体回归，未重跑全部业务，也未新增付费模型调用。');
   set(log,'B43','1. 2026普通本科真实112项生成已通过；继续完善体检、语种等附加资格及参数评审，不能视为全范围推荐验收。');
   set(log,'B47','5. Android真机、弱网、系统文件导出和进程恢复待验收；Redis、压测、恢复演练及正式签认仍待完成。');
   merge(log,'B53:P53','11月10日补充证据（与测试成绩书编号对应）');log.getRange('B53:P53').format.fill='#9BCBFA';log.getRange('B53:P53').format.font={name:font,size:11,bold:true};
   const ev=[
    ['E12','2026计划与真实生成','D02、H05、P02、AI02','15274选项、23646条历史逐项核对；两科各112项真实生成。投档只独立展示；AI有一次真实APPLIED。'],
    ['E13','Android0.1.2与Java联调','A01、A02','18项测试零失败错误跳过；Lint无问题。双会话档案/方案共享、409、JSON和删除通过；真机未验。'],
    ['E14','974校图片及官网','M01、M02','974校主图与官网齐全，934校有备用图。全量下载解码报告与Web媒体3项；真机Coil渲染仍未验。'],
    ['E15','新资料解析回归','P03','本次重跑4项通过；按内容年份、辽宁生源及字段分组解析，不将预估位次当历史。'],
    ['E16','当前Java单元','J02','27项通过，含特殊资格项排除、投档分缺项和位次区间、模型ID白名单。']
   ];
   ev.forEach(([id,title,refs,note],i)=>{const r=55+i;set(log,`B${r}`,id);merge(log,`C${r}:D${r}`,title);merge(log,`E${r}:J${r}`,refs+'；详见同目录测试成绩书证据索引');merge(log,`K${r}:P${r}`,note);log.getRange(`B${r}:P${r}`).format.rowHeight=63;log.getRange(`B${r}:P${r}`).format.borders={bottom:{style:'thin',color:'#CCD9E8'}};});
   merge(log,'B61:P62','状态边界：招生目录覆盖、图片覆盖、HTTP联调与完整需求验收是不同维度。仍有1项旧截图金额断行缺陷待复验，艺术/体育/提前批/征集、RAG、生产部署与专项测试未全部完成。');
   log.getRange('B61:P62').format.rowHeight=28;
   for(let i=1;i<=5;i++){const s=w.worksheets.getItem('图'+i);const old=s.getRange('A5').values[0][0];if(i!==2)set(s,'A5',String(old).replace('当前缺完整2026计划，未完成真实生成验收。','截至11月10日真实2026生成已通过，见E12；此图保留旧版交互记录。'));}
   const fig=w.worksheets.getItem('图2');fig.deleteAllDrawings();set(fig,'A2','图2  当前院校校园图片抽查');set(fig,'A5','2026-11-10留存截图。974校主图与官网已全量核对；本图仅为一校浏览器展示，覆盖数以E14机器报告为准。');
   const bytes=await fs.readFile(path.join(here,'evidence/campus-media-20261110.png'));const height=Math.round(d.photo.height/d.photo.width*700);
   fig.images.add({dataUrl:`data:${d.photo.mime};base64,${bytes.toString('base64')}`,anchor:{from:{row:7,col:0},extent:{widthPx:700,heightPx:height}}});
   set(fig,'A38','');const footer=10+Math.ceil(height/(20*4/3));merge(fig,`A${footer}:M${footer+1}`,'截图留存：evidence/campus-media-20261110.png。Android实际图片渲染仍待真机验收。');
   renders.push(['需求跟踪矩阵封面','A1:H51','rtm-cover'],['变更履历','B3:P7','rtm-log'],['变更履历','B53:P62','rtm-evidence'],['设计用RTM','B18:K21','rtm-generation'],['设计用RTM','B66:K70','rtm-platform'],['图2',`A1:M${footer+1}`,'rtm-photo']);
   w.recalculate();const base=cover.getRange('B26:D26').values[0];const previous=rtm.getRange('G6').values[0][0];set(rtm,'G6','○');w.recalculate();if(cover.getRange('B26').values[0][0]!==base[0]+1)throw Error('RTM summary does not track status');set(rtm,'G6',previous);w.recalculate();
   results.rtm=(await w.inspect({kind:'table',range:'需求跟踪矩阵封面!A25:H28',include:'values,formulas',tableMaxRows:4,tableMaxCols:8,maxChars:2000})).ndjson;
  }else{
   const cover=w.worksheets.getItem('文件封面'),test=w.worksheets.getItem('测试项目'),run=w.worksheets.getItem('运行'),ui=w.worksheets.getItem('UI界面');
   const last=5+d.cases.length;
   set(cover,'A2','文件编号：YGGK-TEST-20261110-02');set(cover,'A15','版本：V1.1 · 当前进度跟踪');set(cover,'A17',now);
   set(cover,'C28','自动化测试与资料汇编；方羽林负责复核跟踪，项目组审批待签认');
   set(cover,'A35',`截至11月10日：登记${d.cases.length}项用例，${d.counts.OK}项OK、1项旧截图缺陷待复验、27项未执行。2026真实方案数据阻塞已关闭；Android真机等完整范围尚未验收。`);cover.getRange('A35:J36').format.rowHeight=32;
   set(cover,'A39','保留原四个工作表和原用例编号；追加45项检查，复用原始留证日期。统计是各用例最近记录，不代表本次一次性全量执行或最终验收。');cover.getRange('A39:J40').format.rowHeight=30;
   set(test,'B2','模块：辽宁2026 Web、Java、Android与资料/图片');set(test,'D2','类型：单元、真实接口、数据核对及界面检查');set(test,'G2','更新日期：2026-11-10');
   set(test,'B3','OK=该用例断言通过；NG=实测失败；阻塞=缺前提；未执行=未完成该项验证。统计汇总各用例最近留证，不等于90项需求整体验收。');
   set(test,'B4','执行方式：自动化测试或界面检查；方羽林为7.4测试负责人，项目组复核签认待完成。11月9日历史测试保留原日期，11月10日新增/复测单独登记。');
   test.getRange('B3:I4').format.rowHeight=30;
   d.cases.forEach((c,i)=>{
    const r=i+6;if(r>135)test.getRange(`B${r}:I${r}`).copyFrom(test.getRange('B134:I134'),'all');
    const method=`${c.layer}｜${c.title}\n${c.steps.replace(/(^|\n)(\d+)\.\s*/g,'$1步骤$2：')}`;
    const result=`预期：${c.expected}\n实际：${c.actual}`,id=c.id+'\n'+c.refs.join('\n');
    const person=c.status==='OK'||c.status==='NG'?(c.layer==='截图视觉复核'?'界面检查\n方羽林待复核':'自动化测试\n方羽林待复核'):'待执行\n方羽林跟踪';
    test.getRange(`B${r}:I${r}`).values=[[id,method,result,c.status,c.date?serial(c.date):null,person,c.issue,c.proof]];
    test.getRange(`B${r}:I${r}`).format.rowHeight=Math.max(94,Math.max(lines(id,26),lines(method,61),lines(result,81),lines(c.proof,33))*14+18);
   });
   test.getRange(`F6:F${last}`).setNumberFormat('yyyy-mm-dd');test.getRange(`E6:E${last}`).dataValidation={rule:{type:'list',values:['OK','NG','阻塞','未执行']}};
   for(const [v,bg,fg]of [['NG','#FCE6E6','#A02A2A'],['阻塞','#FFF0CC','#805C0B'],['未执行','#EEF0F3','#52616D']])test.getRange(`E136:E${last}`).conditionalFormats.add('containsText',{text:v,format:{fill:bg,font:{color:fg}}});
   set(run,'B1','截至11月10日的运行结果与需求覆盖');
   set(run,'B3','基准：2026-11-10；保留11月9日历史用例日期，追加最新Java、实际2026数据、Android和全目录图片证据。');
   run.getRange('B6').formulas=[[`=COUNTA('测试项目'!B6:B${last})`]];
   for(const [col,state]of [['C','OK'],['D','NG'],['E','阻塞'],['F','未执行']])run.getRange(col+'6').formulas=[[`=COUNTIF('测试项目'!E6:E${last},"${state}")`]];
   set(run,'B8','最近留存：Java27、2026接口11、计划核对5、投档4、Android18项通过。本次另重跑解析4和Web媒体3项。部分断言跨用例复用，不将这些数量相加称作独立验收总数。');run.getRange('B8:F9').format.rowHeight=32;
   set(run,'B11','原BLOCK-01已关闭：2026普通本科实际计划与分段就绪，两科各112项生成、编辑、导出及删除通过。附加资格、预览锁定重生成、Android真机及多类别等仍见遗留项。');run.getRange('B11:J12').format.fill='#F2F6FB';run.getRange('B11:J12').format.rowHeight=29;
   set(run,'C16','Windows本机；Java17、传统SSM/MySQL、React/Vite；原生Kotlin/Compose。开发服务为本机HTTP。');
   set(run,'C17','Web历史复测Chrome 1440×1000；Android API26起、target35，Robolectric API34语义环境。未连接真机，语义检查不代表视觉与性能验收。');run.getRange('B17:J17').format.rowHeight=40;
   set(run,'C18','Java最近27项JUnit及Web构建通过；Android0.1.2 Debug APK存在，18项自动化和Lint通过。正式签名及干净机部署待验。');run.getRange('B18:J18').format.rowHeight=40;
   set(run,'C20','未测/待补：P95负载、备份恢复、Redis、Android真机/弱网、完整政策RAG、全类别批次与生产安全。真实AI排序有一次留证，本次未增加付费调用。');run.getRange('B20:J20').format.rowHeight=40;
   set(run,'C23','11月9日构建指纹保留于原证据；本轮最新报告文件哈希见 evidence/manifest-20261110.json，不将旧JAR哈希作为当前构建。');
   set(run,'B28','历史证据索引（J01—V01为11月9日基线；J02等11月10日证据见本表下方）');
   set(run,'C31','11月9日解析11项');set(run,'C32','11月9日HTTP36项');set(run,'C33','11月9日年度8项');set(run,'C36','11月9日Web交互11项');
   set(run,'G33','旧报告保留当时缺计划行为；当前正常生成见H05，组件缺项保护见A01。');
   set(run,'G38','沿用原工程和7.4职责；当前实现以11月10日补充证据为准。');
   set(run,'G39','BUG-01为11月9日金额断行缺陷；本次未复验该位置，继续保留未关闭。');
   d.gaps.forEach(([id,title,note,state],i)=>{const r=47+i;set(run,`B${r}`,id);set(run,`C${r}`,title);set(run,`E${r}`,note);set(run,`J${r}`,state);run.getRange(`B${r}:J${r}`).format.rowHeight=Math.max(45,lines(note,110)*14+16);});
   d.traces.forEach(([id,name,passed,pending,state,gap],i)=>{
    const r=81+i;const passText=passed.split('、').reduce((s,v,k)=>s+(k?(k%4===0?'\n':'、'):'')+v,'');
    set(run,`B${r}`,id);set(run,`C${r}`,name);set(run,`D${r}`,passText);set(run,`F${r}`,pending.replaceAll('、','\n'));set(run,`G${r}`,state);set(run,`H${r}`,gap);
    run.getRange(`B${r}:J${r}`).format.rowHeight=Math.max(58,Math.max(lines(passText,54),lines(pending.replaceAll('、','\n'),24),lines(gap,63),lines(name,24))*14+16);
   });
   merge(run,'B174:J174','11月10日新增与更新证据索引');run.getRange('B174:J174').format.fill='#9BCBFA';run.getRange('B174:J174').format.font={name:font,size:11,bold:true};
   newEvidence.forEach(([id,label,file,note],i)=>{const r=176+i;set(run,`B${r}`,id);set(run,`C${r}`,label);merge(run,`D${r}:F${r}`,file);merge(run,`G${r}:J${r}`,note);run.getRange(`B${r}:J${r}`).format.rowHeight=53;run.getRange(`B${r}:J${r}`).format.borders={bottom:{style:'thin',color:'#CDD7E1'}};});
   merge(run,'B188:J189','本次更新保留TC-001—TC-130，追加TC-131—TC-175。TC-107原数据阻塞关闭；TC-102范围明确为真机与弱网。147项OK中包含既有历史检查，未执行仍27项，旧截图缺陷1项未关闭。');
   run.getRange('B188:J189').format.rowHeight=28;
   merge(ui,'A341:M341','图8  2026年院校图片展示抽查');ui.getRange('A341:M341').format.font={name:font,size:16,bold:true};ui.getRange('A341:M341').format.rowHeight=33;
   merge(ui,'A343:M344','2026-11-10截图留存，关联TC-172—TC-174与M01。974院校图片全量核验见机器清单；单张截图不代表Android真机渲染验收。');
   const image=await fs.readFile(path.join(here,'evidence/campus-media-20261110.png'));const height=Math.round(d.photo.height/d.photo.width*700);
   ui.images.add({dataUrl:`data:${d.photo.mime};base64,${image.toString('base64')}`,anchor:{from:{row:346,col:0},extent:{widthPx:700,heightPx:height}}});
   const foot=349+Math.ceil(height/(20*4/3));merge(ui,`A${foot}:M${foot}`,'原始证据：evidence/campus-media-20261110.png；图1—图7为11月9日历史留存。');
   renders.push(['文件封面','A1:J46','test-cover'],['测试项目','B107:I112','test-closure'],['测试项目','B158:I162','test-android'],['测试项目','B177:I180','test-media'],['运行','B1:J25','test-summary'],['运行','B81:J85','test-trace'],['运行','B174:J189','test-proofs'],['UI界面',`A341:M${foot}`,'test-photo']);
   w.recalculate();set(test,'E6','NG');w.recalculate();if(run.getRange('C6').values[0][0]!==146||run.getRange('D6').values[0][0]!==2)throw Error('Test summary status formula failed');set(test,'E6','OK');w.recalculate();
   results.test=(await w.inspect({kind:'table',range:'运行!B5:F6',include:'values,formulas',tableMaxRows:2,tableMaxCols:5,maxChars:1200})).ndjson;
  }
  w.recalculate();
  const errors=await w.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!',options:{useRegex:true,maxResults:50},maxChars:1800});
  console.log(key+' FORMULAS',errors.ndjson);results[key+'Errors']=errors.ndjson;
  const finalFile=path.join(out,`阳光高考志愿智能填报系统_${key==='rtm'?'需求跟踪矩阵':'测试成绩书'}_2026-11-10.xlsx`);
  await(await SpreadsheetFile.exportXlsx(w)).save(finalFile);
  const views=process.argv.includes('--test-only')?[['测试项目','B107:I112','test-closure'],['测试项目','B130:I133','test-remaining']]:renders;
  for(const [sheetName,range,label]of views){const b=await w.render({sheetName,range,scale:1,format:'png'});await fs.writeFile(path.join(here,label+'.png'),new Uint8Array(await b.arrayBuffer()));}
  console.log('SAVED',finalFile);
 }
 await fs.cp(path.join(here,'evidence'),path.join(out,'evidence'),{recursive:true});
 await fs.writeFile(path.join(here,'verification.json'),JSON.stringify(results,null,2));
 console.log(results.test);
}

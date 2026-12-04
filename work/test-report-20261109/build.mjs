import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Workbook,SpreadsheetFile,FileBlob} from '@oai/artifact-tool';
const here=path.dirname(fileURLToPath(import.meta.url));
if(process.argv.includes('--template')){
 const w=await SpreadsheetFile.importXlsx(await FileBlob.load('C:/Users/ROG/Desktop/第xx小组_xxx项目_测试成绩书.xlsx'));
 const b=await w.render({sheetName:'测试项目',range:'B1:BG7',scale:1.3,format:'png'});
 await fs.writeFile(path.join(here,'template.png'),new Uint8Array(await b.arrayBuffer()));
 console.log('Template inspected without modification');
}else{
 const d=JSON.parse(await fs.readFile(path.join(here,'report-data.json'),'utf8'));
 const w=Workbook.create();const [cover,test,ui,run]=['文件封面','测试项目','UI界面','运行'].map(n=>w.worksheets.add(n));
 const font='Microsoft YaHei', ink='#233347',blue='#9BCBFA',line='#CDD7E1';
 const set=(s,r,v)=>s.getRange(r).values=[[v]];
 const merge=(s,r,v)=>{s.mergeCells(r);set(s,r.split(':')[0],v);};
 const init=(s,r)=>{s.showGridLines=false;s.getRange(r).format.font={name:font,size:10,color:ink};s.getRange(r).format.verticalAlignment='center';s.getRange(r).format.wrapText=true;};
 const head=(s,r)=>{s.getRange(r).format.fill=blue;s.getRange(r).format.font={name:font,size:10,bold:true,color:ink};s.getRange(r).format.horizontalAlignment='center';s.getRange(r).format.borders={preset:'all',style:'thin',color:'#8BA2B8'};};
 const title=(s,r,v)=>{merge(s,r,v);s.getRange(r).format.font={name:font,size:16,bold:true,color:ink};s.getRange(r).format.rowHeight=34;};
 const units=t=>Array.from(t).reduce((a,c)=>a+(c.charCodeAt(0)>255?2:1),0);
 const lines=(t,width)=>String(t).split('\n').reduce((a,s)=>a+Math.max(1,Math.ceil(units(s)/width)),0);
 const reportDate=(Date.UTC(2026,10,9)-Date.UTC(1899,11,30))/86400000;
 const wrapIds=t=>String(t).split('、').reduce((a,id,i)=>a+(i?(i%4===0?'\n':'、'):'')+id,'');
 const last=5+d.cases.length;
 // Preserve the template's eight logical columns, with simpler cell geometry.
 init(test,`A1:I${last+2}`);const cols={A:2,B:27,C:62,D:82,E:13,F:13,G:23,H:18,I:34};
 Object.entries(cols).forEach(([c,n])=>test.getRange(`${c}1:${c}${last+2}`).format.columnWidth=n);
 title(test,'B1:I1','阳光高考志愿智能填报系统 测试成绩书');
 merge(test,'B2:C2','模块：辽宁2026 Web前后端、资料处理与模型约束');merge(test,'D2:F2','类型：单元、接口、数据核对及桌面交互');merge(test,'G2:I2','编制日期：2026-11-09');test.getRange('B2:I2').format.rowHeight=27;
 merge(test,'B3:I3','OK=本用例断言通过；NG=实际执行失败；阻塞=缺必要前提；未执行=待实现或待专项验证。101项通过不等于90项需求整体验收通过。');test.getRange('B3:I3').format.rowHeight=28;
 merge(test,'B4:I4','本轮自动化由Codex执行；方羽林为需求书7.4测试负责人，复核签认待完成。日期留空表示该用例未执行。证据索引及需求覆盖见“运行”。');test.getRange('B4:I4').format.rowHeight=28;
 test.getRange('B5:I5').values=[['编号／关联需求','测试方法','测试结果（预期与实际）','确定结果','日期','测试者','缺陷／缺口编号','证明']];head(test,'B5:I5');test.getRange('B5:I5').format.rowHeight=29;
 d.cases.forEach((c,i)=>{
  const r=i+6;const method=`${c.layer}｜${c.title}\n${c.steps.replace(/(^|\n)(\d+)\.\s*/g,'$1步骤$2：')}`;const result=`预期：${c.expected}\n实际：${c.actual}`;
  const id=c.id+'\n'+c.refs.join('\n');
  test.getRange(`B${r}:I${r}`).values=[[id,method,result,c.status,c.status==='OK'||c.status==='NG'?reportDate:null,c.layer==='截图视觉复核'?'Codex视觉检查\n方羽林待复核':c.status==='OK'||c.status==='NG'?'Codex自动化\n方羽林待复核':'待执行\n方羽林负责跟踪',c.issue,c.proof]];
  test.getRange(`B${r}:I${r}`).format.rowHeight=Math.max(90,Math.max(lines(id,26),lines(method,61),lines(result,81),lines(c.proof,33))*14+12);
  test.getRange(`B${r}:I${r}`).format.borders={bottom:{style:'thin',color:line}};
  test.getRange(`B${r}`).format.font={name:font,size:10,bold:true,color:ink};
  test.getRange(`B${r}:D${r}`).format.verticalAlignment='top';
  if(i%2===0)test.getRange(`B${r}:I${r}`).format.fill='#F7FAFD';
 });
 test.getRange(`F6:F${last}`).setNumberFormat('yyyy-mm-dd');
 test.getRange(`E6:E${last}`).format.horizontalAlignment='center';test.getRange(`E6:E${last}`).dataValidation={rule:{type:'list',values:['OK','NG','阻塞','未执行']}};
 for(const [v,bg,fg]of [['NG','#FCE6E6','#A02A2A'],['阻塞','#FFF0CC','#805C0B'],['未执行','#EEF0F3','#52616D']])test.getRange(`E6:E${last}`).conditionalFormats.add('containsText',{text:v,format:{fill:bg,font:{color:fg}}});
 test.freezePanes.freezeRows(5);test.freezePanes.freezeColumns(2);test.tabColor='#4677A5';
 // Cover based on supplied front page, without fabricated dates or approvals.
 init(cover,'A1:J49');cover.getRange('A1:J49').format.columnWidth=11;cover.getRange('A1:J49').format.rowHeight=23;
 merge(cover,'A2:J2','文件编号：YGGK-TEST-20261109-01');
 title(cover,'A8:J9','阳光高考志愿智能填报系统');title(cover,'A11:J12','测试成绩书');cover.getRange('A8:J12').format.horizontalAlignment='center';
 merge(cover,'A15:J15','版本：V1.0 · 当前阶段测试记录');cover.getRange('A15:J15').format.horizontalAlignment='center';
 merge(cover,'A17:J17',reportDate);cover.getRange('A17:J17').setNumberFormat('yyyy-mm-dd');cover.getRange('A17:J17').format.horizontalAlignment='center';
 merge(cover,'A21:B21','组号');merge(cover,'C21:J21','待补充（需求书未载明）');
 merge(cover,'A23:B23','项目成员');merge(cover,'C23:J24','李祎畅、刘俊锋、郑济坤、隋铠良、方羽林');
 merge(cover,'A26:B26','测试负责人');merge(cover,'C26:J26','方羽林（依据需求书7.4）');
 merge(cover,'A28:B28','执行与编制');merge(cover,'C28:J29','Codex自动化复测与资料汇编；项目组复核、审批待签认');
 merge(cover,'A31:B31','审批');merge(cover,'C31:J31','待评审');
 merge(cover,'A35:J36','当前结论：101项自动化检查通过，截图复核发现1项金额断行缺陷；真实2026方案生成受阻，完整范围尚未验收。');
 merge(cover,'A39:J40','本书保留模板的文件封面、测试项目、UI界面、运行四个工作表。测试结果、范围覆盖与待完成事项分别记录。');
 merge(cover,'A44:J44','软件工程综合实训');cover.getRange('A44:J44').format.horizontalAlignment='center';cover.tabColor='#365C7A';
 // Runtime summary, evidence register, pending work, and one-to-one SRS trace.
 init(run,'A1:J220');run.getRange('A1:J220').format.rowHeight=24;
 const rw={A:2,B:16,C:25,D:28,E:28,F:25,G:19,H:22,I:22,J:21};Object.entries(rw).forEach(([c,n])=>run.getRange(`${c}1:${c}220`).format.columnWidth=n);
 title(run,'B1:J1','本次运行结果与需求覆盖');
 merge(run,'B3:J3','测试基准：2026-11-09；当前项目源码重新构建后启动8081，同一MySQL开发库，独立QA账号与方案。');
 run.getRange('B5:F5').values=[['用例总数','OK','NG','阻塞','未执行']];head(run,'B5:F5');
 run.getRange('B6').formulas=[[`=COUNTA('测试项目'!B6:B${last})`]];
 for(const [col,state] of [['C','OK'],['D','NG'],['E','阻塞'],['F','未执行']])run.getRange(`${col}6`).formulas=[[`=COUNTIF('测试项目'!E6:E${last},"${state}")`]];
 run.getRange('B6:F6').format.font={name:font,size:14,bold:true,color:ink};
 merge(run,'H5:J5','判定范围');head(run,'H5:J5');merge(run,'H6:J8','OK只对应明确断言。未执行或阻塞不计通过；全量需求状态见下方覆盖表。');
 merge(run,'B8:F9','已执行：Java23＋解析11＋HTTP/数据56＋Web交互11项通过；另有截图复核1项NG。真实付费模型调用0次。');
 merge(run,'B11:J12','主要阻塞：完整2026招生计划未取得，真实112项生成端到端测试受阻。112填满、去重、硬过滤和AI排列约束已用合成夹具验证，不能据此认定真实数据推荐完成。');run.getRange('B11:J12').format.fill='#FFF0CC';
 merge(run,'B14:J14','测试环境与执行边界');head(run,'B14:J14');
 const env=[
 ['平台','Windows本机；Java17；传统SSM/MySQL；React/Vite；仅本机HTTP。'],
 ['浏览器',`Chrome ${d.browser}，1440×1000；减少动态效果开启，未评估动画质量、Android或其他浏览器。`],
 ['构建','mvn package通过，23项JUnit通过；npm run build通过。lucide-react use client有非阻断构建警告。'],
 ['测试隔离','reportqa_、yearqa_、uiqa_专用账号；仅创建并删除自身测试方案。保留测试档案和审计，不修改用户现有方案。'],
 ['本次未测','负载P95、备份恢复、Redis、真实DeepSeek问答/重排、Android、全量多批次及真实2026候选生成。'],
 ['测试负责','方羽林负责测试与配置；郑济坤负责后端数据库，刘俊锋负责Web，隋铠良负责Android，李祎畅负责需求协调。'],
 ['需求版本','按桌面需求书实际内容。封面V1.0.0与附录B末条V0.9.3不一致，待文档负责人统一；未伪造审批。'],
 ['构建指纹',`gaokao-server.jar SHA-256: ${d.env.jarSha256}`],
 ['需求指纹',`SRS SHA-256: ${d.env.srsSha256}`],
 ['编制中校正','最初角色篡改用例预期200不合接口契约，实际422拒绝；修正为“拒绝额外角色字段”并复测通过。测试脚本路径及表单必填条件已校正，未修改产品代码。']
 ];
 env.forEach(([k,v],i)=>{const r=16+i;set(run,`B${r}`,k);merge(run,`C${r}:J${r}`,v);run.getRange(`B${r}:J${r}`).format.rowHeight=i===9?42:33;});
 merge(run,'B28:J28','证据索引（报告旁 evidence 目录保留本轮原始结果）');head(run,'B28:J28');
 const proofs=[
 ['J01','Java单元23项','evidence/junit.json；evidence/junit/TEST-*.xml','backend/src/test/java/cn/liaoning/gaokao/*Test.java；本轮package实际产物。'],
 ['P01','解析11项','evidence/parser.json；parser.log','tests/test_import_layouts.py；合成文件，不重新导入原始资料。'],
 ['H01','当前基础HTTP36项','evidence/http-current.json；collect.py','注册、授权、档案、版本冲突、JSON冻结、删除、查询及审计。'],
 ['H02','当前年度8项','evidence/current2026-results.json；current2026.py.log','2026、固定112、历史隔离、缺计划及删除保护。'],
 ['H03','官方资料3项','evidence/official2026-verification.json；official2026.py.log','普通两科统计、586位次、顶分区间及8个原件哈希。'],
 ['H04','导入核对9项','evidence/import-verification.json；import_inventory.py.log','后台只读对比92批次及838539记录，不等于业务推荐全完成。'],
 ['U01','Web交互11项','evidence/ui.json；ui.mjs；UI界面工作表','本轮现场截图；页面流程与断言通过，不据此推断全校图片或多端覆盖。'],
 ['S01','需求及职责','桌面需求定义书；章节7.4及附录验收项','完整路径见下方源文件登记。'],
 ['S02','实现基线','上一版需求跟踪矩阵及本轮源码走查','源码位置：outputs/sunshine-gaokao-web；旧2025接口报告未计入本次101项。']
 ,['V01','截图可读性复核','evidence/visual-review.json；ui-history.png','BUG-01：专业详情将98000拆成9800和0两行，待Web负责人修复复测。']
 ];
 proofs.forEach(([id,label,file,note],i)=>{const r=30+i;set(run,`B${r}`,id);set(run,`C${r}`,label);merge(run,`D${r}:F${r}`,file);merge(run,`G${r}:J${r}`,note);run.getRange(`B${r}:J${r}`).format.rowHeight=48;run.getRange(`B${r}:J${r}`).format.borders={bottom:{style:'thin',color:line}};});
 merge(run,'B40:J41',`S01：${d.sources.srs}`);merge(run,'B42:J43',`模板：${d.sources.template}`);run.getRange('B40:J43').format.rowHeight=23;
 merge(run,'B45:J45','缺陷与待完成事项（缺口登记，不将未执行伪记为NG）');head(run,'B45:J45');
 const gapStart=47;
 d.gaps.forEach(([id,title,note,state],i)=>{const r=gapStart+i;set(run,`B${r}`,id);merge(run,`C${r}:D${r}`,title);merge(run,`E${r}:I${r}`,note);set(run,`J${r}`,state);run.getRange(`B${r}:J${r}`).format.rowHeight=Math.max(43,lines(note,115)*14+10);run.getRange(`B${r}:J${r}`).format.borders={bottom:{style:'thin',color:line}};});
 const traceTitle=gapStart+d.gaps.length+2, traceHead=traceTitle+2, traceStart=traceHead+1;
 merge(run,`B${traceTitle}:J${traceTitle}`,'需求级覆盖（90项；原子检查OK不等于整项验收通过）');head(run,`B${traceTitle}:J${traceTitle}`);
 set(run,`B${traceHead}`,'需求编号');set(run,`C${traceHead}`,'需求名称');merge(run,`D${traceHead}:E${traceHead}`,'已通过的子用例');set(run,`F${traceHead}`,'未通过／待执行用例');set(run,`G${traceHead}`,'整体判定');merge(run,`H${traceHead}:J${traceHead}`,'仍需完成的验收范围');head(run,`B${traceHead}:J${traceHead}`);run.getRange(`B${traceHead}:J${traceHead}`).format.rowHeight=30;
 d.traces.forEach(([id,name,passed,pending,state,gap],i)=>{const r=traceStart+i;const passText=wrapIds(passed);set(run,`B${r}`,id);set(run,`C${r}`,name);merge(run,`D${r}:E${r}`,passText);set(run,`F${r}`,pending.replaceAll('、','\n'));set(run,`G${r}`,state);merge(run,`H${r}:J${r}`,gap);run.getRange(`B${r}:J${r}`).format.rowHeight=Math.max(56,Math.max(lines(passText,55),lines(pending.replaceAll('、','\n'),24),lines(gap,63),lines(name,24))*14+10);run.getRange(`B${r}:J${r}`).format.borders={bottom:{style:'thin',color:line}};if(i%2===0)run.getRange(`B${r}:J${r}`).format.fill='#F6F9FC';});
 run.tabColor='#71869A';
 // All screenshots below are from this run, with matched case IDs and limitations.
 const uiRanges=[];let row=2;init(ui,'A1:M500');ui.getRange('A1:M500').format.columnWidth=12;ui.getRange('A1:M500').format.rowHeight=20;
 for(let i=0;i<d.figures.length;i++){
  const f=d.figures[i],top=row;title(ui,`A${row}:M${row}`,`图${i+1}  ${f.title}`);row+=2;
  merge(ui,`A${row}:M${row+1}`,`${f.refs}｜2026-11-09桌面复测。${f.note}`);row+=3;
  const bytes=await fs.readFile(path.join(here,'evidence',f.file));const width=1100,height=Math.round(f.height/f.width*width);
  ui.images.add({dataUrl:`data:image/png;base64,${bytes.toString('base64')}`,anchor:{from:{row:row-1,col:0},extent:{widthPx:width,heightPx:height}}});
  row+=Math.ceil(height/(20*4/3))+2;merge(ui,`A${row}:M${row}`,`原始证据：evidence/${f.file}`);uiRanges.push([`A${top}:M${row}`,`ui-${i+1}`]);row+=4;
 }
 // Recalculate and test that an edited judgement updates the summary.
 w.recalculate();test.getRange('E6').values=[['NG']];w.recalculate();
 if(run.getRange('C6').values[0][0]!==100||run.getRange('D6').values[0][0]!==2)throw Error('Status formula linkage failed');
 test.getRange('E6').values=[['OK']];w.recalculate();
 console.log((await w.inspect({kind:'table',range:'运行!B5:F6',include:'values,formulas',tableMaxRows:2,tableMaxCols:5,maxChars:900})).ndjson);
 console.log((await w.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#NUM!|#SPILL!',options:{useRegex:true,maxResults:20},maxChars:800})).ndjson);
 const out=path.resolve(here,'../../outputs/gaokao-test-report-20261109');await fs.mkdir(out,{recursive:true});
 const file=path.join(out,'阳光高考志愿智能填报系统_测试成绩书_2026-11-09.xlsx');await(await SpreadsheetFile.exportXlsx(w)).save(file);
 await fs.cp(path.join(here,'evidence'),path.join(out,'evidence'),{recursive:true});
 await fs.mkdir(path.join(out,'evidence','junit'),{recursive:true});
 const jd=path.resolve(here,'../../outputs/sunshine-gaokao-web/backend/target/surefire-reports');for(const file of await fs.readdir(jd)){if(file.startsWith('TEST-')&&file.endsWith('.xml'))await fs.copyFile(path.join(jd,file),path.join(out,'evidence','junit',file));}
 for(const f of ['collect.py','ui.mjs'])await fs.copyFile(path.join(here,f),path.join(out,'evidence',f));
 const views=[['文件封面','A1:J46','cover'],['测试项目','B1:I9','cases-start'],['测试项目','B38:I42','cases-mid'],['测试项目','B103:I108','cases-ui'],['测试项目',`B${last-3}:I${last}`,'cases-pending'],['运行','B1:J25','runtime'],['运行','B28:J43','proofs'],['运行',`B${traceTitle}:J${traceStart+5}`,'trace']];
 for(const [range,label]of uiRanges)views.push(['UI界面',range,label]);
 for(const [sheetName,range,label]of views){const img=await w.render({sheetName,range,scale:1,format:'png'});await fs.writeFile(path.join(here,label+'.png'),new Uint8Array(await img.arrayBuffer()));}
 await fs.writeFile(path.join(here,'layout.json'),JSON.stringify({last,traceStart,traceEnd:traceStart+d.traces.length-1,uiLast:row}));
 console.log('SAVED '+file);
}

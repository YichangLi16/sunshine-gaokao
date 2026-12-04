import fs from 'node:fs/promises';
import path from 'node:path';
import {FileBlob,SpreadsheetFile,Workbook} from '@oai/artifact-tool';
const here=path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1'));
if(process.argv.includes('--template')){
  const w=await SpreadsheetFile.importXlsx(await FileBlob.load('C:/Users/ROG/Desktop/第xx小组_旧衣回收碳减排追踪与积分商城系统_需求跟踪矩阵.xlsx'));
  console.log((await w.inspect({kind:'sheet',include:'id,name',maxChars:2000})).ndjson);
  const b=await w.render({sheetName:'设计用RTM',range:'B1:K10',scale:1.5,format:'png'});
  await fs.writeFile(path.join(here,'template.png'),new Uint8Array(await b.arrayBuffer()));
}else{
 const data=JSON.parse(await fs.readFile(path.join(here,'matrix-data.json'),'utf8'));
 const w=Workbook.create();
 const names=['需求跟踪矩阵封面','变更履历','设计用RTM','图1','图2','图3','图4','图5'];
 const sheets=names.map(n=>w.worksheets.add(n));
 const [cover,log,rtm]=sheets;
 const ink='#172B4D',blue='#9BCBFA',line='#CCD9E8',muted='#52647C';
 const font='Microsoft YaHei';
 const cell=(s,r,v)=>{s.getRange(r).values=[[v]];};
 const merged=(s,r,v)=>{s.mergeCells(r);cell(s,r.split(':')[0],v);};
 const init=(s,range)=>{s.showGridLines=false;s.getRange(range).format.font={name:font,size:10,color:ink};s.getRange(range).format.verticalAlignment='center';s.getRange(range).format.wrapText=true;};
 const heading=(s,r)=>{s.getRange(r).format.fill=blue;s.getRange(r).format.font={name:font,size:10,bold:true,color:ink};s.getRange(r).format.horizontalAlignment='center';s.getRange(r).format.borders={preset:'all',style:'thin',color:'#778FA9'};};
 // Same RTM columns and two-level header as the supplied template.
 const end=5+data.rows.length;
 init(rtm,`A1:K${end+5}`);
 const widths={A:2,B:16,C:22,D:21,E:27,F:94,G:6,H:6,I:6,J:23,K:13};
 for(const [c,width] of Object.entries(widths))rtm.getRange(`${c}1:${c}${end+5}`).format.columnWidth=width;
 merged(rtm,'B1:K1','阳光高考志愿智能填报系统 需求跟踪矩阵（RTM）');
 rtm.getRange('B1:K1').format.font={name:font,size:16,bold:true,color:ink};rtm.getRange('B1:K1').format.rowHeight=34;
 merged(rtm,'B2:K2','RTM-YGGK-V1.0  ·  状态基准：2026-11-09  ·  按需求书7.4职责映射责任人  ·  Web先行，Android与手机适配后置');rtm.getRange('B2:K2').format.rowHeight=26;
 merged(rtm,'B3:K3','○ 完成／通过  △ 部分完成或待验证  × 未着手  N/A 不适用。PD=设计，COD=编码，UT=测试；完整需求验收未通过不标为整体完成。');rtm.getRange('B3:K3').format.rowHeight=28;
 for(const [c,label] of [['B','需求编号'],['C','大分类\n（模块）'],['D','中分类\n（范围／验收）'],['E','小分类\n（功能点）'],['F','详细说明：需求、现状、待完成与证据'],['J','担当者'],['K','责任者']])merged(rtm,`${c}4:${c}5`,label);
 merged(rtm,'G4:I4','阶段状态');rtm.getRange('G5:I5').values=[['PD','COD','UT']];heading(rtm,'B4:K5');rtm.getRange('B4:K5').format.rowHeight=24;
 const outputRows=data.rows.map(r=>r.map((v,i)=>i===8?v.replaceAll('、','\n'):v));
 rtm.getRange(`B6:K${end}`).values=outputRows;
 const units=t=>Array.from(t).reduce((a,c)=>a+(c.charCodeAt(0)>255?2:1),0);
 for(let i=0;i<data.rows.length;i++){
  const r=i+6;const row=data.rows[i];
  const lines=row[4].split('\n').reduce((n,t)=>n+Math.max(1,Math.ceil(units(t)/88)),0);
  const refLines=row[2].split('\n').reduce((n,t)=>n+Math.max(1,Math.ceil(units(t)/21)),0);
  rtm.getRange(`B${r}:K${r}`).format.rowHeight=Math.max(78,lines*14+12,refLines*14+12);
  rtm.getRange(`B${r}:K${r}`).format.borders={bottom:{style:'thin',color:line}};
  rtm.getRange(`B${r}:E${r}`).format.fill=i%2===0?'#F0F6FC':'#F9FBFE';
  rtm.getRange(`J${r}:K${r}`).format.fill=i%2===0?'#F0F6FC':'#F9FBFE';
  rtm.getRange(`B${r}:B${r}`).format.font={name:font,size:10,bold:true,color:ink};
  rtm.getRange(`F${r}`).format.verticalAlignment='top';
 }
 rtm.getRange(`G6:I${end}`).format.horizontalAlignment='center';
 rtm.getRange(`G6:I${end}`).format.font={name:font,size:12,color:ink};
 rtm.getRange(`G6:I${end}`).dataValidation={rule:{type:'list',values:['○','△','×','N/A']}};
 for(const [symbol,fill,color] of [['△','#FFF3D4','#805B08'],['×','#F2F3F5','#66717F'],['○','#E9F2EF','#235447']]){
  rtm.getRange(`G6:I${end}`).conditionalFormats.add('containsText',{text:symbol,format:{fill,font:{color}}});
 }
 rtm.freezePanes.freezeRows(5);rtm.freezePanes.freezeColumns(3);rtm.tabColor='#315E87';
 merged(rtm,`B${end+2}:K${end+2}`,'备注：成熟范围仍保留艺术、体育、专科、提前批及征集。已入资料库不等于相关推荐功能已开发或通过验收。');
 merged(rtm,`B${end+3}:K${end+3}`,'证据索引E1—E11、当前变更与成员职责详见“变更履历”；图1—图5为已保存界面留档，不作为当前数据或验收通过证明。');
 rtm.getRange(`B${end+2}:K${end+3}`).format.rowHeight=28;
 // Cover retains the template's document front page with an actionable status table.
 init(cover,'A1:H52');cover.getRange('A1:H52').format.columnWidth=13;cover.getRange('A1:H52').format.rowHeight=23;
 merged(cover,'A2:H2','实习实训中心 · 软件工程综合实训');cover.getRange('A2:H2').format.font={name:font,size:10,color:muted};
 merged(cover,'A5:H5','阳光高考志愿智能填报系统');merged(cover,'A7:H7','需求跟踪矩阵');cover.getRange('A5:H7').format.font={name:font,size:16,bold:true,color:ink};cover.getRange('A5:H7').format.horizontalAlignment='center';
 merged(cover,'A10:B10','文档编号');merged(cover,'C10:H10','RTM-YGGK-V1.0');
 merged(cover,'A11:B11','编制日期');merged(cover,'C11:H11',new Date('2026-11-09T00:00:00Z'));cover.getRange('C11:H11').setNumberFormat('yyyy-mm-dd');
 merged(cover,'A12:B12','组号');merged(cover,'C12:H12','待补充（需求书未载明）');
 merged(cover,'A13:B13','需求协调');merged(cover,'C13:H13','李祎畅（按需求书7.4；不代填正式审批人）');
 merged(cover,'A14:B14','项目成员');merged(cover,'C14:H14','李祎畅、刘俊锋、郑济坤、隋铠良、方羽林');
 merged(cover,'A15:B15','审批');merged(cover,'C15:H15','待评审');
 merged(cover,'A17:H18','当前交付口径：面向辽宁2026年普通本科，Web前后端先行。历史数据在具体学校专业中统一查看。Android与手机适配保留在需求范围，安排在后续阶段。');
 merged(cover,'A20:H21','关键依赖：2026普通一分一段已入库；完整2026招生计划尚缺，当前真实数据自动方案不能验收。112是普通本科生成目标，候选不足保留缺口；AI仅辅助合格候选偏好排序。');
 cover.getRange('A20:H21').format.fill='#FFF3D4';
 const summary=[['需求类型','数量','设计PD','编码COD','测试UT'],['功能需求',52,'△','△','△'],['非功能需求',20,'△','△','△'],['数据质量要求',5,'△','△','△'],['界面要求',13,'△','△','△']];
 merged(cover,'A23:H23','范围与阶段统计（按完整需求项计数）');cover.getRange('A23:H23').format.font={name:font,size:12,bold:true};
 cover.getRange('A25:D25').values=[['阶段','完成 ○','进行中 △','未着手 ×']];heading(cover,'A25:D25');
 for(const [i,col,label] of [[26,'G','设计 PD'],[27,'H','编码 COD'],[28,'I','测试 UT']]){
  cell(cover,`A${i}`,label);for(const [j,sym] of [['B','○'],['C','△'],['D','×']])cover.getRange(`${j}${i}`).formulas=[[`=COUNTIFS('设计用RTM'!$${col}$6:$${col}$${end},"${sym}")`]];
 }
 merged(cover,'F25:H25','纳入跟踪数量');merged(cover,'F26:G26','功能 / 非功能');cell(cover,'H26','52 / 20');merged(cover,'F27:G27','数据 / 界面');cell(cover,'H27','5 / 13');merged(cover,'F28:G28','总计');cover.getRange('H28').formulas=[[`=COUNTA('设计用RTM'!B6:B${end})`]];
 merged(cover,'A30:H31','PD：须有设计评审通过证据才记○；COD：实现完成记○；UT：完整验收范围通过才记○。部分模块或历史版本测试通过记△。本表不是完成率评分，Android后置与数据阻塞不改成N/A。');
 merged(cover,'A33:H34','本次复测：23项Java单元测试、11项资料解析测试通过。接口证据采用2026-11-06留存报告；未把旧版2025方案生成成功记为当前2026真实方案验收通过。');
 merged(cover,'A36:H36','基线与使用说明');cover.getRange('A36:H36').format.font={name:font,size:12,bold:true};
 merged(cover,'A38:H40','需求依据：桌面《阳光高考志愿智能填报系统_需求定义书_李祎畅_刘俊锋_郑济坤_隋铠良_方羽林.docx》，编制日期2026-11-03。封面版本V1.0.0，附录B末条V0.9.3，保留这一差异并待文档负责人统一。');
 merged(cover,'A42:H43','结构沿用提供的需求跟踪矩阵模板：封面、变更履历、设计用RTM、图1—图5。矩阵保留原需求编号，验收号AC/AT与需求书一致。');
 merged(cover,'A45:H47','责任栏按7.4职责映射：需求与政策由李祎畅协调，Web由刘俊锋负责，后端数据由郑济坤负责，Android由隋铠良负责，测试由方羽林负责。逐项归属用于跟踪，不代表已完成成员签认。');
 merged(cover,'A49:H50','本次只编制矩阵，不修改需求定义书和项目代码。正式设计评审、验收签字、组号尚无依据，保留待补充。');cover.tabColor='#315E87';
 // Change log keeps every original change-control field and adds useful evidence below.
 init(log,'A1:P68');const lw={A:2,B:6,C:12,D:40,E:24,F:17,G:14,H:9,I:9,J:9,K:9,L:9,M:12,N:22,O:22,P:24};
 for(const [c,v] of Object.entries(lw))log.getRange(`${c}1:${c}68`).format.columnWidth=v;
 merged(log,'B1:P1','变更履历与核对依据');log.getRange('B1:P1').format.font={name:font,size:16,bold:true};log.getRange('B1:P1').format.rowHeight=32;
 const headers=['序号','日期','变更内容','RTM No.','需求版本','变更人','初始需求个数','新增需求个数','删除需求个数','修改需求个数','总需求个数','需求变更比','对规模的影响','对工作量的影响','对进度的影响'];
 log.getRange('B3:P3').values=[headers];heading(log,'B3:P3');log.getRange('B3:P3').format.rowHeight=42;
 log.getRange('B4:P4').values=[[1,new Date('2026-11-09T00:00:00Z'),'首次建立本项目RTM。完整登记52项FR、20项NFR、5项DR、13项UI；以代码和报告核对当前状态。','RTM-YGGK-V1.0','SRS封面V1.0.0','待李祎畅复核',90,0,0,0,null,null,'成熟范围保留','仅整理与核对','标明Web优先与2026计划阻塞']];
 log.getRange('C4').setNumberFormat('yyyy-mm-dd');log.getRange('L4').formulas=[['=H4+I4-J4']];log.getRange('M4').formulas=[['=IF(H4=0,"n.a.",SUM(I4:K4)/H4)']];log.getRange('M4').setNumberFormat('0.0%');log.getRange('B4:P4').format.rowHeight=84;
 merged(log,'B6:P6','最新会话约定及与需求书的差异（本次登记，不伪造原始审批日期）');heading(log,'B6:P6');log.getRange('B6:P6').format.rowHeight=26;
 const decisions=[
 'C-01  终端：先完成桌面Web前后端，再做手机适配与Android；后者保留在成熟范围。关联M1、M5及所有双端UI/NFR。',
 'C-02  年度：当前只生成2026方案，取消考生端全局年度分开浏览；历年资料合并到学校专业详情。FR-M11-02的历史推荐回放后置。',
 'C-03  数量：2026普通本科自动生成目标固定112个位置，替代原可配置目标数；缺候选留空，不重复凑数。其他批次仍须独立规则。',
 'C-04  AI：用户确认采用AI＋规则。AI仅辅助已过滤候选偏好排序，不新增候选、不改资格或冲稳保；预览确认和完整重现机制未完成。',
 'C-05  界面：采用现有浅色玻璃与动态交互；先学校后专业、图片与官网链接、成绩分布滑动定位、专业历年位次曲线。',
 'C-06  数据：辽宁相关资料已进入资料库；来源准确性依用户确认记录。资料入库与规则发布、专业可比性、2026完整计划是不同条件。',
 'C-07  版本：需求书封面V1.0.0与附录B末条V0.9.3不一致。本表按实际文件内容编制，未擅改原文或声称已审批。',
 'C-08  责任：按7.4成员职责映射。需求书没有填写组号及正式审批人；矩阵保留待补充，李祎畅标为需求协调而非虚构已签任组长。'
 ];
 for(let i=0;i<decisions.length;i++){merged(log,`B${7+i}:P${7+i}`,decisions[i]);log.getRange(`B${7+i}:P${7+i}`).format.rowHeight=29;}
 merged(log,'B16:P16','验证证据索引（历史报告与本次复测分开）');heading(log,'B16:P16');log.getRange('B16:P16').format.rowHeight=26;
 const evidence=[
 ['E1','基础接口','43项通过；历史报告，2026-11-06','docs/integration-results.json','注册登录、授权、档案版本、方案快照、排序、越权、原始资料。'],
 ['E2','体验接口','29项通过；历史报告，2026-11-06','docs/experience-results.json','包含旧版2025方案生成验证。现仅允许2026，不将旧报告当作当前生成功能验收。'],
 ['E3','年度偏好与删除','11项通过；历史留存','docs/year-preferences-test-results.json','扩展专业/周边地区开关、年度隔离、归属和版本删除保护。'],
 ['E4','2026当前约束','8项通过；历史报告，2026-11-06','docs/current2026-results.json','仅2026、112固定、缺计划阻止生成且不调用付费AI、旧选项不可进入2026。'],
 ['E5','官方2026成绩','3项通过；历史报告，2026-11-06','docs/official2026-verification.json','物理558段、历史518段；顶分区间、586分区间与附件哈希核对。'],
 ['E6','导入HTTP核对','9项通过；历史报告，2026-11-06','docs/import-verification.json','批次数、原始行、来源与文件哈希覆盖核对。'],
 ['E7','Java单元测试','23项通过；2026-11-09本次复测','backend/target/surefire-reports/TEST-*.xml','ValidationTest(8)、PlanningTest(3)、PreferenceYearTest(4)、PlanningReviewTest(7)、HybridRankerTest(1)。'],
 ['E8','资料解析边界','11项通过；2026-11-09本次复测','tests/test_import_layouts.py','多行表头、前导零、顶分合并区间、累计人数、重复分数及艺术普通隔离。'],
 ['E9','资料覆盖基线','已解析92独立来源，838,539暂存记录','docs/data-coverage.json / README.md','2021—2026一分一段业务记录6,441；完整2026招生计划缺失。资料层不等于推荐功能完成。'],
 ['E10','本次源码走查','2026-11-09；只读，不等于评审通过','frontend/src；backend/src/main/java/cn/liaoning/gaokao；scripts','核对入口与实现边界，重点检查生成、偏好、快照、后台、AI和未实现功能。'],
 ['E11','界面留档','既有项目截图，非本次现场截图','docs/score-distribution-desktop.png等，见图1—图5','部分截图含旧2025年度/旧数量控件。仅定位交互与视觉，当前规则以RTM与代码为准。']
 ];
 for(let i=0;i<evidence.length;i++){
  const r=18+i;const [id,type,status,file,note]=evidence[i];cell(log,`B${r}`,id);merged(log,`C${r}:D${r}`,type+'\n'+status);merged(log,`E${r}:J${r}`,file);merged(log,`K${r}:P${r}`,note);log.getRange(`B${r}:P${r}`).format.rowHeight=48;log.getRange(`B${r}:P${r}`).format.borders={bottom:{style:'thin',color:line}};
 }
 merged(log,'B30:P31','本次未复测运行中的HTTP接口：探测时本地8081未监听；上述接口通过数来自已保存报告。本次没有调用付费模型，也没有创建测试考生或修改业务数据。');log.getRange('B30:P31').format.rowHeight=22;
 merged(log,'B33:P33','成员职责（需求定义书7.4）');heading(log,'B33:P33');
 for(let i=0;i<data.members.length;i++){const r=35+i;merged(log,`B${r}:E${r}`,data.members[i][0]);merged(log,`F${r}:P${r}`,data.members[i][1]);log.getRange(`B${r}:P${r}`).format.rowHeight=38;}
 merged(log,'B41:P41','需后续闭环的主要事项');heading(log,'B41:P41');
 const gaps=['1. 取得并导入完整2026计划，完成当年真实候选集合与112位置草案验收。','2. 完成年度规则、控制线、附加资格和原子发布回滚；艺术体育、提前专科征集独立实现。','3. 补齐生成预览、内容/位置锁定UI、方案复制、差异刷新、Excel导出与完整生命周期。','4. DeepSeek接入证据检索和引用核验；当前问答并不等同于RAG完成。','5. Redis、备份恢复、压测与Android双端弱网验收后续推进；组号、版本冲突和正式评审签认待补。'];
 gaps.forEach((x,i)=>{merged(log,`B${43+i}:P${43+i}`,x);log.getRange(`B${43+i}:P${43+i}`).format.rowHeight=28;});
 merged(log,'B50:P51','统计口径：90项是52项FR＋20项NFR＋5项DR＋13项UI的追踪总数；UI/DR与FR存在关联，不把总数视作90个独立业务功能。初始建立矩阵的新增/删除/修改为0。');
 log.freezePanes.freezeRows(3);log.tabColor='#71849A';
 // Replace the template's recycling screens with this project's documented screens.
 const figures=[
 ['报考档案与成绩分布','score-distribution-desktop.png',1424,1638,'UI-02；FR-M1-03、FR-M4-01','旧版界面留档，含2025选择器。当前固定2026，成绩分布和滑动定位交互保留。'],
 ['先学校、后专业的院校探索','web-explorer-desktop.jpg',1440,1000,'UI-03；FR-M2-01、FR-M2-02','学校分组及校园卡片留档。当前来源展示按后续要求调整，截图不是全校图片覆盖证明。'],
 ['具体专业历年录取位次','unified-major-history.png',1440,1310,'UI-04；FR-M6-01、FR-M11-02','2026统一浏览界面留档；详情历史数据不等同于当年招生计划。'],
 ['偏好与自动方案生成入口','auto-planner-desktop.jpg',1424,1317,'UI-05、UI-06；FR-M4-05、FR-M5-06','早期2025界面留档，图中12项控件已被固定112位置规则替代。当前缺完整2026计划，未完成真实生成验收。'],
 ['DeepSeek问答入口','deepseek-chat-desktop.jpg',1440,1000,'UI-08；FR-M7-01、FR-M7-04','问答界面留档；回答尚未绑定检索证据，图中模型内容不作为招生规则或数值依据。']
 ];
 for(let i=0;i<figures.length;i++){
  const s=sheets[i+3], [title,file,iw,ih,related,note]=figures[i];init(s,'A1:M82');s.getRange('A1:M82').format.columnWidth=12;s.getRange('A1:M82').format.rowHeight=20;
  merged(s,'A2:M2',`图${i+1}  ${title}`);s.getRange('A2:M2').format.font={name:font,size:16,bold:true};s.getRange('A2:M2').format.rowHeight=32;
  merged(s,'A4:M4',`关联需求：${related}`);merged(s,'A5:M6',note);s.getRange('A5:M6').format.fill='#FFF3D4';
  const source=path.resolve(here,'../../outputs/sunshine-gaokao-web/docs',file);
  const bytes=await fs.readFile(source);const mime=file.endsWith('.png')?'image/png':'image/jpeg';
  const width=1100,height=Math.round(ih/iw*width);
  s.images.add({dataUrl:`data:${mime};base64,${bytes.toString('base64')}`,anchor:{from:{row:7,col:0},extent:{widthPx:width,heightPx:height}}});
  const tail=9+Math.ceil(height/(20*4/3));merged(s,`A${tail}:M${tail+1}`,`截图留档：docs/${file}。验收状态以设计用RTM为准，截图不代表本次测试通过。`);
 }
 w.recalculate();
 // Verify the editable status dropdown feeds the cover totals, then restore it.
 const originalPD=rtm.getRange('G6').values[0][0];
 rtm.getRange('G6').values=[['○']];w.recalculate();
 if(cover.getRange('B26').values[0][0]!==1 || cover.getRange('C26').values[0][0]!==78)throw new Error('Status totals did not update');
 rtm.getRange('G6').values=[[originalPD]];w.recalculate();
 console.log((await w.inspect({kind:'table',range:'需求跟踪矩阵封面!A25:H28',include:'values,formulas',tableMaxRows:4,tableMaxCols:8,maxChars:1800})).ndjson);
 console.log((await w.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#NUM!|#SPILL!',options:{useRegex:true,maxResults:30},maxChars:1600})).ndjson);
 const outputDir=path.resolve(here,'../../outputs/gaokao-rtm-20261109');await fs.mkdir(outputDir,{recursive:true});
 const output=path.join(outputDir,'阳光高考志愿智能填报系统_需求跟踪矩阵_2026-11-09.xlsx');await(await SpreadsheetFile.exportXlsx(w)).save(output);
 const views=[['需求跟踪矩阵封面','A1:H51','cover'],['变更履历','B1:P14','log'],['变更履历','B16:P39','evidence'],['设计用RTM','B1:K10','rtm-start'],['设计用RTM','B46:K50','rtm-art'],['设计用RTM','B60:K64','rtm-nfr'],['设计用RTM','B91:K95','rtm-end']];
 for(let i=0;i<5;i++)views.push([`图${i+1}`,`A1:M${[70,48,60,60,48][i]}`,`figure${i+1}`]);
 for(const [sheetName,range,label] of views){const b=await w.render({sheetName,range,scale:1,format:'png'});await fs.writeFile(path.join(here,`${label}.png`),new Uint8Array(await b.arrayBuffer()));}
 console.log('SAVED '+output);
}

import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {FileBlob,SpreadsheetFile} from '@oai/artifact-tool';
const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'../..'),out=path.join(root,'outputs/gaokao-template-corrected-20261111');
const d=JSON.parse(await fs.readFile(path.join(here,'data.json'),'utf8'));
await fs.mkdir(out,{recursive:true});
const set=(s,a,v)=>s.getRange(a).values=[[v??null]];
const serial=x=>(Date.parse(x+'T00:00:00Z')-Date.UTC(1899,11,30))/86400000;
const units=t=>Array.from(String(t??'')).reduce((n,c)=>n+(c.charCodeAt(0)>255?2:1),0);
const lines=(t,width)=>String(t??'').split('\n').reduce((n,l)=>n+Math.max(1,Math.ceil(units(l)/width)),0);
async function addImage(s,item,row,col,width){
 const b=await fs.readFile(item.path),height=Math.round(item.height/item.width*width);
 s.images.add({dataUrl:'data:image/png;base64,'+b.toString('base64'),anchor:{from:{row,col},extent:{widthPx:width,heightPx:height}}});
 return height;
}
const manifest={};
for(const key of ['test','rtm']){
 const w=await SpreadsheetFile.importXlsx(await FileBlob.load(d.templates[key].path));
 const renders=[];
 if(key==='test'){
  const c=w.worksheets.getItem('文件封面'),s=w.worksheets.getItem('测试项目');
  set(c,'A3','文件编号：YGGK-PPCMT005');
  set(c,'A15','阳光高考志愿\n智能填报系统\n测试成绩书');c.getRange('A15:I15').format.rowHeight=156;
  set(c,'A17','版本：1.2');set(c,'A18','2026/11/11');set(c,'B37','方羽林');
  set(s,'B1','阳光高考志愿智能填报系统项目单体测试书');set(s,'X2','阳光高考志愿智能填报系统');
  set(s,'AQ3','2026/11');set(s,'AY3','2026/11');
  // The original eight fields and their original merged column spans are retained.
  for(let r=55;r<=d.cases.length+4;r++){
   s.getRange(`B${r}:BF${r}`).copyFrom(s.getRange('B5:BF5'),'all');
   for(const a of d.templates.test.bodyMerges)s.mergeCells(a.replace(/5/g,String(r)));
  }
  s.getRange(`B5:BF${d.cases.length+4}`).clear({applyTo:'contents'});
  d.cases.forEach((v,i)=>{
   const r=i+5;
   for(const [a,x]of Object.entries({B:v.number,E:v.method,V:v.result,AM:v.status,AQ:v.date?serial(v.date):null,AU:v.tester,AY:v.issue,BC:v.proof}))set(s,a+r,x);
   // Only rows whose project text needs more space grow; all fonts and columns stay intact.
   const h=Math.max(75,lines(v.method,53)*12+12,lines(v.result,52)*12+12);
   s.getRange(`B${r}:BF${r}`).format.rowHeight=h;
  });
  for(const name of ['UI界面','运行']){
   const p=w.worksheets.getItem(name);p.deleteAllDrawings();p.getUsedRange().clear({applyTo:'contents'});
   const list=name==='UI界面'?d.ui:d.proofs;let row=1;
   for(const item of list){
    set(p,'B'+row,item.title);
    const h=await addImage(p,item,row,1,name==='UI界面'?950:1040);
    row+=Math.ceil(h/(13*4/3))+4;
   }
  }
  renders.push(['文件封面','A1:J38','test-cover'],['测试项目','B1:BF8','test-start'],['测试项目','B134:BF138','test-ng'],['测试项目','B106:BF110','test-blank'],['UI界面','A1:R38','test-ui'],['运行','A1:R40','test-run']);
 }else{
  const c=w.worksheets.getItem('需求跟踪矩阵封面'),s=w.worksheets.getItem('设计用RTM'),log=w.worksheets.getItem('变更履历');
  set(c,'A13','阳光高考志愿\n智能填报系统');c.getRange('A13:H13').format.rowHeight=94;
  set(c,'H4','第 1.2 版');set(c,'B37','李祎畅');
  set(s,'C2','阳光高考志愿智能填报系统');set(s,'E2','PM:李祎畅');set(s,'F2','担当:李祎畅、刘俊锋、郑济坤、隋铠良、方羽林');
  s.getRange('B6:K49').clear({applyTo:'contents'});
  for(let r=48;r<=d.rows.length+5;r++)s.getRange(`B${r}:K${r}`).copyFrom(s.getRange('B6:K6'),'all');
  let lastModule='',lastSub='';
  d.rows.forEach((v,i)=>{
   const r=i+6,row=[...v];
   if(row[1]===lastModule){row[1]=null;if(row[2]===lastSub)row[2]=null;}else lastSub='';
   lastModule=v[1];lastSub=v[2];
   s.getRange(`B${r}:K${r}`).values=[row];
   s.getRange(`B${r}:K${r}`).format.rowHeight=Math.max(42.75,lines(v[4],32)*11.5+8,lines(v[8],23)*12+8,lines(v[3],24)*11.5+8);
  });
  const end=d.rows.length+5;
  s.getRange(`G6:I${end}`).dataValidation={rule:{type:'list',values:['○','△','×','N/A']}};
  s.getRange(`B${end+2}:K${end+2}`).copyFrom(w.worksheets.getItem('设计用RTM').getRange('B3:K3'),'all');
  set(s,`B${end+2}`,'○：完成（通过评审或测试）   △：进行中   ×：未着手   N/A：不适用（没有此项活动）');
  const changes=[
   [1,serial('2026-11-09'),'建立项目需求跟踪矩阵','V1.0','V1.0.0','李祎畅',90,0,0,0,90,0,'无','无','无'],
   [2,serial('2026-11-10'),'更新2026计划、Android和图片功能进度','V1.1','V1.0.0','李祎畅',90,0,0,0,90,0,'无','无','无'],
   [3,serial('2026-11-11'),'按模板统一格式及填写方式','V1.2','V1.0.0','李祎畅',90,0,0,0,90,0,'无','无','无']
  ];
  log.getRange('C3:P22').clear({applyTo:'contents'});
  changes.forEach((v,i)=>{const r=i+3;log.getRange(`B${r}:P${r}`).values=[v];log.getRange(`C${r}`).setNumberFormat('yyyy-mm-dd');log.getRange(`M${r}`).setNumberFormat('0.0%');log.getRange(`B${r}:P${r}`).format.rowHeight=Math.max(26,lines(v[2],23)*12);});
  for(let i=1;i<=5;i++){const p=w.worksheets.getItem('图'+i);p.deleteAllDrawings();await addImage(p,d.rtmImages[i-1],0,0,1000);}
  renders.push(['需求跟踪矩阵封面','A1:H38','rtm-cover'],['变更履历','B1:P8','rtm-log'],['设计用RTM','B1:K11','rtm-start'],['设计用RTM','B83:K91','rtm-ui']);
  for(let i=1;i<=5;i++)renders.push(['图'+i,'A1:P35','rtm-fig'+i]);
 }
 w.recalculate();
 const name='阳光高考志愿智能填报系统_'+(key==='test'?'测试成绩书':'需求跟踪矩阵')+'.xlsx';
 await(await SpreadsheetFile.exportXlsx(w)).save(path.join(out,name));
 for(const [sheetName,range,label]of renders){const b=await w.render({sheetName,range,scale:1.2,format:'png'});await fs.writeFile(path.join(here,label+'.png'),new Uint8Array(await b.arrayBuffer()));}
 const scan=await w.inspect({kind:'match',searchTerm:'待复核|Codex|CODEX|#REF!|#DIV/0!',options:{useRegex:true,maxResults:15},maxChars:1500});
 manifest[key]={file:path.join(out,name),scan:scan.ndjson};console.log(key,scan.ndjson);
}
await fs.writeFile(path.join(here,'manifest.json'),JSON.stringify(manifest,null,2));

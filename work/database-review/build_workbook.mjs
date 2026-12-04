import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Workbook,SpreadsheetFile} from '@oai/artifact-tool';
const base=path.dirname(fileURLToPath(import.meta.url));
const out=path.resolve(base,'../../outputs/gaokao-database-design-20261113');
const model=JSON.parse(await fs.readFile(path.join(base,'model.json'),'utf8'));
const wb=Workbook.create();
if(process.argv.includes('--help')){console.log(wb.help('worksheet.pageLayout',{include:'index,notes,examples',maxChars:5000}).ndjson);process.exit(0);}
const cols='ABCDEFGHIJKLMNOP'.split('');
const widths=[6.25,10.25,6,21.25,6,8.125,9.375,19.625,7.75,6,6.25,6,11,25.625,14,16];
const headers=['类型','大小','名称','非空','默认值','补充','描述','扩展','左','类型','右','List显示','特殊取值描述','追加日期','追加原因'];
const previews=path.join(base,'sheet-previews');await fs.mkdir(previews,{recursive:true});
const short=s=>s.split(/[；。]/)[0].replace(/，API.*$/,'').replace(/，不.*$/,'').replace(/；.*/,'');
const units=s=>[...String(s)].reduce((a,c)=>a+(c.charCodeAt(0)>255?2:1),0);
const lines=(s,w)=>String(s||'').split('\n').reduce((n,l)=>n+Math.max(1,Math.ceil(units(l)/Math.max(2,w-1))),0);
const manifest=[];
for(let ti=0;ti<model.tables.length;ti++){
 const t=model.tables[ti],s=wb.worksheets.add(t.name);s.showGridLines=true;
 const end=t.columns.length+7;
 s.getRange(`A1:P${end}`).format.font={name:'宋体',size:12,color:'#000000'};
 s.getRange(`A1:P${end}`).format.rowHeight=18;
 for(let i=0;i<16;i++)s.getRange(`${cols[i]}1:${cols[i]}${end}`).format.columnWidth=widths[i];
 s.getRange('A1').values=[[t.name]];
 for(const row of [2,3]){s.mergeCells(`C${row}:D${row}`);s.mergeCells(`E${row}:G${row}`);s.mergeCells(`H${row}:N${row}`);}
 s.getRange('B2').values=[['表描述']];s.getRange('C2').values=[[t.label]];s.getRange('E2').values=[['做成日期']];s.getRange('H2').values=[[new Date('2026-11-13T00:00:00Z')]];s.getRange('H2').setNumberFormat('yyyy/m/d');
 s.getRange('B3').values=[['表名称']];s.getRange('C3').values=[[t.name]];s.getRange('E3').values=[['备注']];
 s.getRange('H3').values=[['主键：'+t.pk.join('、')+'；'+(t.section.startsWith('4.')?'需求定义书 '+t.section:'关联及工程支撑表')]];
 for(const r of ['B2','E2:G2','B3','E3:G3','B4:P4']){s.getRange(r).format.fill='#CCFFCC';s.getRange(r).format.font.bold=true;}
 s.getRange('B2:N3').format.borders={preset:'all',style:'thin',color:'#000000'};
 s.getRange('B2:N3').format.wrapText=true;
 s.getRange('A2:P2').format.rowHeight=Math.max(22,lines(t.label,27)*16);
 s.getRange('A3:P3').format.rowHeight=Math.max(25,lines(t.name,27)*16);
 s.getRange('B4:P4').values=[headers];s.getRange('B4:P4').format.horizontalAlignment='center';s.getRange('A4:P4').format.rowHeight=22;
 const data=t.columns.map(c=>{
  const m=/^([A-Z]+)(?:\(([^)]+)\))?(.*)$/.exec(c.type),type=m[1],size=m[2]||'';
  const extra=[];if(c.pk)extra.push('PK');if(c.auto)extra.push('自增');if(m[3].includes('UNSIGNED'))extra.push('无符号');
  if(t.fks.some(f=>f.cols.includes(c.name)))extra.push('FK');if(t.unique.some(u=>u.includes(c.name)))extra.push('UK');if(c.generated)extra.push('生成列');
  let rules=c.rule.split('；').filter(x=>x&&!/^(非空|可空|主键|内部生成|默认|无默认|FK→)/.test(x));
  const references=t.fks.filter(f=>f.cols[0]===c.name).map(f=>'FK → '+f.table+' ('+f.refs.join(', ')+')'+(f.cols.length>1?'；本表 ('+f.cols.join(', ')+')':''));
  if(c.generated)rules.push(c.generated);
  if(references.length)rules.push(...references);
  const ck=t.checks.filter(x=>t.columns.find(cc=>new RegExp('\\b'+cc.name+'\\b').test(x))?.name===c.name && !/^`\w+` (IN|>=|>)/.test(x));
  if(ck.length)rules.push(...ck.map(x=>t.name==='entity_mapping'&&x.includes("mapping_type='INSTITUTION'")?'INSTITUTION、MAJOR、OPTION 分别只填写对应目标ID，其余两个目标ID必须为空。':x));
  const unique=t.unique.filter(u=>u[0]===c.name);if(unique.length)rules.push(...unique.map(u=>'唯一：'+u.join('+')));
  rules=[...new Set(rules)];
  let def=c.default??'';
  // NULL and server expressions are intentional SQL notation, never Excel formulas.
  if(/^\d+$/.test(def))def=Number(def);
  return [type,size,c.name,c.nullable&&!c.pk?'':'Y',def,extra.join('\n'),short(c.description),'','','','','',rules.join('\n'),'',''];
 });
 s.getRange(`B5:P${4+t.columns.length}`).values=data;
 s.getRange(`B4:P${4+t.columns.length}`).format.borders={preset:'all',style:'thin',color:'#000000'};
 s.getRange(`B5:P${4+t.columns.length}`).format.wrapText=true;
 s.getRange(`B2:P${end}`).format.verticalAlignment='center';
 for(let i=0;i<data.length;i++){
   const lineCounts=data[i].map((v,j)=>lines(v,widths[j+1]));
   const height=Math.max(30,Math.ceil(Math.max(...lineCounts)*19.5+10));
   if(height>409)console.log('Tall row: '+t.name+'.'+t.columns[i].name+' '+height);
   s.getRange(`A${i+5}:P${i+5}`).format.rowHeight=Math.min(409,height);
 }
 s.getRange(`A${end}:P${end}`).format.fill='#0000FF';s.getRange(`A${end}:P${end}`).format.font.color='#FFFFFF';s.getRange(`A${end}`).values=[['END']];
 s.freezePanes.freezeRows(4);
 manifest.push({sheet:t.name,rowCount:t.columns.length,endRow:end,rows:data});
}
wb.recalculate();
const scan=await wb.inspect({kind:'match',searchTerm:'#REF!|#DIV/0!|#VALUE!|#NAME\\?|#NUM!',options:{useRegex:true,maxResults:30},summary:'最终错误扫描'});
await fs.writeFile(path.join(base,'workbook-scan.json'),scan.ndjson);
const book=await SpreadsheetFile.exportXlsx(wb);await book.save(path.join(out,'阳光高考志愿智能填报系统_数据库表结构.xlsx'));
await fs.writeFile(path.join(base,'workbook-manifest.json'),JSON.stringify(manifest,null,2));
for(let i=0;i<model.tables.length;i++){
 const t=model.tables[i],end=t.columns.length+7;
 const image=await wb.render({sheetName:t.name,range:`A1:P${end}`,scale:1,format:'png'});
 await fs.writeFile(path.join(previews,`${String(i+1).padStart(2,'0')}-${t.name}.png`),new Uint8Array(await image.arrayBuffer()));
 console.log('Rendered '+(i+1)+'/'+model.tables.length+' '+t.name);
}
console.log(JSON.stringify({workbook:'阳光高考志愿智能填报系统_数据库表结构.xlsx',sheets:model.tables.length,columns:manifest.reduce((n,s)=>n+s.rowCount,0)}));

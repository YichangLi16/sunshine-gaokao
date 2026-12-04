import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {instance} from './diagram-tools/node_modules/@viz-js/viz/dist/viz.js';
const base=path.dirname(fileURLToPath(import.meta.url));
const out=path.resolve(base,'../../outputs/gaokao-database-design-20261113');
const dir=path.join(out,'ER图');await fs.mkdir(dir,{recursive:true});
const model=JSON.parse(await fs.readFile(path.join(base,'model.json'),'utf8'));
const by=Object.fromEntries(model.tables.map(t=>[t.name,t]));
const groups=[
 ['账户与成绩',['sys_user','applicant_profile','applicant_subject','applicant_exam_score','applicant_qualification'],'#245774'],
 ['偏好与收藏',['applicant_preference','preference_region','preference_major','preference_exclusion','preference_attribute'],'#316756'],
 ['院校与专业',['institution','institution_alias','major','official_site','entity_mapping'],'#54638D'],
 ['招生与历史',['admission_path','admission_option','enrollment_plan','admission_record','score_segment'],'#246B7B'],
 ['规则与模型',['policy_rule','score_model','compatibility_rule','recommendation_parameter'],'#805A39'],
 ['导入与发布',['source_record','source_location','import_batch','staging_record','data_version','data_version_import','data_version_source'],'#526A48'],
 ['方案与版本',['recommendation_snapshot','volunteer_plan','plan_item','plan_scenario','plan_scenario_rule','plan_revision'],'#765D8D'],
 ['问答与运营',['qa_record','qa_source','audit_log','announcement'],'#8B585D']
];
const colors=Object.fromEntries(groups.flatMap(([,ns,color])=>ns.map(n=>[n,color])));
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const cell=(id,value,style,x,y,w,h)=>`<mxCell id="${escape(id)}" value="${escape(value)}" style="${escape(style)}" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>`;
const root='<mxCell id="0"/><mxCell id="1" parent="0"/>';
const graph=(name,body,w,h)=>`<diagram name="${escape(name)}"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" pageWidth="${w}" pageHeight="${h}" math="0" shadow="0"><root>${root}${body}</root></mxGraphModel></diagram>`;
const common='font-family="Microsoft YaHei, Noto Sans CJK SC, Arial, sans-serif"';
const svgOpen=(w,h)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${common}><rect width="100%" height="100%" fill="#fff"/><defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#7B8897"/></marker></defs>`;
const txt=(x,y,s,size=16,color='#263444',weight='400')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}">${escape(s)}</text>`;
const drawioPages=[],manifests=[];

// The overview lists every physical entity. Detailed sheets carry every FK and field.
let overview=svgOpen(2040,1600)+txt(60,68,model.title+' · 数据库模型总览',36,'#1A2A39','700')+txt(60,110,'28 个核心实体 + 13 张关联及支撑表 · 41 张表 / 487 个字段 / 110 条外键',20)+txt(60,143,'各模块的完整字段、外键名称和基数见后续 ER 分图；SQL 与 Excel 使用相同模型。',17,'#697989');
let ocell=cell('title','阳光高考志愿智能填报系统 · 数据库模型总览','text;html=0;fontSize=30;align=left;fontStyle=1;',60,25,1900,60);
ocell+=cell('overview-info','28 个核心实体 + 13 张关联及支撑表 · 41 张表 / 487 个字段 / 110 条外键\n各模块的完整字段、外键名称和基数见后续 ER 分图；SQL 与 Excel 使用相同模型。','text;html=0;fontSize=19;align=left;',60,87,1900,70);
for(let i=0;i<groups.length;i++){
 const [label,names,color]=groups[i],x=60+(i%4)*490,y=190+Math.floor(i/4)*590;
 overview+=`<rect x="${x}" y="${y}" width="460" height="550" rx="8" fill="#F8FAFC" stroke="#C7D1DA"/><rect x="${x}" y="${y}" width="460" height="58" rx="8" fill="${color}"/>`+txt(x+18,y+38,`${i+1}. ${label}`,23,'#fff','700');
 names.forEach((n,j)=>{overview+=txt(x+18,y+92+j*61,by[n].label,17,'#263444','600')+txt(x+18,y+115+j*61,n,15,'#617282');});
 ocell+=cell('module-'+i,`${i+1}. ${label}\n\n`+names.map(n=>`${by[n].label}\n${n}`).join('\n\n'),`rounded=1;whiteSpace=wrap;html=0;align=left;verticalAlign=top;spacing=18;fillColor=#F8FAFC;strokeColor=${color};fontSize=16;`,x,y,460,550);
}
overview+=txt(60,1445,'核心链路：考生档案 → 偏好与成绩 → 资格校验与推荐 → 志愿方案 → 保存版本',22,'#263444','600')+txt(60,1486,'数据链路：来源原件 → 导入暂存 → 发布版本 → 招生路径 / 招生选项 / 历史录取 / 一分一段',20)+txt(60,1530,'PK：主键    FK：外键    UK：唯一键    NN：非空    G：生成列    N：多个',17,'#617282')+'</svg>';
ocell+=cell('overview-footer','核心链路：考生档案 → 偏好与成绩 → 资格校验与推荐 → 志愿方案 → 保存版本\n\n数据链路：来源原件 → 导入暂存 → 发布版本 → 招生路径 / 招生选项 / 历史录取 / 一分一段\n\nPK：主键    FK：外键    UK：唯一键    NN：非空    G：生成列    N：多个','text;html=0;fontSize=20;align=left;',60,1405,1900,150);
await fs.writeFile(path.join(dir,'00_数据库模型总览.svg'),overview);await sharp(Buffer.from(overview)).png().toFile(path.join(dir,'00_数据库模型总览.png'));
drawioPages.push(graph('00 数据库模型总览',ocell,2040,1600));
const viz=await instance();
for(let gi=0;gi<groups.length;gi++){
 const [name,owned,color]=groups[gi],edges=owned.flatMap(n=>by[n].fks.map(f=>({...f,child:n}))),names=[...new Set([...owned,...edges.map(f=>f.table)])];
 const nodeInfo={};
 for(const n of names){
  const t=by[n],external=!owned.includes(n),referenced=new Set(edges.filter(f=>f.table===n).flatMap(f=>f.refs));
  const fields=external?t.columns.filter(c=>t.pk.includes(c.name)||referenced.has(c.name)):t.columns;
  nodeInfo[n]={t,external,fields,w:external?580:640,h:84+fields.length*25};
 }
 const lines=['digraph G {','graph [rankdir=LR, nodesep=0.65, ranksep=2.0, splines=spline, outputorder=edgesfirst, pad=0.25];','node [shape=box, fixedsize=true, label=""];','edge [fontname="Arial", fontsize=12, arrowsize=0.7];'];
 for(const n of names){const d=nodeInfo[n];lines.push(`"${n}" [width=${d.w/72},height=${d.h/72}];`);}
 for(const f of edges){
  const t=by[f.child],optional=f.cols.some(n=>t.columns.find(c=>c.name===n).nullable),one=[t.pk,...t.unique].some(u=>u.every(c=>f.cols.includes(c)));
  f.cardinality=`${optional?'0..1':'1'} : ${one?'0..1':'0..N'}`;
  lines.push(`"${f.table}" -> "${f.child}" [id="${f.name}",label="${f.name}  (${f.cardinality})"${f.table===f.child?',constraint=false':''}];`);
 }
 lines.push('}');
 const layout=viz.renderJSON(lines.join('\n'),{engine:'dot'}),bounds=layout.bb.split(',').map(Number),gw=bounds[2],gh=bounds[3],W=Math.ceil(gw+100),H=Math.ceil(gh+235),offsetX=50,offsetY=175;
 const xy=p=>[p[0]+offsetX,gh-p[1]+offsetY];
 let svg=svgOpen(W,H)+txt(50,55,`${String(gi+1).padStart(2,'0')} · ${name}`,34,'#1A2A39','700')+txt(50,92,`${owned.length} 张本模块表 · ${edges.length} 条外键 · 浅灰色框为关联模块表（仅显示被引用键）`,19)+txt(50,126,'连线方向：被引用表 → 引用表。标注为父端 : 子端基数；复合外键的字段对应见 SQL。',16,'#617282');
 let cells=cell('page-title',`${String(gi+1).padStart(2,'0')} · ${name}\n${owned.length} 张本模块表 / ${edges.length} 条外键；PK 主键，FK 外键，NN 非空，G 生成列。浅灰框为关联模块表。`,'text;html=0;fontSize=23;align=left;',50,20,1400,100);
 for(const obj of layout.objects||[]){
  const d=nodeInfo[obj.name];if(!d)continue;const p=xy(obj.pos.split(',').map(Number));d.x=p[0]-d.w/2;d.y=p[1]-d.h/2;
 }
 for(const e of layout.edges||[]){
  const f=edges.find(f=>f.name===e.id);if(!f)throw Error('Unmapped edge '+e.id);
  const segments=(e._draw_||[]).filter(x=>x.op==='b'),allPoints=[];
  for(const segment of segments){const pts=segment.points.map(xy);allPoints.push(...pts);let d=`M${pts[0].join(',')}`;for(let i=1;i<pts.length;i+=3)d+=' C'+pts.slice(i,i+3).map(p=>p.join(',')).join(' ');svg+=`<path d="${d}" fill="none" stroke="#7B8897" stroke-width="1.6" marker-end="url(#arrow)"/>`;}
  if(e.lp){const [lx,ly]=xy(e.lp.split(',').map(Number));const text=f.name+'  ('+f.cardinality+')';svg+=`<rect x="${lx-108}" y="${ly-13}" width="216" height="22" fill="white" fill-opacity=".94"/>`+`<text x="${lx}" y="${ly+3}" font-size="12" fill="#4F6275" text-anchor="middle">${escape(text)}</text>`;}
  const points=allPoints.slice(1,-1).filter((_,i)=>i%3===1).map(([x,y])=>`<mxPoint x="${x}" y="${y}"/>`).join('');
  cells+=`<mxCell id="${f.name}" value="${escape(f.name+' ('+f.cardinality+')')}" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=0;endArrow=classic;endFill=1;strokeColor=#7B8897;fontColor=#4F6275;fontSize=12;labelBackgroundColor=#FFFFFF;" edge="1" parent="1" source="n-${f.table}" target="n-${f.child}"><mxGeometry relative="1" as="geometry"><Array as="points">${points}</Array></mxGeometry></mxCell>`;
 }
 for(const n of names){
  const d=nodeInfo[n],{t,x,y,w,h,external,fields}=d,head=external?'#E9EDF2':colors[n];
  svg+=`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${external?'#F8FAFC':'#FFFFFF'}" stroke="${external?'#A6B3C0':head}" stroke-width="1.5"/><rect x="${x}" y="${y}" width="${w}" height="65" fill="${head}"/>`+txt(x+15,y+27,t.label+(external?' · 关联表':''),21,external?'#3F5266':'#FFFFFF','700')+txt(x+15,y+51,n,17,external?'#617282':'#EEF5FA');
  const htmlrows=[];
  fields.forEach((c,j)=>{
   const py=y+87+j*25,fk=t.fks.some(f=>f.cols.includes(c.name)),tags=[t.pk.includes(c.name)?'PK':'',fk?'FK':''].filter(Boolean).join('/');
   const flag=c.generated?'G':!c.nullable?'NN':'';
   if(j%2===1)svg+=`<rect x="${x+1}" y="${py-18}" width="${w-2}" height="25" fill="#F3F6F9"/>`;
   svg+=txt(x+12,py,tags,12,'#607A8E',t.pk.includes(c.name)?'700':'400')+txt(x+62,py,c.name,14,'#263444',t.pk.includes(c.name)?'600':'400')+txt(x+w-200,py,c.type.replace(' UNSIGNED',' U'),13,'#617282')+txt(x+w-27,py,flag,12,'#617282');
   htmlrows.push(`<tr><td style="width:48px">${tags}</td><td>${escape(c.name)}</td><td>${escape(c.type.replace(' UNSIGNED',' U'))}</td><td>${flag}</td></tr>`);
  });
  const value=`<div style="font-size:20px;font-weight:bold;color:${external?'#3F5266':head}">${escape(t.label)}${external?' · 关联表':''}</div><div style="font-size:16px;margin:5px 0 10px">${n}</div><table style="width:100%;border-collapse:collapse;font-size:13px;line-height:23px;text-align:left">${htmlrows.join('')}</table>`;
  cells+=cell('n-'+n,value,`rounded=0;whiteSpace=wrap;html=1;align=left;verticalAlign=top;spacing=12;fillColor=${external?'#F8FAFC':'#FFFFFF'};strokeColor=${external?'#A6B3C0':head};fontFamily=Microsoft YaHei;`,x,y,w,h);
 }
 svg+=txt(50,H-24,'数据库设计 · 2026-11-13    |    完整说明和字段取值见同名 Excel；外键编号与建表 SQL 一致。',16,'#617282')+'</svg>';
 const prefix=String(gi+1).padStart(2,'0')+'_'+name;
 await fs.writeFile(path.join(dir,prefix+'.svg'),svg);
 const max=7200,ratio=Math.min(1,max/Math.max(W,H));
 await sharp(Buffer.from(svg),{limitInputPixels:300e6}).resize({width:Math.round(W*ratio)}).png().toFile(path.join(dir,prefix+'.png'));
 drawioPages.push(graph(prefix,cells,W,H));
 manifests.push({page:prefix,tables:owned,external:names.filter(n=>!owned.includes(n)),foreignKeys:edges.map(f=>f.name),width:W,height:H,fields:owned.reduce((s,n)=>s+by[n].columns.length,0)});
 console.log(JSON.stringify({page:prefix,nodes:names.length,fks:edges.length,width:W,height:H}));
}
const owned=manifests.flatMap(p=>p.tables),fks=manifests.flatMap(p=>p.foreignKeys);
if(new Set(owned).size!==41||owned.length!==41||new Set(fks).size!==110||fks.length!==110)throw Error('Diagram coverage mismatch');
await fs.writeFile(path.join(out,'阳光高考志愿智能填报系统_ER图.drawio'),`<?xml version="1.0" encoding="UTF-8"?><mxfile host="app.diagrams.net" type="device">${drawioPages.join('')}</mxfile>`);
await fs.writeFile(path.join(base,'diagram-manifest.json'),JSON.stringify(manifests,null,2));
console.log('Covered 41 tables, 487 fields and 110 foreign keys across eight detail pages.');

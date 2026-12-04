import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const base=path.dirname(fileURLToPath(import.meta.url));
const model=JSON.parse(fs.readFileSync(path.join(base,'model.json'),'utf8'));
const database=fs.readFileSync(path.join(base,'validation-db.txt'),'utf8').trim();
if(!/^sunshine_design_verify_20261113_\d+$/.test(database))throw Error('Unexpected verification database');
const cmd="$c=Import-Clixml -LiteralPath 'C:\\dev\\gaokao-local\\private\\root.xml';@{user=$c.UserName;password=$c.GetNetworkCredential().Password}|ConvertTo-Json -Compress";
const cr=spawnSync('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',['-NoProfile','-NonInteractive','-Command',cmd],{encoding:'utf8',windowsHide:true});
const credentials=JSON.parse(cr.stdout.trim());
function query(sql){const r=spawnSync('C:/dev/mysql-8.4.13-winx64/bin/mysql.exe',['--host=127.0.0.1','--user='+credentials.user,'--batch','--raw','--default-character-set=utf8mb4'],{input:`USE \`${database}\`; SET time_zone='+00:00';\n`+sql,encoding:'utf8',env:{...process.env,MYSQL_PWD:credentials.password},windowsHide:true,maxBuffer:10e6});return {code:r.status,out:r.stdout,error:r.stderr};}
const quote=s=>"'"+String(s).replaceAll("'","''")+"'";
const special={
 sys_user:{login_name:'design_test_user'},source_record:{publisher:'设计验证',title:'合成测试原表',source_kind:'OFFICIAL'},
 policy_rule:{subject_expression:{all:['PHYSICS']},rule_type:'SUBJECT'},
 admission_path:{province_code:'21',admission_year:2026,admission_category:'ORDINARY',level_code:'BACHELOR',subject_category:'PHYSICS',batch_code:'BACHELOR',round_code:'INITIAL',admission_type:'ORDINARY'},
 applicant_profile:{province_code:'21',target_year:2026,admission_category:'ORDINARY',subject_category:'PHYSICS'},
 admission_option:{raw_school_code:'0001',raw_major_code:'01',unit_type:'MAJOR_SCHOOL',major_id:1},
 applicant_exam_score:{raw_score:600,full_score:750,rank_min:10001,rank_max:10200},
 entity_mapping:{target_institution_id:1,mapping_type:'INSTITUTION'},
 recommendation_snapshot:{playback_mode:'REVIEW_ONLY'},
 plan_item:{item_level:'MAJOR_SCHOOL'},
 plan_scenario:{node_type:'SCENARIO',province_code:'21',admission_year:2026},
 announcement:{announcement_type:'POLICY',source_id:1},audit_log:{actor_type:'USER',actor_id:1},
 score_segment:{segment_score:600,segment_count:200,cumulative_count:10200,rank_min:10001,rank_max:10200,province_code:'21',admission_year:2026,admission_category:'ORDINARY',subject_category:'PHYSICS'},
 data_version:{version_code:'DESIGN-TEST-1',scope_key:'21/2026/ORDINARY/BACHELOR/PHYSICS/INITIAL'}
};
function insert(name,override={}){
 const table=model.tables.find(t=>t.name===name),values={...special[name],...override};const cols=[],vs=[];
 for(const c of table.columns){if(c.generated)continue;let v=values[c.name];
  if(v===undefined){if(c.nullable||c.default!==undefined)continue;
   if(c.enum)v=c.enum[0];else if(/INT|DECIMAL/.test(c.type))v=/year/.test(c.name)?2026:1;
   else if(/JSON/.test(c.type))v={};else if(/DATE/.test(c.type))v='2026-11-13 00:00:00';
   else v=/CHAR\(64\)/.test(c.type)&&/hash|record_key/.test(c.name)?'a'.repeat(64):(c.name+'_test').slice(0,Number(/\((\d+)\)/.exec(c.type)?.[1]||200));
  }
  cols.push('`'+c.name+'`');vs.push(v===null?'NULL':typeof v==='number'?String(v):quote(typeof v==='object'?JSON.stringify(v):v));
 }
 return `INSERT INTO \`${name}\` (${cols}) VALUES (${vs});`;
}
const pending=[...model.tables],done=new Set(),order=[];
while(pending.length){let progress=false;for(let i=pending.length-1;i>=0;i--){const t=pending[i];const required=t.fks.filter(f=>f.cols.every(n=>!t.columns.find(c=>c.name===n).nullable)||f.cols.some(n=>special[t.name]?.[n]!==undefined));
 if(required.every(f=>done.has(f.table)||f.table===t.name)){order.push(t.name);done.add(t.name);pending.splice(i,1);progress=true;}}
 if(!progress)throw Error('Required FK cycle: '+pending.map(t=>t.name));}
const seed=process.argv.includes('--existing')?{code:0}:query('START TRANSACTION;\n'+order.map(n=>insert(n)).join('\n')+'\n'+insert('sys_user',{user_id:2,login_name:'design_test_other'})+'\n'+insert('applicant_profile',{profile_id:2,user_id:2,profile_key:'other-profile'})+'\n'+insert('data_version',{version_id:2,version_code:'DESIGN-TEST-2'})+'\n'+insert('admission_option',{option_id:2,raw_major_code:'02'})+'\n'+insert('recommendation_snapshot',{snapshot_id:2,owner_id:2,profile_id:2,request_id:'second-request'})+'\n'+insert('volunteer_plan',{plan_id:2,owner_id:2,profile_id:2})+'\nCOMMIT;');
if(seed.code!==0){console.log(seed.error);process.exit(1);}
const cases=[
 ['重复登录名',insert('sys_user',{user_id:3}),1062],
 ['非法角色',"UPDATE sys_user SET role_code='ROOT' WHERE user_id=1",3819],
 ['负数学费',"UPDATE applicant_preference SET max_tuition=-1 WHERE preference_id=1",3819],
 ['孤立来源外键',"UPDATE institution SET source_id=999 WHERE institution_id=1",1452],
 ['跨用户档案偏好',"UPDATE applicant_preference SET user_id=2,profile_id=1 WHERE preference_id=1",1452],
 ['成绩超过满分',"UPDATE applicant_exam_score SET raw_score=760 WHERE score_id=1",3819],
 ['位次区间反向',"UPDATE applicant_exam_score SET rank_min=100,rank_max=99 WHERE score_id=1",3819],
 ['位次仅一个边界',"UPDATE applicant_exam_score SET rank_max=NULL WHERE score_id=1",3819],
 ['资格引用其他档案成绩',"UPDATE applicant_qualification SET profile_id=2,related_score_id=1 WHERE qualification_id=1",1452],
 ['收藏缺招生选项',"UPDATE applicant_preference SET record_type='FAVORITE',option_id=NULL WHERE preference_id=1",3819],
 ['条件兼报缺表达式',"UPDATE compatibility_rule SET relation_type='CONDITIONAL',condition_expression=NULL WHERE compatibility_rule_id=1",3819],
 ['招生选项跨版本引用',insert('admission_option',{option_id:3,data_version_id:2,raw_major_code:'03'}),1452],
 ['未发布包设为活动',"UPDATE data_version SET is_active=1 WHERE version_id=1",3819],
 ['同范围两个活动包',"UPDATE data_version SET status='PUBLISHED',published_by=1,published_at=UTC_TIMESTAMP(3),is_active=1 WHERE version_id IN(1,2)",1062],
 ['征集缺剩余计划',"UPDATE enrollment_plan SET plan_kind='REMAINING',remaining_count=NULL WHERE enrollment_plan_id=1",3819],
 ['根条目位置重复',insert('plan_item',{item_id:2,option_id:2,within_parent_order:1}),1062],
 ['位置锁未锁内容',"UPDATE plan_item SET is_position_locked=1,is_locked=0 WHERE item_id=1",3819],
 ['方案引用他人快照',"UPDATE volunteer_plan SET current_snapshot_id=2 WHERE plan_id=1",1452],
 ['方案历史版本重复',insert('plan_revision'),1062],
 ['发布包引用不存在批次',"UPDATE data_version_import SET import_batch_id=999 WHERE version_id=1",1452],
 ['问答引用不存在来源',"UPDATE qa_source SET source_id=999 WHERE qa_id=1",1452],
 ['填报时间倒置',"UPDATE admission_path SET window_start='2026-07-01',window_end='2026-06-01' WHERE path_id=1",3819],
 ['政策公告没有来源',"UPDATE announcement SET source_id=NULL WHERE announcement_id=1",3819],
 ['非根场景没有父节点',"UPDATE plan_scenario SET node_type='SIMULTANEOUS_SET' WHERE scenario_id=1",3819],
 ['复制他人方案',"UPDATE volunteer_plan SET copy_from_plan_id=2 WHERE plan_id=1",1452],
 ['真实零分保留',"UPDATE applicant_exam_score SET raw_score=0 WHERE score_id=1",0],
 ['未知成绩保留NULL',"UPDATE applicant_exam_score SET raw_score=NULL WHERE score_id=1",0],
 ['征集真实零剩余计划',"UPDATE enrollment_plan SET plan_kind='REMAINING',remaining_count=0 WHERE enrollment_plan_id=1",0],
 ['完整锁定有效',"UPDATE plan_item SET is_locked=1,is_position_locked=1 WHERE item_id=1",0],
 ['当年投档区间保存',"UPDATE admission_record SET result_metric_type='PROGRAM_PLACEMENT',min_score=601,cutoff_rank_exact=NULL,cutoff_rank_min=13625,cutoff_rank_max=13928 WHERE record_id=1",0],
 ['同档案相同成绩分量去重',insert('applicant_exam_score',{score_id:2}),1062],
 ['同版本同分段去重',insert('score_segment',{segment_id:2}),1062],
 ['活动包有发布证据',"UPDATE data_version SET status='PUBLISHED',published_by=1,published_at=UTC_TIMESTAMP(3),is_active=1 WHERE version_id=1",0]
];
const results=[];
for(const [name,sql,expected] of cases){const r=query('START TRANSACTION;\n'+sql+';\nROLLBACK;');const actual=r.code===0?0:Number(/ERROR (\d+)/.exec(r.error)?.[1]);results.push({name,expected,actual,passed:actual===expected});}
const result={database,seededTables:order.length,cases:results,passed:results.every(r=>r.passed)};
fs.writeFileSync(path.join(base,'constraint-results.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify({passed:result.passed,seededTables:order.length,tests:results.length,failures:results.filter(r=>!r.passed)},null,2));
if(!result.passed)process.exit(1);

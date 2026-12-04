import json,re,sys
from pathlib import Path
BASE=Path(__file__).parent
OUT=BASE.parents[1]/'outputs'/'gaokao-database-design-20261113'
OUT.mkdir(parents=True,exist_ok=True)
a=json.loads((BASE/'srs-tables.json').read_text(encoding='utf-8'))
tables=[]
for i in range(28):
    label,description,_=a[75]['rows'][i+1]
    chinese,name=label.rsplit(' ',1)
    t={'name':name,'label':chinese,'description':description,'section':f'4.2.{i+1}','columns':[],'unique':[],'indexes':[],'checks':[],'fks':[]}
    for row in a[76+i]['rows'][1:]:
        name_,typ,rule,desc=[x.strip() for x in row]
        c={'name':name_,'type':typ.upper(),'nullable':'非空' not in rule,'description':desc,'rule':rule}
        c['pk']='主键' in rule
        if c['pk']: c.update(nullable=False,auto=True)
        m=re.search(r'(?:^|；)默认([^；，\s]+)',rule)
        if m: c['default']=m.group(1)
        if '不得提供默认' in rule:c.pop('default',None)
        ref=re.search(r'FK→(\w+)\.(\w+)',rule)
        if ref:t['fks'].append({'cols':[name_],'table':ref[1],'refs':[ref[2]]})
        enum=re.search(r'枚举([A-Z_/]+)',rule)
        if enum:c['enum']=enum[1].split('/');t['checks'].append(f"`{name_}` IN ("+','.join("'"+x+"'" for x in c['enum'])+")")
        if '非负' in rule:t['checks'].append(f'`{name_}` >= 0')
        if '大于0' in rule:t['checks'].append(f'`{name_}` > 0')
        if '仅允许0/1' in rule:t['checks'].append(f'`{name_}` IN (0,1)')
        t['columns'].append(c)
    tables.append(t)
by={t['name']:t for t in tables}
changes=[]
def col(name,typ,desc,nullable=False,default=None,pk=False,auto=False):
    c={'name':name,'type':typ,'description':desc,'nullable':nullable,'pk':pk,'auto':auto,'rule':'可空' if nullable else '非空'}
    if default is not None:c['default']=default
    return c
def add(name,label,cols,pk,fks=(),description=''):
    t={'name':name,'label':label,'description':description or label,'section':'物理设计拆分','columns':cols,'unique':[],'indexes':[],'checks':[],'fks':list(fks),'pk':pk}
    tables.append(t);by[name]=t;return t
def fk(cols,table,refs):return {'cols':cols.split(','),'table':table,'refs':refs.split(',')}
def remove(table,field,replacement):
    by[table]['columns']=[c for c in by[table]['columns'] if c['name']!=field]
    changes.append({'source':table+'.'+field,'target':replacement,'reason':'一对多或多对多集合拆分为子表，逐项保存并建立唯一键或外键。'})
def generated(table,name,typ,expr,desc):
    by[table]['columns'].append({'name':name,'type':typ,'nullable':True,'pk':False,'generated':expr,'description':desc,'rule':'数据库生成；不手工填写'})
def unique(table,*cols):by[table]['unique'].append(list(cols))
def index(table,*cols):by[table]['indexes'].append(list(cols))
def check(table,expr):by[table]['checks'].append(expr)
def replace_fk(table,field,new):by[table]['fks']=[f for f in by[table]['fks'] if f['cols']!=[field]]+[new]
U='BIGINT UNSIGNED'

# Repeating scalar values and entity references are stored as rows, not arrays.
remove('applicant_profile','selected_subjects','applicant_subject')
add('applicant_subject','档案再选科目',[col('profile_id',U,'所属不可变档案版本'),col('subject_code','VARCHAR(24)','单个再选科目代码')],['profile_id','subject_code'],[fk('profile_id','applicant_profile','profile_id')])
for field,child,label,key,typ in [
 ('region_codes','preference_region','偏好地区','region_code','VARCHAR(24)'),
 ('major_keywords','preference_major','偏好专业关键词','major_keyword','VARCHAR(200)'),
 ('exclude_option_ids','preference_exclusion','偏好排除选项','option_id',U)]:
    remove('applicant_preference',field,child)
    rel=[fk('preference_id','applicant_preference','preference_id')]
    if key=='option_id':rel.append(fk('option_id','admission_option','option_id'))
    add(child,label,[col('preference_id',U,'所属偏好配置'),col(key,typ,label+'的单个值')],['preference_id',key],rel)
remove('applicant_preference','institution_attributes','preference_attribute')
add('preference_attribute','偏好院校属性',[col('preference_id',U,'所属偏好配置'),col('attribute_code','VARCHAR(32)','批准的属性键，如OWNERSHIP'),col('attribute_value','VARCHAR(100)','该属性的单个目标值，如PUBLIC')],['preference_id','attribute_code','attribute_value'],[fk('preference_id','applicant_preference','preference_id')])
remove('institution','aliases','institution_alias')
add('institution_alias','院校历史名与别名',[col('institution_id',U,'所属院校版本'),col('alias_name','VARCHAR(200)','单个有依据的院校别名')],['institution_id','alias_name'],[fk('institution_id','institution','institution_id')])
for parent,field,child,label,pid,target,tid in [
 ('data_version','import_batch_ids','data_version_import','发布版本导入批次','version_id','import_batch','import_batch_id'),
 ('data_version','source_ids','data_version_source','发布版本来源','version_id','source_record','source_id'),
 ('plan_scenario','compatibility_rule_ids','plan_scenario_rule','报考场景兼报依据','scenario_id','compatibility_rule','compatibility_rule_id'),
 ('qa_record','source_ids','qa_source','问答引用来源','qa_id','source_record','source_id')]:
    remove(parent,field,child)
    add(child,label,[col(pid,U,'所属'+by[parent]['label']),col(tid,U,'关联'+by[target]['label'])],[pid,tid],[fk(pid,parent,pid),fk(tid,target,tid)])
add('source_location','来源文件位置',[col('location_id',U,'位置记录标识',pk=True,auto=True),col('source_id',U,'原件来源'),col('storage_key','VARCHAR(500)','受控文件或存储位置标识'),col('location_hash','CHAR(64)','规范位置标识的SHA-256'),col('created_at','DATETIME(3)','登记时间，UTC',default='CURRENT_TIMESTAMP(3)')],['location_id'],[fk('source_id','source_record','source_id')], '对应当前系统source_location。同一原件允许登记多个位置，不复制原始文件内容。')
unique('source_location','location_hash')
add('staging_record','导入原始行暂存',[col('staging_id',U,'暂存行标识',pk=True,auto=True),col('import_batch_id',U,'所属导入批次'),col('sheet_name','VARCHAR(100)','原工作表或附件分区'),col('source_row','INT UNSIGNED','原表行号'),col('admission_year','SMALLINT UNSIGNED','识别的招生年',True),col('subject_category','VARCHAR(40)','识别的科类',True),col('school_code','VARCHAR(40)','原院校代码，保留前导零',True),col('major_code','VARCHAR(80)','原专业代码，保留前导零',True),col('raw_payload','JSON','不可覆盖的原行字段对象'),col('issue_code','VARCHAR(64)','解析或校验问题码',True),col('issue_message','VARCHAR(1000)','问题定位与说明',True)],['staging_id'],[fk('import_batch_id','import_batch','import_batch_id')], '对应当前系统staging_record。保留原始行用于重放和查错，不作为考生查询的权威模型。')
unique('staging_record','import_batch_id','sheet_name','source_row');check('staging_record','source_row > 0')
add('plan_revision','方案保存版本',[col('plan_id',U,'所属方案'),col('plan_version','INT UNSIGNED','本次成功保存的版本号'),col('snapshot_id',U,'该版本的不可变快照'),col('save_request_id','VARCHAR(64)','保存幂等标识'),col('created_at','DATETIME(3)','保存完成时间，UTC',default='CURRENT_TIMESTAMP(3)')],['plan_id','plan_version'],[fk('plan_id','volunteer_plan','plan_id'),fk('snapshot_id','recommendation_snapshot','snapshot_id')], '记录方案每次成功保存及其快照，当前快照指针更新后仍可查询历史版本。')
unique('plan_revision','plan_id','save_request_id');check('plan_revision','plan_version > 0')

# Stable business keys, version ownership, and nullable business-key normalization.
unique('sys_user','login_name')
unique('applicant_profile','profile_key','profile_version');unique('applicant_profile','profile_id','user_id')
generated('applicant_exam_score','direction_key','VARCHAR(64)',"COALESCE(direction_code,'')",'方向为空时使用空串组成唯一键，避免NULL允许重复成绩。')
unique('applicant_exam_score','profile_id','exam_code','direction_key','component_code');unique('applicant_exam_score','score_id','profile_id')
replace_fk('applicant_qualification','related_score_id',fk('related_score_id,profile_id','applicant_exam_score','score_id,profile_id'))
replace_fk('applicant_preference','profile_id',fk('profile_id,user_id','applicant_profile','profile_id,user_id'))
unique('applicant_preference','user_id','option_id')
check('applicant_preference',"(record_type='FAVORITE' AND option_id IS NOT NULL) OR (record_type='FILTER' AND option_id IS NULL)")
for t,key in [('institution','institution_key'),('major','major_key')]:unique(t,key,'data_version_id');unique(t,by[t]['columns'][0]['name'],'data_version_id')
generated('admission_path','direction_key','VARCHAR(64)',"COALESCE(direction_code,'')",'方向为空时参与完整招生路径唯一键。')
unique('admission_path','data_version_id','province_code','admission_year','admission_category','level_code','subject_category','batch_code','round_code','admission_type','direction_key')
unique('admission_path','path_id','data_version_id')
for field,target,idfield in [('path_id','admission_path','path_id'),('institution_id','institution','institution_id'),('major_id','major','major_id')]:
    replace_fk('admission_option',field,fk(field+',data_version_id',target,idfield+',data_version_id'))
for name,raw,size in [('school_code_key','raw_school_code',32),('major_code_key','raw_major_code',32),('campus_key','campus_code',64),('direction_key','direction_code',64),('cooperation_key','cooperation_type',32)]:
    generated('admission_option',name,f'VARCHAR({size})',f"COALESCE({raw},'')",'规范空值组成招生选项唯一业务键，不修改原始代码。')
unique('admission_option','path_id','institution_id','school_code_key','major_code_key','campus_key','direction_key','cooperation_key','unit_type')
unique('admission_option','option_id','path_id','data_version_id')
by['admission_record']['columns'].append(col('record_key','CHAR(64)','完整结果上下文和原始单元规范串的SHA-256，包含路径、原院校专业代码、原名称、结果口径、粒度及模型；用于同版本去重。'))
unique('admission_record','data_version_id','record_key')
replace_fk('enrollment_plan','option_id',fk('option_id,path_id,data_version_id','admission_option','option_id,path_id,data_version_id'))
unique('enrollment_plan','option_id','path_id','plan_kind','data_version_id')
check('enrollment_plan',"plan_kind <> 'REMAINING' OR remaining_count IS NOT NULL")
generated('score_segment','direction_key','VARCHAR(64)',"COALESCE(direction_code,'')",'空方向规范键，仅用于去重。')
generated('score_segment','model_key','BIGINT UNSIGNED','COALESCE(score_model_id,0)','缺少模型时使用0构成唯一键，不表示真实分数模型。')
unique('score_segment','data_version_id','province_code','admission_year','admission_category','subject_category','direction_key','model_key','segment_score')
for table,key,version in [('policy_rule','rule_key','rule_version'),('score_model','model_key','model_version'),('compatibility_rule','rule_key','rule_version'),('recommendation_parameter','parameter_key','parameter_version')]:unique(table,key,version)
check('policy_rule',"rule_type <> 'SUBJECT' OR subject_expression IS NOT NULL")
check('policy_rule',"rule_type <> 'STRUCTURE' OR (unit_type IS NOT NULL AND max_items IS NOT NULL)")
check('compatibility_rule',"relation_type <> 'CONDITIONAL' OR condition_expression IS NOT NULL")
check('entity_mapping',"(mapping_type='INSTITUTION' AND target_institution_id IS NOT NULL AND target_major_id IS NULL AND target_option_id IS NULL) OR (mapping_type='MAJOR' AND target_institution_id IS NULL AND target_major_id IS NOT NULL AND target_option_id IS NULL) OR (mapping_type='OPTION' AND target_institution_id IS NULL AND target_major_id IS NULL AND target_option_id IS NOT NULL)")
unique('import_batch','request_id')
unique('data_version','version_code')
generated('data_version','active_scope_key','VARCHAR(500)',"CASE WHEN is_active=1 THEN scope_key ELSE NULL END",'仅活动包生成范围键，用唯一索引保证同一发布范围只有一个活动包。')
unique('data_version','active_scope_key')
check('data_version',"is_active=0 OR (status='PUBLISHED' AND published_by IS NOT NULL AND published_at IS NOT NULL AND withdrawal_state='NORMAL')")
check('data_version',"status <> 'PUBLISHED' OR (published_by IS NOT NULL AND published_at IS NOT NULL)")
unique('recommendation_snapshot','owner_id','request_id');unique('recommendation_snapshot','snapshot_id','owner_id','profile_id','path_id')
replace_fk('recommendation_snapshot','profile_id',fk('profile_id,owner_id','applicant_profile','profile_id,user_id'))
replace_fk('volunteer_plan','profile_id',fk('profile_id,owner_id','applicant_profile','profile_id,user_id'))
for field in ['current_snapshot_id','preview_snapshot_id']:replace_fk('volunteer_plan',field,fk(field+',owner_id,profile_id,path_id','recommendation_snapshot','snapshot_id,owner_id,profile_id,path_id'))
unique('volunteer_plan','owner_id','generation_request_id');unique('volunteer_plan','owner_id','last_save_request_id');unique('volunteer_plan','plan_id','owner_id')
unique('plan_scenario','scenario_id','owner_id');unique('plan_scenario','scenario_id','parent_scenario_id')
unique('plan_scenario','scenario_id','owner_id','province_code','admission_year')
replace_fk('plan_scenario','parent_scenario_id',fk('parent_scenario_id,owner_id,province_code,admission_year','plan_scenario','scenario_id,owner_id,province_code,admission_year'))
replace_fk('volunteer_plan','scenario_id',fk('scenario_id,owner_id','plan_scenario','scenario_id,owner_id'))
replace_fk('volunteer_plan','plan_set_id',fk('plan_set_id,scenario_id','plan_scenario','scenario_id,parent_scenario_id'))
replace_fk('volunteer_plan','copy_from_plan_id',fk('copy_from_plan_id,owner_id','volunteer_plan','plan_id,owner_id'))
check('volunteer_plan','plan_set_id IS NULL OR scenario_id IS NOT NULL')
unique('plan_item','item_id','plan_id');unique('plan_item','plan_id','option_id')
replace_fk('plan_item','parent_item_id',fk('parent_item_id,plan_id','plan_item','item_id,plan_id'))
generated('plan_item','parent_order_key','BIGINT UNSIGNED','COALESCE(parent_item_id,0)','根层使用0组成位置唯一键，保证根条目也不能重复占位。')
unique('plan_item','plan_id','parent_order_key','within_parent_order')
check('plan_item','is_position_locked=0 OR is_locked=1')
check('plan_scenario',"(node_type='SCENARIO' AND parent_scenario_id IS NULL) OR (node_type<>'SCENARIO' AND parent_scenario_id IS NOT NULL)")
check('announcement',"announcement_type <> 'POLICY' OR source_id IS NOT NULL")
check('announcement',"status <> 'PUBLISHED' OR (published_by IS NOT NULL AND published_at IS NOT NULL)")
check('audit_log',"(actor_type='USER' AND actor_id IS NOT NULL) OR (actor_type='SYSTEM' AND actor_id IS NULL)")

# Scalar boundaries and same-row consistency remain SQL-enforced.
for table,low,high in [('applicant_exam_score','rank_min','rank_max'),('admission_record','cutoff_rank_min','cutoff_rank_max'),('score_segment','rank_min','rank_max')]:
    check(table,f'({low} IS NULL AND {high} IS NULL) OR ({low} IS NOT NULL AND {high} IS NOT NULL AND {low}>0 AND {high}>={low})')
check('applicant_exam_score','raw_score IS NULL OR full_score IS NULL OR raw_score<=full_score')
check('score_segment','segment_count IS NULL OR cumulative_count IS NULL OR cumulative_count>=segment_count')
check('score_segment','rank_max IS NULL OR cumulative_count IS NULL OR rank_max<=cumulative_count')
check('admission_path','window_start IS NULL OR window_end IS NULL OR window_end>window_start')
check('announcement','valid_from IS NULL OR valid_until IS NULL OR valid_until>=valid_from')
check('policy_rule','effective_to_year IS NULL OR effective_to_year>=effective_from_year')
for table,cols in {
 'applicant_profile':[['user_id','target_year','profile_version']],
 'admission_path':[['admission_year','province_code','admission_category','subject_category','batch_code','round_code']],
 'institution':[['name']], 'major':[['name']],
 'admission_option':[['institution_id','path_id'],['major_id','path_id']],
 'admission_record':[['path_id','institution_id','major_id','result_metric_type']],
 'score_segment':[['admission_year','subject_category','segment_score']],
 'volunteer_plan':[['owner_id','updated_at']], 'qa_record':[['owner_id','created_at']],
 'audit_log':[['actor_id','occurred_at'],['request_id'],['object_type','object_id']],
 'source_record':[['file_hash'],['effective_year']],
 'staging_record':[['import_batch_id','admission_year','subject_category']],
 'official_site':[['institution_id','site_kind']], 'announcement':[['status','effective_year','valid_from']]
}.items():
    for c in cols:index(table,*c)
for t in tables:
    t['pk']=t.get('pk') or [c['name'] for c in t['columns'] if c.get('pk')]
for t in tables:
    t['pk']=t.get('pk') or [c['name'] for c in t['columns'] if c.get('pk')]
    for c in t['columns']:
        if c['name'] in t['pk']:c['pk']=True
        if c.get('nullable') and not c.get('generated') and 'default' not in c:c['default']='NULL'
    # Explicit indexes are emitted for every FK; do not rely on unnamed implicit indexes.
    for f in t['fks']:
        if not any(x[:len(f['cols'])]==f['cols'] for x in [t['pk']]+t['unique']+t['indexes']):t['indexes'].append(f['cols'])
    t['checks']=list(dict.fromkeys(t['checks']))
    assert len({c['name'] for c in t['columns']})==len(t['columns']),t['name']
    for f in t['fks']:
        target=by[f['table']]
        assert f['refs'] in [target['pk']]+target['unique'],(t['name'],f)
        for c,ref in zip(f['cols'],f['refs']):
            assert next(x['type'] for x in t['columns'] if x['name']==c)==next(x['type'] for x in target['columns'] if x['name']==ref),(t['name'],c)

model={'title':'阳光高考志愿智能填报系统','date':'2026-11-13','database':'sunshine_gaokao_design','tables':tables,'normalizedMappings':changes,'coreCount':28}
(BASE/'model.json').write_text(json.dumps(model,ensure_ascii=False,indent=2),encoding='utf-8')
def quote(x):return "'"+str(x).replace("'","''").replace('\\','\\\\')+"'"
def ids(xs):return ','.join('`'+x+'`' for x in xs)
def default(x):return x if x=='NULL' or re.match(r'^(CURRENT_TIMESTAMP\(3\)|\d+)$',x) else quote(x)
sql=['-- 阳光高考志愿智能填报系统 数据库设计','-- MySQL 8.4 / InnoDB / utf8mb4；设计库，不覆盖现有开发库。','-- 按需求书4.2设计，逻辑集合拆分为关联表。服务层校验说明见随附设计说明。',"SET NAMES utf8mb4;","SET time_zone='+00:00';",'CREATE DATABASE IF NOT EXISTS `sunshine_gaokao_design` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;','USE `sunshine_gaokao_design`;','']
for ti,t in enumerate(tables,1):
    lines=[]
    for c in t['columns']:
        line='  `'+c['name']+'` '+c['type']
        if c.get('generated'):line+=' GENERATED ALWAYS AS ('+c['generated']+') STORED'
        else:
            line+= ' NULL' if c['nullable'] else ' NOT NULL'
            if c.get('auto'):line+=' AUTO_INCREMENT'
            if 'default' in c:line+=' DEFAULT '+default(c['default'])
        line+=' COMMENT '+quote(c['description']);lines.append(line)
    lines.append('  PRIMARY KEY ('+ids(t['pk'])+')')
    for i,u in enumerate(t['unique'],1):lines.append(f'  UNIQUE KEY `uk_{ti:02}_{i:02}` ('+ids(u)+')')
    for i,x in enumerate(t['indexes'],1):lines.append(f'  KEY `ix_{ti:02}_{i:02}` ('+ids(x)+')')
    for i,x in enumerate(t['checks'],1):lines.append(f'  CONSTRAINT `ck_{ti:02}_{i:02}` CHECK ('+x+')')
    sql+=['-- '+t['label'],f'CREATE TABLE `{t["name"]}` (',',\n'.join(lines),') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='+quote(t['label'])+';','']
sql+=['-- 所有表建立后添加外键，处理版本与规则之间的相互引用。']
for ti,t in enumerate(tables,1):
    for fi,f in enumerate(t['fks'],1):
        f['name']=f'fk_{ti:02}_{fi:02}'
        sql.append(f'ALTER TABLE `{t["name"]}` ADD CONSTRAINT `{f["name"]}` FOREIGN KEY ('+ids(f['cols'])+') REFERENCES `'+f['table']+'` ('+ids(f['refs'])+') ON DELETE RESTRICT ON UPDATE RESTRICT;')
(OUT/'阳光高考志愿智能填报系统_数据库.sql').write_text('\n'.join(sql)+'\n',encoding='utf-8')
(BASE/'model.json').write_text(json.dumps(model,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'tables':len(tables),'columns':sum(len(t['columns']) for t in tables),'foreignKeys':sum(len(t['fks']) for t in tables),'checks':sum(len(t['checks']) for t in tables),'output':str(OUT)},ensure_ascii=False))

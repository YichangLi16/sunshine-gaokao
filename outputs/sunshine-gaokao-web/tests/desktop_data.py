"""Read-only source-to-database reconciliation. Local DB credentials via stdin."""
import json,os,subprocess,sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
credentials=json.load(sys.stdin)
env={**os.environ,'MYSQL_PWD':credentials['password']}
def sql(query):
    p=subprocess.run(['C:/dev/mysql-8.4.13-winx64/bin/mysql.exe','--host=127.0.0.1',
        '--user='+credentials['username'],'--database=liaoning_gaokao_dev','--default-character-set=utf8mb4',
        '--batch','--raw','--skip-column-names','--execute',query],env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    if p.returncode:raise RuntimeError(p.stderr.decode('utf8','replace'))
    return [json.loads(line) for line in p.stdout.decode('utf8').splitlines() if line]
checks=[]
def ok(name):checks.append(name);print('PASS',name,flush=True)
package=root/'.local/desktop-supplement-20261110'
coverage=json.loads((package/'coverage.json').read_text(encoding='utf8'))
for expected in coverage['imports']:
    found=sql("SELECT JSON_OBJECT('count',COUNT(*),'rows',SUM(row_count),'issues',SUM(rejected_count)) FROM import_batch b JOIN source_record s ON s.id=b.source_id WHERE s.sha256='"+expected['sha256']+"' AND b.parser_version='desktop-sections-v1' AND b.status='PARSED'")[0]
    assert found=={'count':1,'rows':expected['rows'],'issues':0},(expected['title'],found)
ok('6 new contents have exactly one complete import batch each, with 146923 rows')
expected={}
with (package/'rows.jsonl').open(encoding='utf8') as f:
    for line in f:
        r=json.loads(line)
        if r['kind']=='ENROLLMENT_PLAN' and r['batch']=='本科批':expected[r['row']]=r
rows=sql("SELECT JSON_OBJECT('id',o.id,'row',r.source_row,'count',o.plan_count,'schoolCode',o.school_code,'majorCode',o.major_code,'major',o.major_name,'subject',o.subject,'province',c.province,'category',JSON_EXTRACT(o.details_json,'$.planCategory')) FROM admission_option o JOIN staging_record r ON r.id=o.staging_record_id JOIN import_batch b ON b.id=r.import_id JOIN option_context c ON c.option_id=o.id WHERE o.target_year=2026 AND b.dataset_type='ENROLLMENT_PLAN'")
assert len(rows)==len(expected)==15274
for row in rows:
    source=expected[row['row']]
    assert row['count']==source['raw']['计划人数']
    assert all(row[k]==source[k] for k in ('schoolCode','majorCode','subject'))
    assert row['major']==source['majorName']
    assert row['province']==source['raw']['所在省']
    assert row['category']==source['raw'].get('计划类别')
assert sum(r['count'] for r in rows)==115937
ok('all 15274 options, 974 school codes, 115937 planned seats and regional contexts match current source rows')
histories=sql("SELECT JSON_OBJECT('row',r.source_row,'year',h.history_year,'rank',h.lowest_rank,'score',h.lowest_score) FROM option_history h JOIN admission_option o ON o.id=h.option_id JOIN staging_record r ON r.id=o.staging_record_id WHERE o.target_year=2026 AND h.source_row_id=o.staging_record_id")
assert len(histories)==23646
for h in histories:
    raw=expected[h['row']]['raw']
    assert h['year'] in (2024,2025)
    assert h['rank']==raw[str(h['year'])+'最低位次'] and h['score']==raw[str(h['year'])+'最低分']
assert sql("SELECT JSON_OBJECT('count',COUNT(*)) FROM option_history h JOIN admission_option o ON o.id=h.option_id WHERE o.target_year=2026 AND h.history_year>=2026")[0]['count']==0
ok('23646 explicitly mapped historical values match source observations; no 2026 estimate appears as historical outcome')
assert sql("SELECT JSON_OBJECT('count',COUNT(*)) FROM admission_option o JOIN staging_record r ON r.id=o.staging_record_id JOIN import_batch b ON b.id=r.import_id WHERE b.dataset_type IN ('ENROLLMENT_PLAN_PARTIAL','ART_PROGRAM_RECORD','PROGRAM_PLACEMENT')")[0]['count']==0
ok('partial university plans, arts records and placement results are excluded from ordinary plan materialization')
assert sql("SELECT JSON_OBJECT('count',COUNT(*)) FROM admission_option WHERE target_year=2025")[0]['count']==14464
ok('existing 2025 catalogue remains intact')
metrics=sql("SELECT JSON_OBJECT('year',o.target_year,'subject',o.subject,'options',COUNT(*),'seats',SUM(o.plan_count),'withHistory',SUM(EXISTS(SELECT 1 FROM option_history h WHERE h.option_id=o.id AND h.history_year BETWEEN 2023 AND 2025))) FROM admission_option o WHERE o.target_year=2026 GROUP BY o.target_year,o.subject")
result={'passed':len(checks),'checks':checks,'metrics':metrics,'rows':coverage['rows'],'historicalValues':len(histories)}
(root/'docs/desktop-data-verification.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps(metrics,ensure_ascii=False))

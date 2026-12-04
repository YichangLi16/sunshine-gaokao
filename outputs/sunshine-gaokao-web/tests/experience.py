import urllib.request,urllib.error,http.cookiejar,json,uuid
from pathlib import Path
from urllib.parse import quote
base='http://127.0.0.1:8081/api';opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()));csrf='';checks=[]
def call(path,body=None,method=None,status=200):
 global csrf
 req=urllib.request.Request(base+path,data=None if body is None else json.dumps(body).encode(),method=method or ('GET' if body is None else 'POST'),headers={'Content-Type':'application/json','X-CSRF-Token':csrf})
 try:
  with opener.open(req,timeout=55) as r:actual=r.status;result=json.load(r)
 except urllib.error.HTTPError as e:actual=e.code;result=json.load(e)
 assert actual==status,(path,actual,result)
 data=result.get('data',result)
 if isinstance(data,dict) and data.get('csrfToken'):csrf=data['csrfToken']
 return data
def passed(name):checks.append(name);print('PASS '+name,flush=True)
call('/auth/session')
schools=call('/catalog/schools');assert schools['total']==951 and len({s['code'] for s in schools['items']})==9;passed('school-first catalog groups 951 unique institutions')
pk=call('/catalog/schools?q='+quote('北京大学'));assert len(pk['items'])==2 and {s['code'] for s in pk['items']}=={'0001','9001'};passed('medical campus remains a separate admission code')
options=call('/catalog/schools/0141/options');assert options['total']>0 and all(x['schoolCode']=='0141' for x in options['items']);passed('school detail contains only its own programs')
assert all(2022 <= h['year'] < 2025 for x in options['items'] for h in x['history']);passed('historical reference excludes target-year outcomes')
dist=call('/scores/distribution')['items'];assert sum(r['count'] for r in dist)==143368;passed('distribution conserves actual 2025 source population')
seg=next(s for s in dist if s['low']<=586<=s['high']);assert seg['rankLow']==18007 and seg['rankHigh']==18370;passed('ties retain score-to-rank interval')
assert any(s['low']==707 and s['high']==750 for s in dist);passed('top score range is preserved as an interval')
call('/scores/distribution?subject=bad',status=422);passed('invalid score context rejected')
call('/me/plans/generate',{'count':12,'strategy':'BALANCED'},status=401);passed('generation requires an authenticated account')
call('/assistant/chat',{'message':'test'},status=401);passed('paid chat proxy requires authentication')
user='planning_'+uuid.uuid4().hex[:10];password='Planning-'+uuid.uuid4().hex
call('/auth/register',{'username':user,'password':password});call('/me/plans/generate',{'count':12,'strategy':'BALANCED'},status=422);passed('generation blocks incomplete applicant profiles')
profile={'year':2025,'version':0,'displayName':'自动编排测试','score':586,'rank':18300,'rankSource':'本人提供','first':'物理','seconds':['化学','生物'],'majors':'','budget':10000}
call('/me/profile',profile,'PUT')
prefs={'count':12,'strategy':'BALANCED','majors':'','provinces':'辽宁','budget':10000}
plan=call('/me/plans/generate',prefs);assert plan['items'] and len(plan['items'])<=12 and plan['generation']['generated']==len(plan['items']);passed('generation creates and saves a real option-filled plan')
assert all(x['subject']=='物理类' and float(x['tuition'])<=10000 for x in plan['items']);passed('generation respects subject and budget constraints')
assert all(x['riskLevel'] in ['冲','稳','保'] and x['reason'] for x in plan['items']);passed('every generated option has a tier and reproducible reason')
assert len({x['id'] for x in plan['items']})==len(plan['items']);passed('generated plan contains no duplicates')
assert all(x['province']=='辽宁' for x in plan['generation']['items']);passed('generation keeps requested geographic preference')
pid=plan['id'];snapshot=call('/me/plans/'+pid+'/export');assert snapshot['plan']['generation']['rule']=='PREFERENCE-YEAR-2';passed('generated preferences and rule freeze in saved snapshot')
original_generation=json.loads(json.dumps(plan['generation']))
assert original_generation['recordType']=='ORIGINAL_GENERATION' and original_generation['profileChanged'] is False
assert original_generation['profile']['score']==586 and original_generation['profile']['rank']==18300
passed('new generation identifies its original applicant context without a false change warning')
call('/me/plans/generate',{**prefs,'majors':'绝不可能存在的专业XYZ'},status=422);passed('no candidates does not invent or relax preferences')
call('/me/plans/generate',{**prefs,'count':500},status=422);passed('invalid requested capacity rejected')
profile['version']=1;profile['rank']=1;call('/me/profile',profile,'PUT');call('/me/plans/generate',prefs,status=422);passed('score-rank conflicts block generation')
profile['version']=2;profile['rank']=None;call('/me/profile',profile,'PUT');second=call('/me/plans/generate',prefs);assert second['generation']['rank']==18370;passed('missing personal rank uses interval end without inventing precise rank')
profile['version']=3;profile['score']=600;call('/me/profile',profile,'PUT')
reloaded=call('/me/plans/'+pid);assert reloaded['generation']['profileChanged'] is True;passed('changed applicant profile is flagged on the original generated plan')
remaining=plan['items'][:-1]
edited=call('/me/plans/'+pid,{'name':plan['name'],'version':plan['version'],'items':[{'id':item['id'],'lockedContent':False,'lockedPosition':False} for item in remaining]},'PUT')
assert edited['version']==plan['version']+1 and [item['id'] for item in edited['items']]==[item['id'] for item in remaining]
assert edited['generation']['currentCount']==len(remaining) and edited['generation']['profileChanged'] is True
expected_distribution={level:sum(item.get('riskLevel')==level for item in edited['items']) for level in ['冲','稳','保']}
assert edited['generation']['currentDistribution']==expected_distribution and sum(expected_distribution.values())==len(remaining)
passed('manual removal saves the actual item count and current tier distribution')
assert edited['generation']['recordType']=='ORIGINAL_GENERATION'
assert edited['generation']['generated']==original_generation['generated'] and edited['generation']['items']==original_generation['items'] and edited['generation']['distribution']==original_generation['distribution']
passed('manual edits preserve the explicitly labelled original generation record')
edited_snapshot=call('/me/plans/'+pid+'/export')
assert edited_snapshot['profile']['score']==586 and edited_snapshot['profile']['rank']==18300
assert edited_snapshot['profile']==original_generation['profile'] and edited_snapshot['plan']['generation']['rank']==18300
passed('edited generated snapshot retains original score and rank after applicant changes')
assert edited_snapshot['plan']['generation']['profileChanged'] is True and edited_snapshot['plan']['generation']['currentCount']==len(remaining)
assert edited_snapshot['plan']['generation']['currentDistribution']==expected_distribution and edited_snapshot['plan']['items']==edited['items']
assert edited_snapshot['plan']['generation']['generated']==original_generation['generated'] and edited_snapshot['plan']['generation']['items']==original_generation['items']
passed('export freezes current edited items alongside the unchanged original generation record')
status=call('/assistant/status');assert 'configured' in status and 'key' not in status and 'token' not in status;passed('assistant status never returns credentials')
call('/assistant/chat',{'message':'x'*1501},status=422);passed('assistant input size is bounded')
report={'passed':len(checks),'checks':checks,'testUser':user,'planId':pid,'generationCount':len(plan['items']),'note':'Synthetic QA profile. No private account data or API credentials in report.'}
Path('docs/experience-results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print('Experience checks passed:',len(checks))


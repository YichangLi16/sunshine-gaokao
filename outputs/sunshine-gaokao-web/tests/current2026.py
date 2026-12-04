"""Year isolation, opt-in preferences, deletion ownership and stale-write regressions.
Creates disposable local QA accounts, never touches existing user plans.
"""
import urllib.request,urllib.error,http.cookiejar,json,uuid
from urllib.parse import quote
from pathlib import Path
base='http://127.0.0.1:8081/api'
checks=[]
class Client:
 def __init__(self):self.opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()));self.csrf=''
 def call(self,path,body=None,method=None,status=200):
  req=urllib.request.Request(base+path,data=None if body is None else json.dumps(body).encode(),method=method or ('POST' if body is not None else 'GET'),headers={'Content-Type':'application/json','X-CSRF-Token':self.csrf})
  try:
   with self.opener.open(req,timeout=90) as r:actual=r.status;result=json.load(r)
  except urllib.error.HTTPError as e:actual=e.code;result=json.load(e)
  assert actual==status,(path,actual,result)
  d=result.get('data',result)
  if isinstance(d,dict) and d.get('csrfToken'):self.csrf=d['csrfToken']
  return d
 def register(self):
  self.call('/auth/session');self.call('/auth/register',{'username':'yearqa_'+uuid.uuid4().hex[:12],'password':'Year-QA-only-2026-password'})
def ok(name):checks.append(name);print('PASS',name,flush=True)
a=Client();a.register();b=Client();b.register()
assert a.call('/explore/schools')['total']==974;ok('unified browsing uses 974 current-year school codes')
options=a.call('/explore/schools/0140/options')['items']
assert any(any(h['year']==2025 for h in o['history']) for o in options);assert all(h['year']<2026 for o in options for h in o['history']);ok('unified major histories include 2025 and exclude target year outcomes')
assert a.call('/planning/availability?year=2026')['canGenerate'];ok('2026 plans and score segments enable generation')
prefs={'year':2026,'count':112,'strategy':'BALANCED','majors':'','provinces':'','budget':None,'relatedMajors':True,'nearbyRegions':True,'aiAssisted':False}
assert a.call('/me/plans/generate',{**prefs,'year':2025},status=422)['error']['code']=='INVALID_YEAR';ok('past year generation rejected')
assert a.call('/me/plans/generate',{**prefs,'count':12},status=422)['error']['code']=='INVALID_GENERATION';ok('custom capacity rejected')
a.call('/me/profile',{'year':2026,'version':0,'displayName':'联合推荐测试','score':586,'rank':None,'rankSource':'本人提供','first':'物理','seconds':['化学','生物'],'majors':'计算机','budget':None},'PUT')
generated=a.call('/me/plans/generate',prefs)
assert len(generated['items'])==112 and len({o['id'] for o in generated['items']})==112
assert generated['generation']['year']==2026 and generated['generation']['rankInterval']==[18246,18580]
assert generated['generation']['ai']['status']=='DISABLED'
assert all(2023<=h['year']<2026 for o in generated['generation']['items'] for h in o['history'])
ok('112 distinct current-year options generated using actual 2026 rank interval and prior-year history')
edited=a.call('/me/plans/'+generated['id'],{'name':'2026 QA edited','version':generated['version'],'items':[{'id':o['id'],'lockedContent':False,'lockedPosition':False} for o in reversed(generated['items'][:-1])]},'PUT')
snapshot=a.call('/me/plans/'+generated['id']+'/export')
assert len(edited['items'])==111 and len(snapshot['plan']['items'])==111
a.call('/me/plans/'+generated['id']+'?version='+str(edited['version']),method='DELETE')
ok('generated scheme supports reordering removal persistence export and deletion')
related=a.call('/me/plans/generate',{**prefs,'majors':'计算机','provinces':'北京'})
assert all(o['province'] in ['北京','天津','河北'] for o in related['generation']['items'])
assert related['generation']['vacancies']==112-len(related['items'])
assert any(o['majorMatch']=='相关专业' for o in related['generation']['items'])
a.call('/me/plans/'+related['id']+'?version='+str(related['version']),method='DELETE')
ok('related computing majors and nearby regions are included without filling vacancies with unrelated options')
b.call('/me/profile',{'year':2026,'version':0,'displayName':'历史类测试','score':586,'rank':None,'rankSource':'本人提供','first':'历史','seconds':['思想政治','地理'],'majors':'','budget':None},'PUT')
history_plan=b.call('/me/plans/generate',prefs)
assert len(history_plan['items'])==112 and history_plan['generation']['rankInterval']==[3213,3292]
b.call('/me/plans/'+history_plan['id']+'?version='+str(history_plan['version']),method='DELETE');ok('history-subject 112-option generation uses its own score table')
old_options=a.call('/catalog/schools/0140/options?year=2025&subject='+quote('物理类'))['items']
p=a.call('/me/plans',{'name':'2026 QA','year':2026,'subject':'物理类'});pid=p['id']
a.call('/me/plans/'+pid,{'name':'2026 QA','version':1,'items':[{'id':old_options[0]['id'],'lockedContent':False,'lockedPosition':False}]},'PUT',status=422);ok('historical options cannot enter current year plan')
b.call(f'/me/plans/{pid}?version=1',method='DELETE',status=404)
a.call(f'/me/plans/{pid}?version=0',method='DELETE',status=409)
a.call(f'/me/plans/{pid}?version=1',method='DELETE');a.call('/me/plans/'+pid,status=404);ok('ownership stale version and deletion remain protected')
import sys
if '--ai' in sys.argv:
 ai_plan=a.call('/me/plans/generate',{**prefs,'majors':'计算机','provinces':'北京','aiAssisted':True})
 assert ai_plan['generation']['ai']['status'] in ('APPLIED','RULE_ONLY')
 ai_result=ai_plan['generation']['ai'];print('AI_RESULT',json.dumps(ai_result,ensure_ascii=False),flush=True)
 Path('docs/desktop-ai-verification.json').write_text(json.dumps({'ai':ai_result,'generated':len(ai_plan['items']),'year':2026},ensure_ascii=False,indent=2),encoding='utf8')
 a.call('/me/plans/'+ai_plan['id']+'?version='+str(ai_plan['version']),method='DELETE')
 ok('live AI-assisted endpoint completes with valid candidates or explicit rule fallback')
Path('docs/current2026-results.json').write_text(json.dumps({'passed':len(checks),'checks':checks},ensure_ascii=False,indent=2),encoding='utf-8')

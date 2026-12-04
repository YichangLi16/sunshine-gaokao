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
assert a.call('/catalog/schools?year=2026')['total']==0
assert a.call('/catalog/schools?year=2025')['total']==951
assert a.call('/catalog/schools/0141/options?year=2026')['items']==[]
assert a.call('/scores/distribution?year=2026')['items']==[]
assert not a.call('/planning/availability?year=2026')['canGenerate'];ok('missing target year never falls back to 2025')
profile={'year':2026,'version':0,'displayName':'年度测试','score':586,'rank':None,'rankSource':'本人提供','first':'物理','seconds':['化学','生物'],'majors':'计算机','budget':None}
a.call('/me/profile',profile,'PUT');assert a.call('/me/profile?year=2025') is None
prefs={'year':2026,'count':12,'strategy':'BALANCED','majors':'计算机','provinces':'北京','budget':None,'relatedMajors':True,'nearbyRegions':True}
a.call('/me/plans/generate',prefs,status=422);assert a.call('/me/plans')==[];ok('2026 profile saves independently and missing data cannot produce an old-year plan')
profile['year']=2025;a.call('/me/profile',profile,'PUT');prefs['year']=2025
expanded=a.call('/me/plans/generate',prefs)
assert expanded['year']==2025 and expanded['items']
assert all(h['year']<2025 for i in expanded['generation']['items'] for h in i['history'])
assert any(i['majorMatch']=='相关专业' or i['regionMatch']=='周边地区' for i in expanded['generation']['items']);ok('related majors and neighboring regions are used with specific reasons')
assert all(i['province'] in ['北京','天津','河北'] for i in expanded['generation']['items']);ok('Beijing expansion stays within configured neighboring regions')
strict=a.call('/me/plans/generate',{**prefs,'provinces':'','relatedMajors':False,'nearbyRegions':False})
assert all('计算机' in i['major'] for i in strict['items']);ok('turning expansion off preserves the exact requested major')
strictRegion=a.call('/me/plans/generate',{**prefs,'majors':'','provinces':'北京','nearbyRegions':False})
assert all(i['province']=='北京' for i in strictRegion['generation']['items']);ok('turning nearby off preserves the exact region')
options=a.call('/catalog/schools/0140/options?year=2025')['items'];assert all(h['year']<2025 for o in options for h in o['history'])
assert any(len(o['history'])>=3 for o in options);ok('major histories include three prior years and exclude target-year outcomes')
pid=expanded['id'];version=expanded['version'];snapshot=a.call('/me/plans/'+pid+'/export')
b.call(f'/me/plans/{pid}?version={version}',method='DELETE',status=404);assert a.call('/me/plans/'+pid)['id']==pid;ok('another user cannot delete a plan')
a.call(f'/me/plans/{pid}?version={version-1}',method='DELETE',status=409);assert a.call('/me/plans/'+pid)['version']==version;ok('stale deletion is rejected without changing the plan')
a.call(f'/me/plans/{pid}?version={version}',method='DELETE');assert pid not in [p['id'] for p in a.call('/me/plans')]
a.call('/me/plans/'+pid,status=404);a.call('/me/plans/'+pid+'/export',status=404)
a.call('/me/plans/'+pid,{'name':'deleted','version':version,'items':[]},'PUT',status=404);ok('deleted plan disappears and cannot be read, exported or overwritten')
new=a.call('/me/plans',{'name':'2026 QA','year':2026,'subject':'物理类'})
a.call('/me/plans/'+new['id'],{'name':new['name'],'version':1,'items':[{'id':strict['items'][0]['id'],'lockedContent':False,'lockedPosition':False}]},'PUT',status=422);ok('2025 enrollment option cannot be inserted into a 2026 plan')
for p in a.call('/me/plans'):a.call(f"/me/plans/{p['id']}?version={p['version']}",method='DELETE')
Path('docs/year-preferences-test-results.json').write_text(json.dumps({'checks':checks,'passed':len(checks)},ensure_ascii=False,indent=2),encoding='utf-8')


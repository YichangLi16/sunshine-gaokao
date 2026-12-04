import urllib.request,urllib.error,http.cookiejar,json,uuid,sys
config=json.load(sys.stdin);base='http://127.0.0.1:8081/api';checks=[]
class Client:
 def __init__(self):
  self.cookies=http.cookiejar.CookieJar();self.opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cookies));self.csrf='';self.call('/auth/session')
 def call(self,path,body=None,method=None,expected=200,token=True):
  method=method or ('GET' if body is None else 'POST');headers={'Content-Type':'application/json'}
  if token:headers['X-CSRF-Token']=self.csrf
  req=urllib.request.Request(base+path,data=None if body is None else json.dumps(body).encode('utf-8'),method=method,headers=headers)
  try:
   with self.opener.open(req,timeout=20) as response:status=response.status;data=json.load(response)
  except urllib.error.HTTPError as error:status=error.code;data=json.load(error)
  assert status==expected,(path,status,expected,data)
  result=data.get('data',data)
  if isinstance(result,dict) and result.get('csrfToken'):self.csrf=result['csrfToken']
  return result
def check(name,fn):fn();checks.append(name);print('PASS '+name,flush=True)
a=Client();b=Client();password='Qa-'+uuid.uuid4().hex;prefix='qa_'+uuid.uuid4().hex[:12]
check('SSM and MySQL health',lambda: a.call('/health'))
check('private endpoint requires login',lambda:a.call('/me/profile',expected=401))
check('write requires CSRF',lambda:a.call('/auth/register',{'username':prefix,'password':password},expected=403,token=False))
check('short password rejected',lambda:a.call('/auth/register',{'username':prefix,'password':'short'},expected=422))
check('student registration',lambda:a.call('/auth/register',{'username':prefix,'password':password}))
check('duplicate username rejected',lambda:b.call('/auth/register',{'username':prefix,'password':password},expected=409))
check('second user registration',lambda:b.call('/auth/register',{'username':prefix+'_b','password':password}))
p={'year':2025,'version':0,'displayName':'测试考生','score':800,'rank':18300,'rankSource':'本人提供','first':'物理','seconds':['化学','生物'],'majors':'计算机','budget':10000}
check('server rejects invalid score',lambda:a.call('/me/profile',p,'PUT',422));p['score']=586
saved=a.call('/me/profile',p,'PUT');assert saved['version']==1 and saved['score']==586;checks.append('profile version saved')
check('stale profile rejected',lambda:a.call('/me/profile',p,'PUT',409))
assert b.call('/me/profile') is None;checks.append('profile isolated by account')
plan=a.call('/me/plans',{'name':'持久化验收草案','year':2025,'subject':'物理类'});pid=plan['id'];assert plan['version']==1;checks.append('plan and first snapshot created')
check('another account cannot read plan',lambda:b.call('/me/plans/'+pid,expected=404))
check('another account cannot export plan',lambda:b.call('/me/plans/'+pid+'/export',expected=404))
check('another account cannot overwrite plan',lambda:b.call('/me/plans/'+pid,{'name':'invalid','version':1,'items':[]},'PUT',404))
check('unpublished option cannot enter plan',lambda:a.call('/me/plans/'+pid,{'name':plan['name'],'version':1,'items':[{'id':9999999,'lockedContent':False,'lockedPosition':False}]},'PUT',422))
saved_plan=a.call('/me/plans/'+pid,{'name':'已保存的验收草案','version':1,'items':[]},'PUT');assert saved_plan['version']==2;checks.append('plan optimistic version increments')
check('stale plan write rejected',lambda:a.call('/me/plans/'+pid,{'name':'old','version':1,'items':[]},'PUT',409))
p['version']=1;p['score']=600;a.call('/me/profile',p,'PUT');snapshot=a.call('/me/plans/'+pid+'/export');assert snapshot['profile']['score']==586;checks.append('snapshot retains original profile')
check('student cannot access admin data',lambda:a.call('/admin/overview',expected=403))
admin=Client();admin.call('/auth/login',{'username':config['username'],'password':config['password']});overview=admin.call('/admin/overview');assert overview['uniqueFiles']==84 and overview['fileLocations']==106 and overview['stagedRows']==777911 and overview['parsedBatches']==49;checks.append('real source inventory and row counts')
assert overview['publishedOptions']==0 and overview['referenceOptions']==14464;checks.append('reference catalog remains separate from official publication')
imports=admin.call('/admin/imports');batch=next(x for x in imports if x['kind']=='ENROLLMENT_PLAN');assert batch['report']['years']['2025']==21731 and len(batch['report']['years'])==4;checks.append('actual years override misleading filename')
rows=admin.call('/admin/imports/'+batch['id']+'/rows');assert rows['items'][0]['schoolCode']=='0161';checks.append('leading zero school code retained')
composite=next(x for x in imports if x['kind']=='COMPOSITE_PLAN_HISTORY');composite_rows=admin.call('/admin/imports/'+composite['id']+'/rows');assert composite_rows['items'][0]['sourceRow']==3 and '2024最低分' in composite_rows['items'][0]['raw'];checks.append('two-row composite header retained with historical fields')
assert len(admin.call('/admin/audit'))>0;checks.append('writes are audited')
catalog=a.call('/catalog/options');assert catalog['total']==14464 and len(catalog['items'])==12;checks.append('reference catalog is populated and paginated')
from urllib.parse import quote
phy=a.call('/catalog/options?subject='+quote('物理类'));hist=a.call('/catalog/options?subject='+quote('历史类'))
assert phy['total']==10964 and hist['total']==3500 and all(x['subject']=='物理类' for x in phy['items']);checks.append('catalog subject filter agrees with source counts')
option=phy['items'][0];second=phy['items'][1]
assert option['verificationStatus']=='OWNER_CONFIRMED' and option['editionStatus']=='REFERENCE' and option['stagingRecordId'] and option['dataVersionId'];checks.append('reference options retain verification and version provenance')
found=a.call('/catalog/options?q='+quote('大连医科大学'));assert found['total']>=33 and all('大连医科大学' in x['school'] for x in found['items']);checks.append('school keyword search returns real records')
assert a.call('/catalog/options?q=0161')['total']==33;checks.append('leading-zero school code is searchable')
assert a.call('/catalog/options?q='+quote('不存在的院校XYZ'))['total']==0;checks.append('unmatched search returns empty results')
assert a.call('/catalog/options/9999999',expected=404);checks.append('unknown option detail rejected')
item=lambda x:{'id':x['id'],'lockedContent':False,'lockedPosition':False}
saved_plan=a.call('/me/plans/'+pid,{'name':'院校专业闭环验收','version':2,'items':[item(option),item(second)]},'PUT')
assert saved_plan['version']==3 and len(saved_plan['items'])==2;checks.append('real reference options can be added to a personal draft')
check('duplicate option cannot be added twice',lambda:a.call('/me/plans/'+pid,{'name':saved_plan['name'],'version':3,'items':[item(option),item(option)]},'PUT',422))
check('opposite subject cannot enter plan',lambda:a.call('/me/plans/'+pid,{'name':saved_plan['name'],'version':3,'items':[item(hist['items'][0])]},'PUT',422))
check('stale option-filled draft cannot overwrite current version',lambda:a.call('/me/plans/'+pid,{'name':'old','version':2,'items':[]},'PUT',409))
saved_plan=a.call('/me/plans/'+pid,{'name':saved_plan['name'],'version':3,'items':[item(second),item(option)]},'PUT')
assert [x['id'] for x in saved_plan['items']]==[second['id'],option['id']];checks.append('reordered options persist with positions')
snapshot=a.call('/me/plans/'+pid+'/export');assert len(snapshot['plan']['items'])==2 and snapshot['plan']['items'][0]['stagingRecordId'] and snapshot['plan']['items'][0]['editionStatus']=='REFERENCE';checks.append('export freezes option content and reference edition')
saved_plan=a.call('/me/plans/'+pid,{'name':saved_plan['name'],'version':4,'items':[item(option)]},'PUT');assert len(saved_plan['items'])==1;checks.append('option removal persists in a new plan version')
check('negative pagination rejected',lambda:a.call('/catalog/options?page=-1',expected=422))
check('logout invalidates session',lambda:a.call('/auth/logout',{}));check('logged out private data refused',lambda:a.call('/me/plans',expected=401))
report={'passed':len(checks),'checks':checks,'testUsers':[prefix,prefix+'_b'],'planId':pid,'note':'QA-only accounts and drafts; original source files were not modified'}
from pathlib import Path
dest=Path(__file__).resolve().parents[1]/'docs';dest.mkdir(exist_ok=True);(dest/'integration-results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print('Integration checks passed:',len(checks))


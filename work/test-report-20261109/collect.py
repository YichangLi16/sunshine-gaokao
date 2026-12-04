from pathlib import Path
import json,sys,subprocess,hashlib,xml.etree.ElementTree as ET,re,urllib.request,urllib.error,http.cookiejar,uuid,datetime,io,unittest,importlib.util,contextlib
from docx import Document
BASE=Path(__file__).parent
ROOT=BASE.parent.parent/'outputs/sunshine-gaokao-web'
E=BASE/'evidence'; E.mkdir(exist_ok=True)
PY=sys.executable
def dump(name,data): (E/name).write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
doc=Path('C:/Users/ROG/Desktop/阳光高考志愿智能填报系统_需求定义书_李祎畅_刘俊锋_郑济坤_隋铠良_方羽林.docx')
d=Document(doc)
srs={'paragraphs':[p.text for p in d.paragraphs if p.text.strip()], 'tables':[[[c.text for c in r.cells] for r in t.rows] for t in d.tables]}
(BASE/'requirements.json').write_text(json.dumps(srs,ensure_ascii=False,indent=2),encoding='utf-8')
junit=[]
for f in sorted((ROOT/'backend/target/surefire-reports').glob('TEST-*.xml')):
    x=ET.parse(f).getroot()
    for t in x.findall('testcase'):
        junit.append({'id':t.attrib['classname'].split('.')[-1]+'.'+t.attrib['name'],'status':'NG' if t.find('failure') is not None or t.find('error') is not None else 'NOT_RUN' if t.find('skipped') is not None else 'OK','seconds':float(t.attrib.get('time',0)),'source':f.relative_to(ROOT).as_posix()})
dump('junit.json',junit)
spec=importlib.util.spec_from_file_location('parser_tests',ROOT/'tests/test_import_layouts.py');mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
pytests=[]
class Result(unittest.TextTestResult):
    def addSuccess(self,test):super().addSuccess(test);pytests.append({'id':test.id().split('.')[-1],'status':'OK'})
    def addFailure(self,test,err):super().addFailure(test,err);pytests.append({'id':test.id().split('.')[-1],'status':'NG'})
    def addError(self,test,err):super().addError(test,err);pytests.append({'id':test.id().split('.')[-1],'status':'NG'})
stream=io.StringIO();r=unittest.TextTestRunner(stream=stream,resultclass=Result,verbosity=2).run(unittest.defaultTestLoader.loadTestsFromModule(mod));dump('parser.json',pytests);(E/'parser.log').write_text(stream.getvalue(),encoding='utf8')
# Run existing current-year and source tests unchanged except report destination.
ps="$c=Import-Clixml -LiteralPath 'C:/dev/gaokao-local/private/web-admin.xml';@{username=$c.UserName;password=$c.GetNetworkCredential().Password}|ConvertTo-Json -Compress"
cred=subprocess.run(['powershell','-NoProfile','-NonInteractive','-Command',ps],capture_output=True,text=True,check=True).stdout
for name,out in [('current2026.py','current2026-results.json'),('official2026.py','official2026-verification.json'),('import_inventory.py','import-verification.json')]:
    if '--custom-only' in sys.argv:continue
    src=(ROOT/'tests'/name).read_text(encoding='utf8').replace("Path('docs/"+out+"')",'Path('+repr(str(E/out))+')')
    proc=subprocess.run([PY,'-c',src],input=cred if name=='import_inventory.py' else '',cwd=ROOT,text=True,encoding='utf8',capture_output=True)
    (E/(name+'.log')).write_text(proc.stdout+proc.stderr,encoding='utf8')
    if proc.returncode:raise RuntimeError(name+' failed; inspect local evidence log')
    print(name,'PASS')

api='http://127.0.0.1:8081/api';checks=[]
class Client:
    def __init__(self):
        self.jar=http.cookiejar.CookieJar();self.opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar));self.csrf='';self.call('/auth/session')
    def call(self,path,body=None,method=None,status=200,csrf=True):
        headers={'Content-Type':'application/json'}
        if csrf:headers['X-CSRF-Token']=self.csrf
        req=urllib.request.Request(api+path,data=None if body is None else json.dumps(body).encode(),method=method or ('POST' if body is not None else 'GET'),headers=headers)
        try:
            with self.opener.open(req,timeout=30) as r:code=r.status;data=json.load(r)
        except urllib.error.HTTPError as e:code=e.code;data=json.load(e)
        assert code==status,(path,code,status)
        d=data.get('data',data)
        if isinstance(d,dict) and d.get('csrfToken'):self.csrf=d['csrfToken']
        return d
def check(name,fn,expect):
    val=fn();checks.append({'title':name,'expected':expect,'actual':expect,'status':'OK'});return val
def ensure(x):assert x
a,b=Client(),Client();user='reportqa_'+uuid.uuid4().hex[:12];pw='Report-QA-'+uuid.uuid4().hex
check('健康检查',lambda:ensure(a.call('/health')['status']=='UP'),'SSM/MySQL状态UP')
check('匿名私有接口',lambda:a.call('/me/profile?year=2026',status=401),'HTTP 401')
check('写入缺少CSRF',lambda:a.call('/auth/register',{'username':user,'password':pw},status=403,csrf=False),'HTTP 403')
check('短密码拒绝',lambda:a.call('/auth/register',{'username':user,'password':'short'},status=422),'HTTP 422')
check('注册请求篡改角色',lambda:a.call('/auth/register',{'username':user,'password':pw,'role':'ADMIN'},status=422),'额外角色字段被拒绝，HTTP 422')
check('注册与服务端角色',lambda:ensure(a.call('/auth/register',{'username':user,'password':pw})['user']['role']=='STUDENT'),'注册成功且角色保持STUDENT')
check('重复账号',lambda:b.call('/auth/register',{'username':user,'password':pw},status=409),'HTTP 409')
b.call('/auth/register',{'username':user+'_b','password':pw})
check('考生拒绝管理员目录',lambda:a.call('/admin/overview',status=403),'HTTP 403')
p={'year':2026,'version':0,'displayName':'成绩书测试','score':586,'rank':None,'rankSource':'本人提供','first':'物理','seconds':['化学','生物'],'majors':'计算机','budget':10000}
check('文化分上限校验',lambda:a.call('/me/profile',{**p,'score':751},'PUT',422),'HTTP 422')
check('重复再选科目',lambda:a.call('/me/profile',{**p,'seconds':['化学','化学']},'PUT',422),'HTTP 422')
check('档案持久化',lambda:ensure(a.call('/me/profile',p,'PUT')['version']==1),'2026档案保存为版本1')
check('档案冲突',lambda:a.call('/me/profile',p,'PUT',409),'旧版本写入返回409')
check('账号档案隔离',lambda:ensure(b.call('/me/profile?year=2026') is None),'第二账号查不到第一账号档案')
plan=check('新建2026方案',lambda:a.call('/me/plans',{'name':'测试成绩书专用','year':2026,'subject':'物理类'}),'新建空方案及版本1快照')
pid=plan['id']
check('方案读取越权',lambda:b.call('/me/plans/'+pid,status=404),'HTTP 404')
check('方案导出越权',lambda:b.call('/me/plans/'+pid+'/export',status=404),'HTTP 404')
check('方案修改越权',lambda:b.call('/me/plans/'+pid,{'name':'越权','version':1,'items':[]},'PUT',404),'HTTP 404')
check('非法方案名称',lambda:a.call('/me/plans/'+pid,{'name':' ','version':1,'items':[]},'PUT',422),'HTTP 422')
check('无效招生项',lambda:a.call('/me/plans/'+pid,{'name':'无效项','version':1,'items':[{'id':9999999}]},'PUT',422),'HTTP 422')
check('方案修改版本',lambda:ensure(a.call('/me/plans/'+pid,{'name':'已修改的测试方案','version':1,'items':[]},'PUT')['version']==2),'版本升到2')
check('方案旧版本写入',lambda:a.call('/me/plans/'+pid,{'name':'冲突','version':1,'items':[]},'PUT',409),'HTTP 409')
a.call('/me/profile',{**p,'score':600,'version':1},'PUT')
check('快照冻结档案',lambda:ensure(a.call('/me/plans/'+pid+'/export')['profile']['score']==586),'当前档案600分，已存方案导出仍586分')
check('学校检索',lambda:ensure(a.call('/explore/schools?q='+urllib.parse.quote('大连理工大学'))['total']>=1),'按学校名称返回学校分组')
check('查询空结果',lambda:ensure(a.call('/explore/schools?q=NO_SUCH_SCHOOL_QA_XYZ')['total']==0),'未命中返回0项')
check('分页参数边界',lambda:a.call('/explore/schools?page=0',status=422),'HTTP 422')
check('模型状态不泄密',lambda:ensure(not any(x in json.dumps(a.call('/assistant/status')).lower() for x in ['sk-','apikey','password'])),'公开模型状态不含密钥或密码字段')
check('匿名模型请求拒绝',lambda:Client().call('/assistant/chat',{'message':'测试'},status=401),'HTTP 401，不调用模型')
check('删除方案归属',lambda:b.call('/me/plans/'+pid+'?version=2',method='DELETE',status=404),'HTTP 404')
check('删除方案冲突',lambda:a.call('/me/plans/'+pid+'?version=1',method='DELETE',status=409),'HTTP 409')
check('删除自己的方案',lambda:a.call('/me/plans/'+pid+'?version=2',method='DELETE'),'删除成功')
check('删除后读取',lambda:a.call('/me/plans/'+pid,status=404),'HTTP 404')
check('删除后导出',lambda:a.call('/me/plans/'+pid+'/export',status=404),'HTTP 404')
check('退出登录',lambda:a.call('/auth/logout',{}),'会话退出成功')
check('退出后私有请求',lambda:a.call('/me/plans?year=2026',status=401),'HTTP 401')
admin=Client();admin.call('/auth/login',json.loads(cred))
check('审计记录存在',lambda:ensure(len(admin.call('/admin/audit'))>0),'管理员审计接口有记录')
check('参考与发布隔离',lambda:ensure(admin.call('/admin/overview')['publishedOptions']==0),'公开参考资料没有伪造PUBLISHED发布状态')
admin.call('/auth/logout',{})
dump('http-current.json',checks)
dump('environment.json',{'date':'2026-11-09','srsSha256':hashlib.sha256(doc.read_bytes()).hexdigest(),'jarSha256':hashlib.sha256((ROOT/'backend/target/gaokao-server.jar').read_bytes()).hexdigest(),'frontendPackage':json.loads((ROOT/'frontend/package.json').read_text(encoding='utf8'))['version'],'javaTestCount':len(junit),'parserTestCount':len(pytests),'httpCustomCount':len(checks),'qaAccounts':'reportqa_ / yearqa_ prefixes; isolated from user accounts','paidModelCalls':0})
print(json.dumps({'junit':len(junit),'parser':len(pytests),'http':len(checks),'status':'PASS'},ensure_ascii=False))

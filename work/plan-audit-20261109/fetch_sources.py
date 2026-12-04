from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import urllib.request, hashlib, json
from datetime import datetime
from lxml import html

ROOT=Path(__file__).resolve().parent
SOURCES={
 '省招生考试计划栏目':'https://www.lnzsks.com/listinfo/NewsList_1104_1.html',
 '省普通高考栏目':'https://www.lnzsks.com/ptgk.html',
 '省志愿填报入口':'https://gkzy.lnzsks.com/',
 '2026志愿填报须知':'https://gaokao.chsi.com.cn/gkxx/zc/ss/202606/20260622/2293833143.html',
 '陕西国际商贸学院2026在辽宁招生计划':'https://zs.csiic.com/2026/0617/c3253a135354/page.htm',
 '辽宁传媒学院2026报考指南':'https://www.lncu.edu.cn/zhaosheng/24222.html',
 '东南大学辽宁招生计划栏目':'https://zsb.seu.edu.cn/_s85/lns/list.psp',
 '辽宁师范大学招生计划栏目':'https://zsb.lnnu.edu.cn/bkzn/zsjh.htm',
 '辽宁师范大学辽宁计划':'https://zsb.lnnu.edu.cn/zsdt/ln.htm',
 '辽宁科技大学招生网':'https://zsjy.ustl.edu.cn/zsw/index.htm',
 '云南工商学院辽宁招生计划':'https://zsw.gsxy.cn/zsjh/ln/B000203index_1.htm',
}
def fetch(item):
 name,url=item
 try:
  request=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'})
  with urllib.request.urlopen(request,timeout=18) as response: data=response.read(); final=response.url
  (ROOT/(name+'.html')).write_bytes(data)
  soup=html.fromstring(data.decode('utf8',errors='replace')); text=' '.join(t.strip() for t in soup.itertext() if t.strip())
  (ROOT/(name+'.txt')).write_text(text,encoding='utf8')
  links=[{'text':a.text_content().strip(),'href':a.get('href')} for a in soup.xpath('//a[@href]') if any(t in a.text_content() for t in ['2026','计划','下载'])]
  result={'title':name,'url':url,'finalUrl':final,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest(),'tables':len(soup.xpath('//table')),'links':links,'preview':text[:500]}
 except Exception as e: result={'title':name,'url':url,'error':str(e)}
 print(json.dumps(result,ensure_ascii=False),flush=True)
 return result
if __name__=='__main__':
 with ThreadPoolExecutor(max_workers=4) as pool: results=list(pool.map(fetch,SOURCES.items()))
 (ROOT/'sources.json').write_text(json.dumps({'checkedAt':datetime.now().astimezone().isoformat(),'sources':results},ensure_ascii=False,indent=2),encoding='utf8')

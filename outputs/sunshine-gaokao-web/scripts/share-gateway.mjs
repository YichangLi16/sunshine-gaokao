import http from 'node:http';
import {createHash,timingSafeEqual} from 'node:crypto';

const SAFE=new Set(['GET','HEAD','OPTIONS']);
const HOP=new Set(['connection','keep-alive','proxy-authenticate','proxy-authorization','te','trailer','transfer-encoding','upgrade','authorization','forwarded','x-forwarded-for','x-forwarded-host','x-forwarded-proto','cf-connecting-ip']);
const hash=s=>createHash('sha256').update(s).digest();
export function createShareGateway({username,password,getOrigin,upstreamPort=8081}){
 const expected=hash('Basic '+Buffer.from(username+':'+password).toString('base64'));
 const attempts=new Map();let activeExpensive=0;
 function limited(key,max){const now=Date.now(),old=attempts.get(key),entry=!old||now-old.start>60000?{start:now,n:0}:old;entry.n++;attempts.set(key,entry);if(attempts.size>2000)for(const [k,v]of attempts)if(now-v.start>60000)attempts.delete(k);return entry.n>max;}
 return http.createServer({maxHeaderSize:16384,requestTimeout:30000},async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');res.setHeader('X-Frame-Options','DENY');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  const fail=(status,code,message)=>{if(res.headersSent)return res.destroy();res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:{code,message}}));};
  const origin=getOrigin();if(!origin)return fail(503,'SHARE_STARTING','共享入口正在启动，请稍后刷新。');
  if(req.headers.host!==new URL(origin).host)return fail(421,'SHARE_HOST','访问地址不匹配。');
  const ip=String(req.headers['cf-connecting-ip']||req.socket.remoteAddress).slice(0,80);
  if(!timingSafeEqual(hash(String(req.headers.authorization||'')),expected)){
   if(limited('auth:'+ip,20))return fail(429,'SHARE_LIMIT','访问口令尝试过多，请一分钟后重试。');
   res.setHeader('WWW-Authenticate','Basic realm="Sunshine Gaokao Team Demo", charset="UTF-8"');return fail(401,'SHARE_ACCESS','请输入组员共享用户名与口令。');
  }
  let pathname;
  try{if(!req.url.startsWith('/')||req.url.startsWith('//'))throw Error();pathname=decodeURIComponent(new URL(req.url,origin).pathname);if(/[\\\x00-\x1f;]/.test(pathname)||pathname.includes('%'))throw Error();}catch{return fail(400,'SHARE_PATH','请求路径不正确。');}
  if(/^\/api\/admin(?:\/|$)/i.test(pathname)||/(^|\/)\./.test(pathname))return fail(403,'SHARE_SCOPE','此共享入口仅开放考生端。');
  if(req.headers.origin&&req.headers.origin!==origin)return fail(403,'SHARE_ORIGIN','请求来源不匹配，请从共享链接进入。');
  if(!SAFE.has(req.method)&&req.headers.origin!==origin)return fail(403,'SHARE_ORIGIN','写入请求需要同源校验。');
  if(!SAFE.has(req.method)&&limited('write:'+ip,60))return fail(429,'SHARE_LIMIT','操作较频繁，请稍后重试。');
  if(pathname==='/api/auth/register'&&req.method==='POST'&&limited('register:'+ip,6))return fail(429,'SHARE_LIMIT','注册较频繁，请一分钟后重试。');
  const expensive=req.method==='POST'&&(['/api/me/plans/generate','/api/assistant/chat'].includes(pathname)||/^\/api\/me\/plans\/[^/]+\/sandbox\/preview\/?$/.test(pathname));
  if(expensive&&(activeExpensive>=4||limited('ai:'+ip,10)))return fail(429,'SHARE_LIMIT','当前生成或问答较多，请稍后再试。');
  const parts=[];let size=0;
  try{for await(const p of req){size+=p.length;if(size>1048576)return fail(413,'SHARE_BODY','请求内容过大。');parts.push(p);}}catch{return;}
  const body=Buffer.concat(parts),headers={};
  for(const [key,value]of Object.entries(req.headers))if(!HOP.has(key)&&!key.startsWith('cf-')&&key!=='host'&&key!=='origin')headers[key]=value;
  headers.host='127.0.0.1:'+upstreamPort;
  // Only an explicitly validated external origin is rewritten for the loopback-only Java service.
  if(req.headers.origin)headers.origin='http://127.0.0.1:'+upstreamPort;
  if(body.length||!SAFE.has(req.method))headers['content-length']=String(body.length);
  let released=false;const release=()=>{if(!released){released=true;if(expensive)activeExpensive--;}};
  if(expensive)activeExpensive++;
  const up=http.request({host:'127.0.0.1',port:upstreamPort,path:req.url,method:req.method,headers,timeout:180000},response=>{
   for(const [key,value]of Object.entries(response.headers)){
    if(HOP.has(key)||['cache-control','x-frame-options'].includes(key))continue;
    if(key==='set-cookie')res.setHeader(key,value.map(v=>/;\s*Secure(?:;|$)/i.test(v)?v:v+'; Secure'));
    else if(key==='location'&&String(value).startsWith('http://127.0.0.1:'+upstreamPort))res.setHeader(key,String(value).replace('http://127.0.0.1:'+upstreamPort,origin));
    else res.setHeader(key,value);
   }
   res.writeHead(response.statusCode);response.pipe(res);response.on('error',()=>res.destroy());response.on('end',release);
  });
  up.on('timeout',()=>up.destroy(Error('Upstream timeout')));
  up.on('error',()=>{release();fail(502,'SHARE_BACKEND','本机 Web 服务暂不可用，请联系项目组。');});
  res.on('close',()=>{release();up.destroy();});up.end(body);
 });
}

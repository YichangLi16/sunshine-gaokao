import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const portIndex=process.argv.indexOf('--port');
const port=portIndex<0?5174:Number(process.argv[portIndex+1]);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid preview port');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
const server=createServer(async(req,res)=>{
 try{
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405);res.end();return;}
  const requestPath=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=path.resolve(root,'.'+requestPath);
  if(file!==root.slice(0,-1)&&!file.startsWith(root)){res.writeHead(403);res.end();return;}
  let target=file;
  try{if((await stat(target)).isDirectory())target=path.join(target,'index.html');}
  catch{if(path.extname(requestPath)){res.writeHead(404);res.end('Not found');return;}target=path.join(root,'index.html');}
  const bytes=await readFile(target);
  res.writeHead(200,{'Content-Type':types[path.extname(target).toLowerCase()]||'application/octet-stream','Content-Length':bytes.length,'Cache-Control':'no-cache'});
  res.end(req.method==='HEAD'?undefined:bytes);
 }catch{res.writeHead(404);res.end('Not found');}
});
server.on('error',error=>{console.error(`Preview unavailable: ${error.message}. Close the other preview using this port, then retry.`);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>console.log(`Liquid Glass preview: http://127.0.0.1:${port}/`));

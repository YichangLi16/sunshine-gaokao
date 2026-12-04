import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath}from'node:url';
import {FileBlob,SpreadsheetFile}from'@oai/artifact-tool';
const here=path.dirname(fileURLToPath(import.meta.url)),out=path.resolve(here,'../../outputs/gaokao-template-corrected-20261111');
for(const [kind,name,sheet,range]of[
 ['test','测试成绩书','测试项目','B1:BF8'],['rtm','需求跟踪矩阵','设计用RTM','B1:K10']
]){
 const w=await SpreadsheetFile.importXlsx(await FileBlob.load(path.join(out,'阳光高考志愿智能填报系统_'+name+'.xlsx')));
 const b=await w.render({sheetName:sheet,range,scale:1.2,format:'png'});
 await fs.writeFile(path.join(here,kind+'-final.png'),new Uint8Array(await b.arrayBuffer()));
 console.log(kind,(await w.inspect({kind:'match',searchTerm:'待复核|Codex|#REF!|#VALUE!|#DIV/0!',options:{useRegex:true,maxResults:10},maxChars:1000})).ndjson);
}

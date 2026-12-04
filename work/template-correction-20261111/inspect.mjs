import fs from 'node:fs/promises';
import {FileBlob,SpreadsheetFile} from '@oai/artifact-tool';
const dir=new URL('.',import.meta.url);
for(const [key,file,sheet,range] of [
 ['test','第xx小组_xxx项目_测试成绩书.xlsx','测试项目','B1:BG7'],
 ['rtm','第xx小组_旧衣回收碳减排追踪与积分商城系统_需求跟踪矩阵.xlsx','设计用RTM','B1:K10']
]){
 const w=await SpreadsheetFile.importXlsx(await FileBlob.load('C:/Users/ROG/Desktop/'+file));
 const b=await w.render({sheetName:sheet,range,scale:1.25,format:'png'});
 await fs.writeFile(new URL(key+'-template.png',dir),new Uint8Array(await b.arrayBuffer()));
 console.log(key,(await w.inspect({kind:'sheet',include:'id,name',maxChars:1300})).ndjson);
}

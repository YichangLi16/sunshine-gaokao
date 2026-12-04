import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const work=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(work,'../outputs/sunshine-liquid-glass-preview');
const html=async id=>fs.readFile(path.join(work,`campus-${id}.html`),'utf8');
const imgTags=s=>[...s.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)/gi)].map(x=>x[1]);
const dlut=imgTags(await html('dlut'));
const neu=imgTags(await html('neu')).find(x=>x.includes('/__local/'));
const spec=[
 ['大连交通大学','djtu','https://recruit.djtu.edu.cn/','https://recruit.djtu.edu.cn/_uploadimg/140526200944.jpg'],
 ['东北大学','neu','https://www.neu.edu.cn/zjdd/xyfj.htm',neu],
 ['大连理工大学','dlut','https://news.dlut.edu.cn/ntsxq.jsp?urltype=news.NewsContentUrl&wbtreeid=1020&wbnewsid=16478',imgTags(await html('dlut-detail')).find(x=>x.includes('virtual_resource'))],
 ['大连海事大学','dlmu','https://bkzs.dlmu.edu.cn/info/1027/1098.htm',imgTags(await html('dlmu-detail')).find(x=>x.includes('/__local/')||x.includes('images/18/'))],
 ['辽宁大学','lnu','https://www.lnu.edu.cn/info/12822/40979.htm','../../images/12/07/05/ieffkl2x41/13b1cb9c161.jpg'],
 ['沈阳航空航天大学','sau','https://www.sau.edu.cn/zjsh/xyfg.htm','/__local/7/AE/D6/8585E30E2CC0740FEA907DF3FC0_AFE4D3C5_2A087.jpg'],
 ['沈阳工业大学','sut','https://www.sut.edu.cn/gdgk.htm','images/xuexiaodamenjingxiutu_fuben.jpg'],
 ['辽宁科技大学','ustl','https://www.ustl.edu.cn/xxgl/xyyx.htm','../images/1JHG_4848.JPG'],
 ['沈阳理工大学','sylu','https://www.sylu.edu.cn/','/__local/D/E1/22/850B006741E2CEADFA32041AB76_253E6B11_AEC1C.jpg'],
 ['辽宁工程技术大学','lntu','https://pic.lntu.edu.cn/tp/xyfj/gdyx/fxxqzhlxy.htm','/__local/8/6F/1C/E121C5D5F9E9E822DADE1FC1653_E533800F_443F6.jpg'],
 ['沈阳建筑大学','sjzu','https://www.sjzu.edu.cn/','/__local/7/7F/A2/9F5F9488C323C3A75037AD94749_2BA38A48_54E41.jpg'],
 ['沈阳师范大学','synu','https://www.synu.edu.cn/807/listm.htm',imgTags(await html('synu')).find(x=>x.includes('/article/'))],
];
await fs.mkdir(path.join(root,'public/campus'),{recursive:true});
const entries=await Promise.all(spec.filter(([,id])=>!process.argv[2]||process.argv[2]===id).map(async([school,id,page,source])=>{try{const original=new URL(source,page).href;const r=await fetch(original,{signal:AbortSignal.timeout(18000)});if(!r.ok||!r.headers.get('content-type')?.startsWith('image/'))throw Error(`Invalid image: ${r.status}`);const b=Buffer.from(await r.arrayBuffer());await fs.writeFile(path.join(root,`public/campus/${id}.jpg`),b);console.log(`${id}: ${b.length} bytes`);return [school,{id,src:`/campus/${id}.jpg`,page,original,credit:`${school}官网`,alt:`${school}官网校园照片`,retrieved:'2026-11-04',sha256:createHash('sha256').update(b).digest('hex')}];}catch(e){console.log(`${id}: ${e.message}`);return null;}}));
const previous=JSON.parse(await fs.readFile(path.join(root,'src/campus-images.json'),'utf8'));
const map={...previous,...Object.fromEntries(entries.filter(Boolean))};
await fs.writeFile(path.join(root,'src/campus-images.json'),JSON.stringify(map,null,2));
await fs.writeFile(path.join(root,'docs/image-audit.html'),`<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>官网校园照片核对</title><style>body{font:16px 'Microsoft YaHei';margin:24px;background:#eee}main{display:grid;grid-template-columns:repeat(3,1fr);gap:24px}figure{margin:0;background:white;padding:12px}img{width:100%;height:155px;object-fit:cover}a{font-size:12px}h2{font-size:16px}</style></head><body><main>${Object.entries(map).map(([school,m])=>`<figure><img src="${m.src}" alt="${m.alt}"><h2>${school}</h2><a href="${m.page}">官网来源</a></figure>`).join('')}</main></body></html>`);

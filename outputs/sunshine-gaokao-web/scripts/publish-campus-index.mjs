import fs from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const photos=JSON.parse(await fs.readFile(new URL('frontend/src/campus-images.json',root),'utf8'));
const fields=['src','heroSrc','thumbSrc','alt','website','objectPosition','fallbackSrcs','cardWidth','cardHeight'];
const index=Object.fromEntries(Object.entries(photos).map(([school,p])=>[school,Object.fromEntries(fields.filter(k=>p[k]!==undefined && !(['heroSrc','thumbSrc'].includes(k)&&p[k]===p.src)).map(k=>[k,p[k]]))]));
await fs.writeFile(new URL('frontend/public/campus-media.json',root),JSON.stringify(index));
await fs.writeFile(new URL('frontend/src/campus-media-index.json',root),JSON.stringify(index));
console.log(`Published shared campus image index: ${Object.keys(index).length} schools`);

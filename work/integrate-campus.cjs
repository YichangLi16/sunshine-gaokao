const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../outputs/sunshine-liquid-glass-preview');
function edit(file,fn){const p=path.join(root,file);fs.writeFileSync(p,fn(fs.readFileSync(p,'utf8')));}
edit('src/GlassHome.jsx',s=>s.replace("import {SchoolLandscape} from './GlassUI';","import {CampusPhoto,CampusCredit} from './CampusPhoto';").replace('<SchoolLandscape variant={i}/><span className="image-label">校园意象 · 非实景</span>','<CampusPhoto school={item.school} eager/><span className="image-label">官网校园图</span>').replace('<button className="choice-detail"','<CampusCredit school={item.school}/><button className="choice-detail"'));
edit('src/pages.jsx',s=>"import {CampusPhoto,CampusCredit} from './CampusPhoto';\n"+s.replace('<div className="school-card-head">','<div className="school-photo-frame"><CampusPhoto school={item.school}/><CampusCredit school={item.school}/></div><div className="school-card-head">').replace('<div className="detail-heading">','<div className="detail-photo-frame"><CampusPhoto school={item.school} eager/><CampusCredit school={item.school}/></div><div className="detail-heading">'));
edit('src/liquid-glass.css',s=>s+`\n/* Official campus photography: local assets, original source links. */
.campus-photo{width:100%;height:100%;object-fit:cover;display:block;transition:transform .9s var(--ease)}
.landscape-button:hover .campus-photo{transform:scale(1.045)}
.campus-photo-fallback{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:#edf0f3;color:#69717d}
.campus-photo-fallback span{font-size:15px}.campus-photo-fallback small{font-size:12px}
.campus-credit{display:inline-flex;align-items:center;gap:5px;font-size:11px;line-height:1.6;color:#6b717c;padding:4px 0;max-width:100%;text-decoration:none}
.campus-credit:hover{color:#2864bd;text-decoration:underline}.choice-body>.campus-credit{margin-top:10px}
.school-photo-frame{height:146px;position:relative;margin:-8px -8px 23px;overflow:hidden;border-radius:18px}
.school-photo-frame>.campus-credit,.detail-photo-frame>.campus-credit{position:absolute;left:12px;bottom:9px;background:#ffffffec;border-radius:20px;padding:5px 10px;color:#505969;backdrop-filter:none}
.detail-photo-frame{height:230px;position:relative;overflow:hidden;border-radius:20px;margin-bottom:24px}
@media(max-width:520px){.detail-photo-frame{height:170px}.school-photo-frame{height:150px}.choice-body>.campus-credit{font-size:12px}}
@media(prefers-reduced-motion:reduce){.campus-photo{transition:none}.landscape-button:hover .campus-photo{transform:none}}
`);

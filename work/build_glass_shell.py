from pathlib import Path
p=Path('outputs/sunshine-liquid-glass-preview/src/main.jsx')
s=p.read_text(encoding='utf-8-sig')
s=s.replace("import './styles.css';", "import './liquid-glass.css';")
s=s.replace("import './theme.css';", "import {GlassBackdrop,GlassEffects,GlassNavigation,DeviceSwitch} from './GlassUI';\nimport {GlassHome} from './GlassHome';")
s=s.replace('dashboard:Dashboard,','dashboard:GlassHome,')
start=s.index(' return <Context.Provider')
end=s.index(' {toast&&',start)
shell=''' return <Context.Provider value={api}><GlassBackdrop/><GlassEffects/>
 <a className="skip-link" href="#workspace-main">跳到内容</a>
 <div className={`glass-app ${terminal==='mobile'?'phone-mode':''} ${terminal==='admin'?'admin-mode':''}`}>
 <header className="app-chrome">
   <button className="product-brand" aria-label="阳光高考首页" onClick={()=>nav(terminal==='admin'?'import':'dashboard')}><span className="product-symbol"><Sun size={24} strokeWidth={1.3}/></span><span>阳光高考<small>{terminal==='admin'?'数据工作区':'志愿 · 由你决定'}</small></span></button>
   {auth&&terminal!=='mobile'&&<GlassNavigation admin={terminal==='admin'}/>}
   <div className="chrome-tools"><DeviceSwitch terminal={terminal} onChange={switchTerminal}/><button className="round-button" aria-label="切换流动效果" title="切换动态效果" aria-pressed={motionEnabled} onClick={()=>{setMotionEnabled(!motionEnabled);localStorage.setItem('sunshine-motion',motionEnabled?'off':'on');}}><Waves size={17}/></button><button className="quiet-avatar" aria-label="账户设置" onClick={()=>nav('account')}>林</button></div>
 </header>
 {!auth?<div className="login-stage"><Account loginOnly/></div>:<div className="canvas-shell">
 <div className={`workspace ${terminal==='mobile'?'handset':''}`}>
  {terminal==='mobile'&&<><div className="phone-status"><b>9:41</b><span>●●● ▰</span></div><header className="mobile-appbar"><Sun size={22}/><strong>阳光高考</strong><button className="round-button" aria-label="全部功能" onClick={()=>setModal({type:'phone-menu'})}><Menu size={19}/></button></header></>}
  <div className="scope-row"><div className="context-selectors"><span className="region-label">辽宁省</span><select aria-label="目标招生年度" value={ctx.year} onChange={e=>changeContext({...ctx,year:+e.target.value,cutoff:`${e.target.value}-06-25T12:00`})}>{[2025,2026,2024,2020].map(y=><option key={y} value={y}>{y} 年</option>)}</select><select aria-label="招生路径" value={ctx.path} onChange={e=>changeContext({...ctx,path:e.target.value})}>{PATH_OPTIONS()}</select></div><button className="sample-status" onClick={()=>setModal({type:'notifications'})}><span className="small-dot"/>本地样例 · 仅供演示<ChevronDown size={12}/></button></div>
  <main id="workspace-main" className="page-content" key={`${page}-${ctx.year}-${ctx.path}`}><Page/></main>
  {terminal==='mobile'&&<nav className="phone-bottom glass-control" data-glass aria-label="手机主导航">{[['dashboard',LayoutDashboard,'首页'],['explore',Search,'院校'],['recommend',Compass,'推荐'],['plans',Layers3,'方案']].map(([id,Icon,label])=><button key={id} onClick={()=>nav(id)} className={page===id?'active':''}><Icon size={21}/><span>{label}</span></button>)}<button onClick={()=>setModal({type:'phone-menu'})}><Menu size={21}/><span>更多</span></button></nav>}
 </div>
 {terminal==='mobile'&&<aside className="phone-explainer"><p>移动端交互预览</p><h1>你的下一站，<br/>也在掌心。</h1><p>相同的档案与方案，轻松接续。<br/>这是一份手机尺寸网页，<br/>原生 Android 端计划使用 Kotlin 与 Compose。</p><Button variant="primary" onClick={()=>nav('plans')}>继续编辑方案<ArrowUpRight size={17}/></Button><Button onClick={simulateConflict}>体验双端保存冲突</Button><span>合成示例，不代表官方已提交志愿。</span></aside>}
 </div>}
 <div className="preview-dock glass-control" data-glass><span className="preview-word">设计预览</span><button aria-label="演示状态" onClick={()=>setModal({type:'scenarios'})}><Settings2 size={15}/>演示设置</button><button aria-label="查看通知" onClick={()=>setModal({type:'notifications'})}><Bell size={15}/></button></div>
 </div>
'''
s=s[:start]+shell+s[end:]
p.write_text(s,encoding='utf-8')
p=Path('outputs/sunshine-liquid-glass-preview/src/store.js')
s=p.read_text(encoding='utf-8-sig').replace("'sunshine-prototype-v1'","'sunshine-liquid-glass-preview-v1'")
p.write_text(s,encoding='utf-8')
p=Path('outputs/sunshine-liquid-glass-preview/package.json')
import json
pkg=json.loads(p.read_text(encoding='utf-8-sig'));pkg['name']='sunshine-liquid-glass-preview';pkg['scripts']['dev']='vite --host 127.0.0.1 --port 5174 --strictPort';pkg['scripts']['preview']='vite preview --host 127.0.0.1 --port 4174 --strictPort';p.write_text(json.dumps(pkg,ensure_ascii=False,indent=2),encoding='utf-8')
p=Path('outputs/sunshine-liquid-glass-preview/index.html');s=p.read_text(encoding='utf-8-sig').replace('#f3f5f9','#f1f3f6').replace('阳光高考 · 志愿决策工作台','阳光高考 · Liquid Glass 设计预览');p.write_text(s,encoding='utf-8')
p=Path('outputs/sunshine-liquid-glass-preview/public/fonts/geist-latin.woff2');p.rename(p.with_suffix('.ttf'))
print('New shell prepared, previous prototype preserved.')

import React, {useLayoutEffect, useRef, useState} from 'react';
import {LogOut, Sunrise} from 'lucide-react';

const destinations = [['home','我的空间'], ['catalog','院校专业'], ['plans','我的方案'], ['assistant','AI顾问']];

export default function AppChrome({page, user, onNavigate, onLogin, onLogout, busy}) {
  const nav = useRef(null);
  const [pill, setPill] = useState(null);
  const current = (page === 'profile' || page === 'favorites') ? 'home' : page === 'planner' ? 'plans' : page;
  const isAdmin = user?.role === 'ADMIN';
  useLayoutEffect(() => {
    const active = nav.current.querySelector('[aria-current="page"]');
    if (!active) return;
    function measure() {
      setPill(previous => previous?.left === active.offsetLeft && previous?.width === active.offsetWidth
        ? previous : {left: active.offsetLeft, width: active.offsetWidth});
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav.current);
    for (const button of nav.current.querySelectorAll('button')) observer.observe(button);
    return () => observer.disconnect();
  }, [current, isAdmin]);
  function light(event) {
    if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--light', (event.clientX - bounds.left) + 'px');
  }
  return <header className="site-header"><div className="site-header-inner">
    <button className="site-brand" type="button" onClick={() => onNavigate('home')} aria-label="阳光高考首页">
      <span className="site-symbol"><Sunrise size={24} strokeWidth={1.65}/></span>
      <span className="site-wordmark">阳光高考</span><span className="site-brand-region">辽宁</span>
    </button>
    <nav className="site-navigation" aria-label="主导航" ref={nav} onPointerMove={light}
      onPointerLeave={event => event.currentTarget.style.removeProperty('--light')}>
      {pill && <span aria-hidden="true" className="site-selection" style={{width:pill.width, transform:'translateX('+pill.left+'px)'}}/>}
      {(isAdmin ? [...destinations, ['admin','资料管理']] : destinations).map(([id,label]) =>
        <button key={id} type="button" aria-current={current === id ? 'page' : undefined} onClick={() => onNavigate(id)}>{label}</button>)}
    </nav>
    <div className="site-account">{user ? <>
      <button type="button" className="site-login site-favorites" aria-current={page==='favorites'?'page':undefined} onClick={()=>onNavigate('favorites')}>我的备选</button>
      <span title={user.username} className="site-username">{user.username}</span>
      <button type="button" className="site-signout" onClick={onLogout} aria-label="退出登录" disabled={busy}><LogOut size={17}/></button>
    </> : <button type="button" className="site-login" onClick={onLogin}>登录 / 注册</button>}</div>
  </div></header>;
}

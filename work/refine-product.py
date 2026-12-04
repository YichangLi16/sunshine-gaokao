from pathlib import Path
root=Path(__file__).resolve().parents[1]/'outputs'/'sunshine-gaokao-web'
p=root/'frontend/src/main.jsx';s=p.read_text(encoding='utf-8')
s=s.replace("import './base.css';", "import {CampusPhoto,CampusCredit} from './CampusPhoto';\nimport './base.css';")
s=s.replace('{authOpen&&<Auth busy={busy}', '{authOpen&&<Auth error={message?.error?message.text:null} busy={busy}')
s=s.replace('function Auth({busy,close,submit})','function Auth({busy,close,submit,error})')
s=s.replace('<Field label="账号"><input autoComplete="username"', '<>{error&&<div className="product-message error" role="alert">{error}</div>}</><Field label="账号"><input autoComplete="username"')
s=s.replace('<article className="school-card" key={item.id}><h2>', '<article className="school-card" key={item.id}><div className="school-photo-frame"><CampusPhoto school={item.school}/><CampusCredit school={item.school}/></div><h2>')
p.write_text(s,encoding='utf-8')

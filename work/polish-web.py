from pathlib import Path
root=Path(__file__).resolve().parents[1]/'outputs/sunshine-gaokao-web'
p=root/'frontend/src/main.jsx';s=p.read_text(encoding='utf-8')
s=s.replace('return <label className="field"><span>{label}</span>{children}{hint&&<small>{hint}</small>}</label>','return <div className="field"><span>{label}</span>{children}{hint&&<small>{hint}</small>}</div>')
s=s.replace("aria-current={page===id?'page':undefined}","aria-current={page===id||(id==='home'&&page==='profile')?'page':undefined}")
s=s.replace('<div className="subject-options">','<div className="subject-options" role="group" aria-label="再选科目">')
p.write_text(s,encoding='utf-8')
p=root/'frontend/src/product.css';s=p.read_text(encoding='utf-8');s+='\n.subject-options{display:flex;gap:12px;flex-wrap:wrap}.subject-options>button{display:flex;align-items:center;gap:7px;padding:11px 18px;border-radius:24px;background:#f3f5f8;font-size:14px;min-height:44px}.subject-options>button.selected{background:#e6edf8;color:#365d92}.subject-options>button:focus-visible{outline:3px solid #5e8bd2}.product-app .product-profile .field{margin-bottom:8px}\n';p.write_text(s,encoding='utf-8')

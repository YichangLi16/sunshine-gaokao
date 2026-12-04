const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../outputs/sunshine-liquid-glass-preview');
const p=path.join(root,'src/pages.jsx');let s=fs.readFileSync(p,'utf8');
s=s.replace("export function Explore(){const a=useApp();const [query", "export function Explore(){const a=useApp();const [filtersOpen,setFiltersOpen]=useState(false);const [query");
s=s.replace('<div className="search-panel panel">','<div className={`search-panel panel ${filtersOpen?\'filters-open\':\'\'}`}>');
s=s.replace('<kbd>⌕</kbd></div><div className="filter-row">','<kbd>⌕</kbd></div><button className="phone-filter-toggle" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={16}/>筛选与排序<ChevronDown size={14}/></button><div className="filter-row">');
fs.writeFileSync(p,s);
fs.appendFileSync(path.join(root,'src/liquid-glass.css'),`
.phone-filter-toggle{display:none}
.phone-mode .phone-filter-toggle{display:flex;align-items:center;gap:8px;min-height:44px;font-size:12px;padding:8px 0}
.phone-mode .search-panel:not(.filters-open) .filter-row{display:none}
.phone-mode .search-panel{padding:17px;margin-bottom:16px}.phone-mode .search-input{height:42px}
.phone-mode .page-head{margin-bottom:18px}.phone-mode .page-head p{font-size:12px;line-height:1.8;margin-bottom:12px}
.phone-mode .result-meta{margin:16px 0;font-size:12px}.phone-mode .page-head h1{font-size:24px}
.phone-mode .round-button{min-width:44px;min-height:44px}.phone-mode .field>input,.phone-mode .field>select,.phone-mode .field>textarea{font-size:14px;min-height:44px}
@media(max-width:520px){.phone-filter-toggle{display:flex;align-items:center;gap:8px;min-height:44px;font-size:12px;padding:8px 0}.search-panel:not(.filters-open) .filter-row{display:none}}
`);

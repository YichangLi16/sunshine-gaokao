const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../outputs/sunshine-liquid-glass-preview');
function edit(file, callback) { const p = path.join(root, file); fs.writeFileSync(p, callback(fs.readFileSync(p, 'utf8'))); }
edit('src/main.jsx', s => s.replace(' const initialPlan=', " const [exploreQuery,setExploreQuery]=useState('');\n const initialPlan=").replace('const api={', 'const api={exploreQuery,setExploreQuery,').replace('<h1>你的下一站，<br/>也在掌心。</h1>', '<h2>你的下一站，<br/>也在掌心。</h2>'));
edit('src/pages.jsx', s => s.replace("export function Explore(){const a=useApp();const [query,setQuery]=useState('')", "export function Explore(){const a=useApp();const [query,setQuery]=useState(a.exploreQuery||'')"));
edit('src/liquid-glass.css', s => s.replaceAll('.phone-explainer h1', '.phone-explainer h2').replaceAll(/font-size:(9|10)px/g, 'font-size:11px'));
edit('package-lock.json', s => { const j = JSON.parse(s); j.name = 'sunshine-liquid-glass-preview'; j.packages[''].name = j.name; return JSON.stringify(j, null, 2) + '\n'; });

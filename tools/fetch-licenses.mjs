import fs from 'node:fs/promises';
const base = 'D:/ps/1/particle-christmas-tree/assets/fonts/licenses';
await fs.mkdir(base, { recursive: true });
const items = [
  ['CormorantGaramond-OFL.txt','https://raw.githubusercontent.com/google/fonts/main/ofl/cormorantgaramond/OFL.txt'],
  ['Manrope-OFL.txt','https://raw.githubusercontent.com/google/fonts/main/ofl/manrope/OFL.txt'],
  ['NotoSerifSC-OFL.txt','https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifsc/OFL.txt'],
];
for (const [name,url] of items) {
  try { const r=await fetch(url); if(!r.ok) { console.log('fail',name,r.status); continue; } const t=await r.text(); await fs.writeFile(base+'/'+name,t,'utf8'); console.log(name,t.length); }
  catch(e){ console.log('err',name,e.message); }
}

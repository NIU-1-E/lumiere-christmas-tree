import fs from 'node:fs/promises';
import crypto from 'node:crypto';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const files = ['src/template.html','src/js/10-themes.js','src/js/70-app.js','src/js/50-fx.js','src/js/65-hand.js','src/js/66-note.js','src/js/67-card.js'];
let all = '';
for (const f of files) all += await fs.readFile('D:/ps/1/particle-christmas-tree/' + f, 'utf8');
const cjk = [...new Set([...all].filter(ch => ch.codePointAt(0) > 0x2E7F || '·—…「」『』，。；：！？（）《》“”‘’、'.includes(ch)))].join('');
console.log('cjk chars', [...cjk].length);
const ascii = [...Array(95)].map((_,i)=>String.fromCharCode(32+i)).join('') + 'ÛÉÈÀÔ·–—×…';
const requests = [
  { name: 'display', family: 'Cormorant Garamond:ital,wght@0,500;0,600;1,500;1,600', text: ascii },
  { name: 'ui', family: 'Manrope:wght@400;500;600;700', text: ascii },
  { name: 'cn', family: 'Noto Serif SC:wght@500;600', text: cjk + ascii },
];
await fs.mkdir('D:/ps/1/particle-christmas-tree/assets/fonts', { recursive: true });
// Google serves the same variable font file for every requested weight. Dedupe
// by content hash and declare one @font-face per unique file with a weight range,
// instead of embedding identical font binaries four times in index.html.
for (const f of await fs.readdir('D:/ps/1/particle-christmas-tree/assets/fonts')) {
  if (f.endsWith('.woff2')) await fs.unlink('D:/ps/1/particle-christmas-tree/assets/fonts/' + f);
}
const faces = new Map();
let n = 0;
for (const r of requests) {
  const url = 'https://fonts.googleapis.com/css2?family=' + r.family + '&text=' + encodeURIComponent(r.text) + '&display=swap';
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  console.log(r.name, res.status);
  const css = await res.text();
  if (!res.ok) { console.log(css.slice(0,300)); continue; }
  let n = 0;
  const blocks = css.split('@font-face').slice(1);
  for (const block of blocks) {
    const weight = (block.match(/font-weight:\s*([^;]+);/) || [])[1] || '400';
    const style = (block.match(/font-style:\s*([^;]+);/) || [])[1] || 'normal';
    const m = block.match(/url\((https:[^)]+)\)/);
    if (!m) continue;
    const b = await fetch(m[1], { headers: { 'User-Agent': UA } });
    if (!b.ok) { console.log('font get failed', b.status, m[1]); continue; }
    const bin = Buffer.from(await b.arrayBuffer());
    const hash = crypto.createHash('sha256').update(bin).digest('hex');
    const key = `${r.name}|${style}|${hash}`;
    const w = Number(weight) || 400;
    const existing = faces.get(key);
    if (existing) {
      existing.minW = Math.min(existing.minW, w);
      existing.maxW = Math.max(existing.maxW, w);
      console.log('   duplicate weight', weight, '→ reuses', existing.fn);
      continue;
    }
    const fn = `${r.name}-${style}-${weight.replace(/\s+/g,'_')}-${n++}.woff2`;
    await fs.writeFile('D:/ps/1/particle-christmas-tree/assets/fonts/' + fn, bin);
    console.log('  ', fn, bin.length);
    faces.set(key, {
      family: r.name === 'display' ? 'Cormorant Garamond' : r.name === 'ui' ? 'Manrope' : 'Noto Serif SC',
      style, minW: w, maxW: w, bin, fn,
    });
  }
}
let cssOut = '';
for (const f of faces.values()) {
  const weight = f.minW === f.maxW ? String(f.minW) : `${f.minW} ${f.maxW}`;
  cssOut += `@font-face{font-family:'${f.family}';font-style:${f.style};font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${f.bin.toString('base64')}) format('woff2');}\n`;
}
await fs.writeFile('D:/ps/1/particle-christmas-tree/assets/fonts.css', cssOut, 'utf8');
console.log('unique faces', faces.size, 'css bytes', cssOut.length);

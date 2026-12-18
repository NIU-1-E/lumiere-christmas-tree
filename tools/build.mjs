// Inline every stylesheet, embedded font and script into one portable HTML file.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFile(path.join(root, p), 'utf8');
const lite = process.argv.includes('--lite');

const template = await read('src/template.html');
const styles = await read('src/styles.css');
// --lite skips the embedded fonts for the public phone link: the existing
// fallback stacks (Songti SC / STSong / Segoe / Georgia) take over and the
// page drops from ~0.56 MB to ~0.24 MB, which matters a lot over a free tunnel.
const fonts = lite ? '' : await read('assets/fonts.css');
const jsDir = path.join(root, 'src', 'js');
const jsFiles = (await fs.readdir(jsDir)).filter((f) => f.endsWith('.js')).sort();
const scriptParts = [];
for (const f of jsFiles) scriptParts.push(`/* ---- ${f} ---- */\n` + await fs.readFile(path.join(jsDir, f), 'utf8'));
const script = `(function () {\n'use strict';\n\n${scriptParts.join('\n\n')}\n\n})();`;

const html = template
  .replace('/*__FONTS__*/', () => fonts)
  .replace('/*__CSS__*/', () => styles)
  .replace('/*__JS__*/', () => script);

const outPath = path.join(root, lite ? 'lite/index.html' : 'index.html');
await fs.mkdir(path.dirname(outPath), { recursive: true });
await fs.writeFile(outPath, html, 'utf8');
const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`Built ${lite ? 'lite/index.html' : 'index.html'} — ${sizeKb} KB, ${jsFiles.length} JS modules, ${fonts.length ? 'fonts embedded' : 'no fonts'}`);

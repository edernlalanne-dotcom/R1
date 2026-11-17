// Bundles the film into one self-contained HTML file (code, fonts and sound inside).
import { build } from 'esbuild';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const beats = JSON.parse(fs.readFileSync('src/beats.json', 'utf8'));
fs.mkdirSync('build', { recursive: true });
const r = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: true, write: false, loader: { '.json': 'json' } });
const js = r.outputFiles[0].text;
const f = (pkg, file) => fs.readFileSync(`node_modules/@fontsource/${pkg}/files/${file}`).toString('base64');
const fonts = [
  ['Cinzel', 700, 'normal', f('cinzel', 'cinzel-latin-700-normal.woff2')],
  ['Cinzel', 900, 'normal', f('cinzel', 'cinzel-latin-900-normal.woff2')],
  ['Montserrat', 600, 'normal', f('montserrat', 'montserrat-latin-600-normal.woff2')],
  ['Montserrat', 700, 'normal', f('montserrat', 'montserrat-latin-700-normal.woff2')],
  ['Montserrat', 800, 'normal', f('montserrat', 'montserrat-latin-800-normal.woff2')],
  ['Montserrat', 900, 'normal', f('montserrat', 'montserrat-latin-900-normal.woff2')],
  ['Playfair Display', 500, 'italic', f('playfair-display', 'playfair-display-latin-500-italic.woff2')],
].map(([n, w, s, b]) => `@font-face{font-family:"${n}";font-weight:${w};font-style:${s};src:url(data:font/woff2;base64,${b}) format("woff2");}`).join('\n');
let audio = '';
if (fs.existsSync('build/audio.wav')) {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', 'build/audio.wav', '-c:a', 'aac', '-b:a', '192k', 'build/audio.m4a']);
  audio = 'data:audio/mp4;base64,' + fs.readFileSync('build/audio.m4a').toString('base64');
}
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${beats.title}</title><style>${fonts}
html,body{margin:0;height:100%;background:#000;overflow:hidden}
#film{position:absolute;inset:0;margin:auto;max-width:100vw;max-height:100vh;aspect-ratio:16/9;width:100vw;height:auto;cursor:pointer}
@media (min-aspect-ratio:16/9){#film{width:auto;height:100vh}}
#ui{position:fixed;left:14px;bottom:10px;color:#e8c15a;font:600 13px Montserrat,sans-serif;opacity:.8;pointer-events:none}
</style></head><body><canvas id="film"></canvas><div id="ui">Loading…</div><audio id="audio" src="${audio}" preload="auto"></audio>
<script>${js.replace(/<\/script/g, '<\\/script')}</script></body></html>`;
fs.writeFileSync(`build/${beats.slug}.html`, html);
console.log(`build/${beats.slug}.html`, (html.length / 1e6).toFixed(1) + ' MB');

// Frame-by-frame render with parallel headless Chromium workers, then mux with the soundtrack.
//   node render.mjs                      full film -> build/<slug>.mp4 + build/review/contact-*.jpg
//   node render.mjs --stills 1,4.5,9     stills -> build/stills/*.jpg + sheet.jpg
//   --scale 0.5  --from 10 --to 20  --workers 4
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const beats = JSON.parse(fs.readFileSync('src/beats.json', 'utf8'));
const scale = parseFloat(arg('scale', '1')), fps = beats.fps;
const url = 'file://' + path.resolve(`build/${beats.slug}.html`) + `?render=1&scale=${scale}` + (arg('q') ? '&' + arg('q') : '');
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--allow-file-access-from-files'];

async function open() {
  const browser = await chromium.launch({ args: ARGS });
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()); });
  page.on('pageerror', (e) => console.error('[pageerror]', e.message));
  await page.goto(url);
  await page.waitForFunction('window.READY || window.ERR', null, { timeout: 180000 });
  const err = await page.evaluate('window.ERR'); if (err) throw new Error(err);
  return { browser, page };
}
const save = (file, dataUrl) => fs.writeFileSync(file, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));

const stills = arg('stills');
if (stills) {
  const dir = 'build/stills'; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const ts = stills.split(',').map(Number);
  const { browser, page } = await open();
  const t0 = Date.now();
  for (let i = 0; i < ts.length; i++) save(`${dir}/s${String(i).padStart(3, '0')}_${ts[i].toFixed(2)}.jpg`, await page.evaluate(([t, f]) => window.FILM.renderFrame(Math.floor(t * f)), [ts[i], fps]));
  console.log(`${ts.length} stills, ${((Date.now() - t0) / ts.length / 1000).toFixed(2)} s/frame`);
  await browser.close();
  const cols = Math.min(ts.length, parseInt(arg('cols', '3')));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-pattern_type', 'glob', '-i', `${dir}/s*.jpg`, '-vf', `scale=${arg('tile', '640')}:-1,tile=${cols}x${Math.ceil(ts.length / cols)}`, '-frames:v', '1', '-q:v', '3', `${dir}/sheet.jpg`]);
  process.exit(0);
}

const from = Math.round(parseFloat(arg('from', '0')) * fps), to = Math.round(parseFloat(arg('to', String(beats.duration))) * fps);
const nW = parseInt(arg('workers', '4'));
const dir = 'build/frames'; fs.mkdirSync(dir, { recursive: true });
if (!process.argv.includes('--keep')) for (const f of fs.readdirSync(dir)) fs.unlinkSync(`${dir}/${f}`);
const start = Date.now(); let done = 0, next = from;
await Promise.all(Array.from({ length: nW }, async () => {
  const { browser, page } = await open();
  while (next < to) {
    const f = next++;
    const file = `${dir}/f${String(f).padStart(5, '0')}.jpg`;
    if (!fs.existsSync(file)) save(file, await page.evaluate((f) => window.FILM.renderFrame(f, 0.95), f));
    if (++done % 150 === 0) console.log(`${done}/${to - from} frames, ${(done / ((Date.now() - start) / 1000)).toFixed(2)} fps`);
  }
  await browser.close();
}));
console.log(`rendered ${to - from} frames in ${((Date.now() - start) / 60000).toFixed(1)} min`);
const full = from === 0 && to === beats.duration * fps;
const outFile = full ? `build/${beats.slug}.mp4` : `build/section_${from}_${to}.mp4`;
// loudness: static gain to -16 LUFS
let gain = 0;
try { const r = execFileSync('ffmpeg', ['-hide_banner', '-i', 'build/audio.wav', '-af', 'ebur128', '-f', 'null', '-'], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' }); } catch (e) { }
{ const { spawnSync } = await import('node:child_process'); const r = spawnSync('ffmpeg', ['-hide_banner', '-i', 'build/audio.wav', '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }); const m = [...r.stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop(); if (m) gain = -16 - parseFloat(m[1]); console.log('integrated', m && m[1], 'LUFS, gain', gain.toFixed(2), 'dB'); }
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-start_number', String(from), '-i', `${dir}/f%05d.jpg`, '-ss', String(from / fps), '-t', String((to - from) / fps), '-i', 'build/audio.wav',
  '-frames:v', String(to - from), '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-vf', scale === 1 ? 'null' : 'scale=1920:1080:flags=lanczos', '-r', String(fps),
  '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.89`, '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-t', String((to - from) / fps), '-movflags', '+faststart', outFile], { stdio: 'inherit' });
console.log('wrote', outFile);
if (full) {
  fs.rmSync('build/review', { recursive: true, force: true }); fs.mkdirSync('build/review', { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', outFile, '-vf', 'fps=1,scale=480:-1,tile=5x6', '-q:v', '4', 'build/review/contact-%02d.jpg']);
}

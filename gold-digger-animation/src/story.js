// Cast, choreography, cameras and motion graphics. Everything is a pure function of global time t.
import * as THREE from 'three';
import beats from './beats.json';
import mouth from './mouth.json';
import { makeChar, makeFlute, mesh, grp, M, GOLD } from './chars.js';
import { rng } from './world.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = beats.cues;
const PI = Math.PI;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, u) => a + (b - a) * u;
const ss = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
const EASE = { s: ss, lin: (u) => u, out: (u) => 1 - Math.pow(1 - u, 3), in: (u) => u * u * u, back: (u) => { const c = 1.9; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); }, step: () => 0 };
// keys: [t, value, ease-into-this-key]; value number or array
function K(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t < b[0]) {
      const u = EASE[b[2] || 's']((t - a[0]) / (b[0] - a[0]));
      if (Array.isArray(a[1])) return a[1].map((v, k) => v + (b[1][k] - v) * u);
      return a[1] + (b[1] - a[1]) * u;
    }
  }
  return keys[keys.length - 1][1];
}
function path(t, pts) {
  let d = 0;
  if (t <= pts[0][0]) return { x: pts[0][1], z: pts[0][2], d: 0, v: 0 };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], jump = b[3] === 'jump';
    const seg = jump ? 0 : Math.hypot(b[1] - a[1], b[2] - a[2]);
    if (t < b[0]) {
      const u = (t - a[0]) / (b[0] - a[0]), m = u + (ss(u) - u) * 0.75;
      return { x: lerp(a[1], b[1], m), z: lerp(a[2], b[2], m), d: d + seg * m, v: seg / (b[0] - a[0]) * (0.25 + 0.75 * 6 * u * (1 - u)) };
    }
    d += seg;
  }
  const l = pts[pts.length - 1];
  return { x: l[1], z: l[2], d, v: 0 };
}
const blink = (t, seed, per = 3.4) => { const p = (t + seed * 1.37) % per; return p < 0.16 ? Math.sin(p / 0.16 * PI) : 0; };
const talk = (who, t) => { const i = t * mouth.fps, a = mouth[who][Math.floor(i)] || 0, b = mouth[who][Math.floor(i) + 1] || 0; return a + (b - a) * (i % 1); };
const speaking = (id, t) => { const l = beats.lines.find((x) => x.id === id); return t >= l.t - 0.1 && t <= l.t + l.dur + 0.1; };

const DUR = { vo1: 7.44, v1: 2.4, v2: 2.32, a1: 1.12, v3: 2.72, v4: 2.72, a2: 2.08, v5: 1.2, a3: 1.92, a4: 2.64, a5: 1.2, a6: 2.88, v6: 3.52, l1: 3.04, vo2: 4.24 };
beats.lines.forEach((l) => (l.dur = DUR[l.id]));

// stage marks
const VP = [5.5, -2.7], AP = [6.6, -2.2], LP = [7.5, -1.0], VP2 = [6.55, -1.25];
const UX = 0.91, UZ = 0.414, NX = -0.414, NZ = 0.91; // V->A axis and its +z-side normal

export function buildStory(scene, camera, W, renderer) {
  const S = {};
  const gM = W.glassMat;
  // ---------- cast ----------
  const V = makeChar({ name: 'Valentina', female: true, outfit: 'gown', skin: 0xf5cfb2, hair: 0x09080c, hairStyle: 'bob', hairRough: 0.28, cloth: 0xc20f22, clothRough: 0.34, lip: 0xc8101f, lid: 0xdcaa94, eye: 0x4f7d4a, brow: 0x120d0d, earrings: true, necklace: true, glass: true, heroGlass: true, train: 0.4, hem: 0.4, scale: 0.97, baseSmile: 0.3, seed: 1 });
  const A = makeChar({ name: 'Adrian', outfit: 'suit', skin: 0xecc09c, hair: 0x4a2b16, hairStyle: 'quiff', cloth: 0xf1e6cc, lapel: 0xe3d2aa, pants: 0x17171b, bow: 0x101014, pocket: 0xffffff, eye: 0x3d6fa8, lip: 0xb9735f, glass: true, heroGlass: true, baseSmile: 0.45, seed: 2 });
  const L = makeChar({ name: 'Lena', female: true, outfit: 'suit', skin: 0xf0cbaa, hair: 0xdcc48c, hairStyle: 'bun', cloth: 0x15254f, lapel: 0x0e1a3a, pants: 0x15254f, shirt: 0xffffff, lip: 0xb5525a, eye: 0x4a6a8a, glasses: true, scale: 0.98, baseSmile: 0.15, seed: 3 });
  const M1 = makeChar({ name: 'Man 1', outfit: 'suit', skin: 0xc9966f, hair: 0x2a2320, hairStyle: 'bald', moustache: true, cloth: 0x5b606b, tie: 0x8a2030, glass: true, glassMat: gM, staticFace: true, baseSmile: 0.1, seed: 4 });
  const M2 = makeChar({ name: 'Man 2', outfit: 'suit', skin: 0xe2b392, hair: 0xa9a9ad, hairStyle: 'short', cloth: 0x1b1d2b, lapel: 0x0c0d14, bow: 0x0c0d14, glass: true, glassMat: gM, staticFace: true, baseSmile: 0.35, seed: 5, scale: 1.03 });
  const cast = [V, A, L, M1, M2];
  cast.forEach((c) => scene.add(c.root));
  for (const c of [V, A]) scene.add(c.flute.cap);
  S.cast = { V, A, L, M1, M2 };

  // props: watch (Adrian, left wrist)
  const watch = grp(A.armL.e, [0, -0.232, 0]);
  { const b = mesh(new THREE.TorusGeometry(0.039, 0.0085, 8, 28), GOLD, null, watch); b.rotation.x = PI / 2; b.scale.set(1, 1, 1.6);
    const cs = grp(watch, [0.043, 0, 0]); cs.rotation.z = -PI / 2;
    mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.012, 32), GOLD, null, cs);
    const tx = document.createElement('canvas'); tx.width = tx.height = 256; const g = tx.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128); gr.addColorStop(0, '#1d4a8c'); gr.addColorStop(1, '#061630'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    g.translate(128, 128); g.fillStyle = '#f2cf7a';
    for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * PI / 6); g.fillRect(-4, -116, 8, i % 3 === 0 ? 30 : 18); g.restore(); }
    g.font = '700 17px Cinzel'; g.textAlign = 'center'; g.fillText('AURELE', 0, -44); g.font = '600 10px Montserrat'; g.fillText('TOURBILLON', 0, 62);
    g.strokeStyle = '#f2cf7a'; g.lineWidth = 2; g.beginPath(); g.arc(0, 34, 16, 0, 7); g.stroke();
    const dt = new THREE.CanvasTexture(tx); dt.colorSpace = THREE.SRGBColorSpace; dt.anisotropy = 8;
    const dial = mesh(new THREE.CircleGeometry(0.0235, 32).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: dt, roughness: 0.3, metalness: 0.4, emissive: 0x16305a, emissiveIntensity: 0.4 }), [0, 0.0065, 0], cs); dial.castShadow = false;
    const hm = new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffe090, emissiveIntensity: 0.6, metalness: 1, roughness: 0.2 });
    S.hands = [0.016, 0.02, 0.021].map((len, i) => { const h = grp(cs, [0, 0.0075 + i * 0.0006, 0]); mesh(new THREE.BoxGeometry(i === 2 ? 0.0007 : 0.0018, 0.0004, len), i === 2 ? new THREE.MeshBasicMaterial({ color: 0xff5040 }) : hm, [0, 0, -len / 2 + 0.002], h).castShadow = false; return h; });
    const cg = mesh(new THREE.CylinderGeometry(0.0245, 0.0245, 0.002, 32), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, roughness: 0, metalness: 0.3, envMapIntensity: 3 }), [0, 0.0095, 0], cs); cg.castShadow = false;
    const bz = mesh(new THREE.TorusGeometry(0.0255, 0.003, 8, 32), GOLD, [0, 0.008, 0], cs); bz.rotation.x = PI / 2;
    mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 10), GOLD, [0, 0.002, -0.03], cs).rotation.x = PI / 2;
    S.watchCase = cs; }
  // tablet (Lena)
  { const tb = grp(L.armL.h, [-0.02, 0.02, 0.03]); tb.rotation.set(-1.25, 0.2, 0.1);
    mesh(new THREE.BoxGeometry(0.2, 0.27, 0.012), M(0x1a1b20, { roughness: 0.3, metalness: 0.6 }), null, tb);
    mesh(new THREE.PlaneGeometry(0.18, 0.25), new THREE.MeshStandardMaterial({ color: 0x0a1020, emissive: 0x3d6cb0, emissiveIntensity: 0.9 }), [0, 0, 0.0065], tb).castShadow = false; }
  // phone (Valentina, left hand)
  const phone = grp(V.body, [0.13, 1.2, 0.36]); phone.rotation.set(0.62, Math.PI, 0, 'YXZ');
  const pcv = document.createElement('canvas'); pcv.width = 512; pcv.height = 1024; const pg = pcv.getContext('2d');
  const ptex = new THREE.CanvasTexture(pcv); ptex.colorSpace = THREE.SRGBColorSpace; ptex.anisotropy = 8;
  mesh(new THREE.BoxGeometry(0.078, 0.158, 0.008), M(0x0c0c10, { roughness: 0.25, metalness: 0.8 }), null, phone);
  const pscr = mesh(new THREE.PlaneGeometry(0.072, 0.15), new THREE.MeshBasicMaterial({ map: ptex }), [0, 0, 0.0045], phone); pscr.castShadow = false;
  pscr.material.color.setScalar(1.35);
  const QUERY = 'How to start my own business?';
  function drawPhone(t) {
    const g = pg; g.fillStyle = '#0d0e13'; g.fillRect(0, 0, 512, 1024);
    g.fillStyle = '#9aa0ad'; g.font = '600 24px Montserrat'; g.textAlign = 'left'; g.fillText('23:47', 34, 52); g.textAlign = 'right'; g.fillText('5G  87%', 478, 52);
    g.textAlign = 'center'; g.font = '700 54px Cinzel'; g.fillStyle = '#e8c15a'; g.fillText('SEARCH', 256, 190);
    g.fillStyle = '#1c1e27'; g.strokeStyle = '#e8c15a'; g.lineWidth = 4; g.beginPath(); g.roundRect(28, 250, 456, 330, 36); g.fill(); g.stroke();
    const n = Math.floor(clamp((t - C.type0) / (C.type1 - C.type0)) * QUERY.length + 0.001);
    const txt = QUERY.slice(0, n), lines = []; let cur = '';
    g.font = '700 58px Montserrat'; g.textAlign = 'left';
    for (const w of txt.split(' ')) { const nx = cur ? cur + ' ' + w : w; if (g.measureText(nx).width > 410) { lines.push(cur); cur = w; } else cur = nx; }
    lines.push(cur); g.fillStyle = '#ffffff';
    lines.forEach((l, i) => g.fillText(l, 52, 340 + i * 78));
    if (Math.floor(t * 3) % 2 === 0 || t < C.type1) { const lw = g.measureText(lines[lines.length - 1]).width; g.fillStyle = '#e8c15a'; g.fillRect(56 + lw, 292 + (lines.length - 1) * 78, 5, 60); }
    // keyboard
    const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'], last = n > 0 && t < C.type1 + 0.1 ? QUERY[n - 1].toLowerCase() : '';
    rows.forEach((r, ri) => { const kw = 46, x0 = 256 - r.length * kw / 2; for (let i = 0; i < r.length; i++) { const hit = r[i] === last; g.fillStyle = hit ? '#e8c15a' : '#2a2d39'; g.beginPath(); g.roundRect(x0 + i * kw + 3, 680 + ri * 78, kw - 6, 64, 9); g.fill(); g.fillStyle = hit ? '#111' : '#d7dae2'; g.font = '600 30px Montserrat'; g.textAlign = 'center'; g.fillText(r[i], x0 + i * kw + kw / 2, 723 + ri * 78); } });
    g.fillStyle = last === ' ' ? '#e8c15a' : '#2a2d39'; g.beginPath(); g.roundRect(120, 914, 272, 64, 9); g.fill();
    ptex.needsUpdate = true;
  }
  // bubbles in hero glasses
  const bubTex = W.glowTex;
  function addBubbles(fl, n, seed) {
    const r = rng(seed), base = [];
    for (let i = 0; i < n; i++) base.push([(r() - 0.5) * 0.034, r(), (r() - 0.5) * 0.034, 0.35 + r() * 0.5]);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: bubTex, color: 0xfff2c0, size: 0.0065, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.frustumCulled = false; pts.renderOrder = 2; fl.g.add(pts);
    fl.bubbles = (t, fill) => { const p = geo.attributes.position; for (let i = 0; i < n; i++) { const b = base[i], u = (b[1] + t * b[3]) % 1; p.setXYZ(i, b[0] * (0.5 + u * 0.5) + 0.002 * Math.sin(t * 5 + i), 0.108 + u * 0.155 * fill, b[2] * (0.5 + u * 0.5)); } p.needsUpdate = true; pts.visible = fill > 0.12; };
  }
  addBubbles(V.flute, 26, 1); addBubbles(A.flute, 26, 2);
  // foreground flute riding the camera in the orbit shot
  const camFl = makeFlute(false, new THREE.MeshStandardMaterial({ color: 0xfff3d0, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false })); camFl.liquidMat.opacity = 0.95; camFl.liquidMat.emissiveIntensity = 1.4; camFl.g.position.set(-0.235, -0.3, -0.5); camFl.g.rotation.z = -0.06; camera.add(camFl.g); addBubbles(camFl, 60, 3);
  // pour stream
  const pourGeo = new THREE.BufferGeometry(); pourGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3), 3));
  const pourPts = new THREE.Points(pourGeo, new THREE.PointsMaterial({ map: bubTex, color: 0xffd76a, size: 0.03, transparent: true, depthWrite: false, opacity: 0.95 })); pourPts.frustumCulled = false; scene.add(pourPts);
  // face reflection on Valentina's glass
  const faceRT = new THREE.WebGLRenderTarget(384, 640, { type: THREE.HalfFloatType });
  const faceCam = new THREE.PerspectiveCamera(50, 0.6, 0.05, 60);
  const pgeo = new THREE.CylinderGeometry(0.0325, 0.031, 0.125, 24, 1, true, -1.1, 2.2); { const uv = pgeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
  const acv = document.createElement('canvas'); acv.width = acv.height = 128; { const g = acv.getContext('2d'); const gr = g.createRadialGradient(64, 64, 20, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  const patch = new THREE.Mesh(pgeo, new THREE.MeshBasicMaterial({ map: faceRT.texture, alphaMap: new THREE.CanvasTexture(acv), transparent: true, opacity: 0, depthWrite: false, depthTest: false })); patch.material.color.setScalar(2.4); patch.position.y = 0.195; patch.renderOrder = 5; V.flute.g.add(patch);

  // guests
  const gr = rng(1234);
  const SK = [0xe8b796, 0xd6a47c, 0xb97f58, 0x8c5a3c, 0xf1cfb0, 0xc68d62], HR = [0x1a1210, 0x3a2414, 0x6b4a2a, 0xc9a25a, 0x0c0c10, 0x8a8a8e];
  const GOWN = [0x0f5a4c, 0x1d2f6f, 0xd9b44a, 0x111114, 0x6a1f5e, 0xe9e2d4, 0x0e6a8a, 0xb5532a], SUIT = [0x16171c, 0x23283a, 0x3a3d45, 0x0e0e12, 0x2f2620];
  const GP = [[-8.5, -4.6], [-7.6, -5.0], [-3.6, -4.6], [-2.8, -5.3], [-9.8, -1.2], [-10.4, -2.1], [0.6, -6.6], [1.5, -7.0], [10.5, 5.5], [9.7, 6.1], [2.5, 4.6], [3.3, 5.2], [11.0, -5.5], [9.8, -6.9], [-5.2, -6.4], [-4.5, -7.0]];
  const guests = GP.map((p, i) => {
    const fem = i % 2 === 0, q = GP[i ^ 1];
    const c = makeChar(fem
      ? { female: true, outfit: 'gown', skin: SK[(gr() * 6) | 0], hair: HR[(gr() * 6) | 0], hairStyle: ['long', 'bun', 'bob'][i / 2 % 3 | 0], cloth: GOWN[(i / 2) % GOWN.length | 0], hem: 0.3 + gr() * 0.08, staticSkirt: true, staticFace: true, glass: gr() < 0.7, glassMat: gM, baseSmile: 0.2 + gr() * 0.5, scale: 0.93 + gr() * 0.06, seed: 10 + i, lip: 0xb03040 }
      : { outfit: 'suit', skin: SK[(gr() * 6) | 0], hair: HR[(gr() * 6) | 0], hairStyle: ['short', 'quiff', 'bald', 'short'][(gr() * 4) | 0], cloth: SUIT[(gr() * 5) | 0], bow: gr() < 0.5 ? 0x0c0d14 : undefined, tie: gr() < 0.4 ? 0x2a3a6a : undefined, staticFace: true, glass: gr() < 0.7, glassMat: gM, baseSmile: 0.1 + gr() * 0.5, scale: 0.97 + gr() * 0.08, seed: 10 + i });
    c.gp = { x: p[0], z: p[1], ry: Math.atan2(q[0] - p[0], q[1] - p[1]) + (gr() - 0.5) * 0.4 };
    // bake the posed guest into one vertex-coloured mesh (one draw call instead of ~45)
    c.set({ t: i * 1.7, x: 0, z: 0, ry: 0, headYaw: (gr() - 0.5) * 0.5, R: c.o.glass ? { sx: -0.3 - gr() * 0.25, ex: -1.6 - gr() * 0.3, sz: 0.05 } : null, lid: 0.1, browUp: 0.3 });
    const geos = [], inv = new THREE.Matrix4().copy(c.root.matrixWorld).invert(), keep = c.glassPivot;
    c.root.traverse((o) => { if (!o.isMesh) return; let q = o; while (q) { if (q === keep) return; q = q.parent; }
      let g = o.geometry.clone(); if (g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); if (!g.attributes.normal) g.computeVertexNormals();
      const col = o.material.color, n = g.attributes.position.count, ca = new Float32Array(n * 3); for (let k = 0; k < n; k++) ca.set([col.r, col.g, col.b], k * 3); g.setAttribute('color', new THREE.BufferAttribute(ca, 3)); geos.push(g); });
    const baked = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide })); baked.castShadow = true;
    const holder = new THREE.Group(); holder.add(baked);
    if (keep) { const gp = new THREE.Group(); keep.updateWorldMatrix(true, false); gp.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, keep.matrixWorld)); gp.add(c.flute.g); holder.add(gp); }
    holder.scale.setScalar(c.o.scale || 1); c.holder = holder; scene.add(holder); return c;
  });

  // ---------- per-frame update ----------
  const v3 = new THREE.Vector3(), v3b = new THREE.Vector3();
  const HOLD = { sx: -0.35, ex: -1.75, sz: 0.05 };
  const aim = (c, p, tx, ty, tz) => { // head yaw/pitch (local) to look at a world point
    const dx = tx - p.x, dz = tz - p.z; let yaw = Math.atan2(dx, dz) - p.ry; while (yaw > PI) yaw -= 2 * PI; while (yaw < -PI) yaw += 2 * PI;
    const pitch = -Math.atan2(ty - 1.68, Math.hypot(dx, dz));
    return [clamp(yaw, -1.2, 1.2), clamp(pitch, -0.5, 0.6)];
  };
  const VPATH = [[0, -11.3, 1.1], [C.walkIn0, -11.3, 1.1], [C.walkIn1, -2, 1.0], [23.99, -2, 1.0], [24.0, 3.3, -3.7, 'jump'], [C.approach1, VP[0], VP[1]], [64.05, VP[0], VP[1]], [65.0, VP2[0], VP2[1]]];
  const vry = (t) => K(t, [[0, PI / 2], [11.0, PI / 2], [12.4, 2.15], [23.99, 2.15], [24.0, 1.144, 'step'], [53.0, 1.144], [54.5, 0.95], [64.0, 0.95], [64.9, 1.31], [77.0, 1.31], [78.3, 0.05]]);
  const APATH = [[0, AP[0], AP[1]], [76.6, AP[0], AP[1]], [79.6, 9.6, -5.4]];
  const ary = (t) => K(t, [[0, -1.05], [24.6, -1.05], [26.2, -1.998], [50.3, -1.998], [51.3, 0.75], [52.4, 0.75], [53.6, -0.55], [64.3, -0.55], [65.8, 0.35], [76.4, 0.35], [77.3, 2.2]]);
  const LPATH = [[0, 11.2, 2.4], [C.lenaIn0, 11.2, 2.4], [C.lenaIn1, LP[0], LP[1]], [C.lenaOut0, LP[0], LP[1]], [C.lenaOut1 + 0.6, 12.4, 3.2]];
  const lry = (t) => K(t, [[0, -2.31], [52.9, -2.31], [53.7, -1.75], [64.6, -1.75], [65.4, -1.83], [C.lenaOut0 - 0.1, -1.83], [C.lenaOut0 + 0.7, 0.87]]);

  S.update = (t, shot) => {
    const id = shot.id;
    // --- Valentina ---
    const vp = path(t, VPATH), vr = vry(t), vp0 = path(t - 0.3, VPATH), vr0 = vry(t - 0.25);
    const vwa = clamp(vp.v / 0.7);
    let wx = (vp0.x - vp.x) * 0.5, wz = (vp0.z - vp.z) * 0.5; if (Math.hypot(wx, wz) > 1) wx = wz = 0;
    const cs = Math.cos(vr), sn = Math.sin(vr);
    const tv = talk('V', t);
    const frozen = t > 43.05 && t < 50;
    let look = [0, 0], hy = 0, hp = 0;
    const A_H = [AP[0], 1.72, AP[1]];
    const vatt = K(t, [[0, [-2, 1.6, 1]], [11, [3, 1.6, -3]], [12.2, [1.5, 1.7, -4.0]], [13.2, [4.1, 1.7, -5.2]], [13.9, [...A_H]], [35.4, [...A_H]], [36.2, [6.3, 1.25, -2.35]], [42.6, [6.3, 1.25, -2.35]], [43.3, [...A_H]], [50.6, [...A_H]], [51.8, [9, 1.65, 0.4]], [53.4, [LP[0], 1.68, LP[1]]], [56.4, [...A_H]], [57.2, [LP[0], 1.68, LP[1]]], [73.6, [LP[0], 1.68, LP[1]]], [75.4, [10.5, 1.6, 1.2]], [76.8, [9.5, 1.5, -1.9]], [77.6, [VP2[0] - 0.17, 1.5, VP2[1] + 0.4]], [79.7, [VP2[0] - 0.17, 1.5, VP2[1] + 0.4]], [80.1, [VP2[0] + 0.2, 1.2, VP2[1] + 0.35]], [82.2, [VP2[0] + 0.2, 1.2, VP2[1] + 0.35]], [82.9, [VP2[0], 1.72, VP2[1] + 4]], [90, [VP2[0] + 1, 2.4, VP2[1] + 12]]]);
    [hy, hp] = aim(V, { x: vp.x, z: vp.z, ry: vr }, vatt[0], vatt[1], vatt[2]);
    if (t < 11.4) { hy = 0.25 * Math.sin(t * 0.9); hp = -0.04; }
    look = [clamp(hy * 0.9, -1, 1) * (id === 'vscan' ? 1.4 : 0.6), -hp * 1.2];
    if (id === 'vscan') look[0] = K(t, [[12, -0.9], [12.7, -0.9], [13.1, 0.1], [13.6, 0.1], [13.95, 1.0]]);
    if (id === 'eyes') look = [0, 0.1];
    const vsmile = K(t, [[0, 0.35], [12, 0.3], [13.9, 0.25], [14.1, 0.6], [21, 0.6], [22.5, 0.75], [24, 0.55], [37, 0.65], [38, 0.8], [43.0, 0.85], [44.0, 0.8], [44.6, 0.3], [46.2, 0.2], [47.7, 0.62], [50, 0.62], [52, 0.25], [56, 0.15], [61.4, 0.1], [62.3, -0.15], [63.5, -0.1], [64.3, 0.95], [69.4, 0.95], [70.6, 0.75], [72.2, 0.4], [73.2, -0.15], [77.5, -0.3], [79.5, -0.15], [81.8, -0.05], [82.8, 0.4], [90, 0.45]]);
    const vlid = K(t, [[0, 0.16], [12, 0.12], [14, 0.08], [21, 0.18], [24, 0.18], [36, 0.2], [37, -0.05], [42.9, -0.1], [43.1, -0.35], [47.5, -0.35], [50, -0.3], [52, 0.05], [60, 0.0], [61.6, -0.2], [62.3, -0.4], [64, -0.3], [64.4, 0.1], [69.5, 0.1], [73.2, -0.25], [77, -0.1], [78, 0.18], [79.8, 0.16], [80.2, 0.1], [82.3, 0.0], [90, 0.05]]);
    const vbrow = K(t, [[0, 0.2], [12, 0.5], [21, 0.4], [22, 0.9], [24, 0.3], [37, 0.7], [43.0, 0.7], [43.2, 1.2], [50, 1.1], [52, 0.5], [54.2, 0.7], [56.8, 0.9], [60.1, 1.1], [62.2, 1.5], [64, 1.3], [64.4, 0.8], [69.5, 0.9], [73.3, 1.2], [77, 0.9], [78, 0.1], [80, -0.2], [82.3, 0.3], [90, 0.4]]);
    const vtilt = K(t, [[0, 0.15], [43, 0.1], [43.4, -0.5], [50, -0.6], [52, 0], [72, 0], [73.4, -0.7], [77.5, -0.6], [79, -0.2], [80, 0.45], [82.2, 0.4], [82.8, 0.1], [90, 0]]);
    let vopen = tv * 0.85 + K(t, [[0, 0], [43.0, 0], [43.2, 0.12], [44, 0.1], [47.6, 0.16], [50, 0.16], [51, 0], [61.9, 0], [62.4, 0.75], [63.9, 0.7], [64.2, 0], [73.2, 0], [73.7, 0.45], [74.6, 0.2], [75.2, 0.5], [76.2, 0.25], [76.8, 0.4], [77.6, 0.05], [90, 0]]);
    let vl = vlid + blink(t, 1) * (frozen ? 0 : 1) * (1 - Math.min(1, vlid));
    if (t > 48.6 && t < 49.4) vl = Math.max(vl, Math.abs(Math.sin((t - 48.6) / 0.8 * PI * 2)) > 0.6 ? 1 : 0);
    if (t > 74 && t < 76) vl = Math.max(vl, Math.sin((t - 74) * PI * 2.2) > 0.75 ? 1 : 0);
    const twitch = t > 43.5 && t < 44.0 ? 0.55 * Math.abs(Math.sin((t - 43.5) * 40)) : 0;
    // arms
    const raise = K(t, [[0, 0], [21.6, 0], [22.4, 1], [23.8, 1], [24.4, 0], [77.0, 0], [78.0, 2], [79.5, 2], [80.3, 0]]);
    const pourT = K(t, [[0, 0], [47.7, 0], [48.3, 0.9, 'in'], [49.5, 1.75], [50.6, 1.75], [52, 1.2], [64, 1.2], [64.8, 0.25], [77, 0.1], [78, 0]]);
    const Rv = { sx: HOLD.sx - 0.3 * Math.min(1, raise) - 0.6 * Math.max(0, raise - 1) + (frozen ? 0 : 0.03 * Math.sin(t * 1.3)), ex: HOLD.ex + 0.1 * Math.min(raise, 1) + 0.75 * Math.max(0, raise - 1), sz: 0.05 + 0.1 * Math.max(0, raise - 1), sy: 0 };
    const ph = K(t, [[0, 0], [79.3, 0], [79.9, 1], [82.5, 1], [83.3, 0]]);
    const Lv = ph > 0 ? { sx: lerp(0.04, -0.25, ph), ex: lerp(-0.15, -1.2, ph), sz: 0, sy: 0 } : (t > 64.3 && t < 69.4 ? { sx: -0.5 + 0.1 * Math.sin(t * 4), ex: -1.1 + 0.25 * Math.sin(t * 5.3), sz: 0.45 } : null);
    phone.visible = t >= 79.88 && ph > 0.05;
    const vlean = K(t, [[0, 0.02], [36, 0.02], [37, 0.3], [42.8, 0.3], [43.4, 0.0], [47.6, -0.04], [64, 0], [65, 0.12], [69.5, 0.12], [73.4, -0.03], [90, 0]]);
    V.set({ t, x: vp.x, z: vp.z, ry: vr, walk: vp.d * PI / 0.56, walkAmt: vwa, lean: vlean, headYaw: hy, headPitch: hp + (t > 36.5 && t < 43 ? 0.1 : 0), headRoll: K(t, [[0, 0.03], [21, 0.03], [22, 0.12], [24, 0.03], [32.5, 0.03], [33.5, -0.1], [36, -0.08], [37, 0], [44.2, 0], [44.6, 0.12], [46, 0.08], [47.6, 0], [64.4, 0], [65, -0.1], [69.4, -0.08], [73.4, 0], [77.5, 0.08], [90, 0.04]]),
      R: Rv, L: Lv, lookX: look[0], lookY: look[1], lid: vl, lidL: vl + twitch, browUp: vbrow, browUpL: id === 'vwhisper' || id === 'vscan' ? vbrow + 0.6 : null, browTilt: vtilt, smile: vsmile, open: clamp(vopen), glassTilt: pourT,
      skx: wx * cs - wz * sn, skz: wx * sn + wz * cs - vwa * 0.1, sktw: clamp((vr0 - vr) * 1.2, -1.2, 1.2), move: vwa, breath: frozen ? 0 : 1 });
    const vfill = K(t, [[0, 0.72], [48.0, 0.72], [49.7, 0.1]]);
    V.flute.update(vfill); V.flute.bubbles(t, vfill);
    // pour particles
    { const pp = pourGeo.attributes.position; const on = t > 48.15 && t < 49.75;
      v3.set(0, 0.268, 0.027).applyMatrix4(V.flute.g.matrixWorld); v3b.set(0, 0, 1).transformDirection(V.root.matrixWorld);
      for (let i = 0; i < 60; i++) { const tau = ((t - 48.15) * 1.6 + i / 60) % 1 * 0.55; const born = t - tau; const ok = on && born > 48.15; pp.setXYZ(i, v3.x + v3b.x * 0.25 * tau + 0.006 * Math.sin(i * 7.1), ok ? Math.max(0.01, v3.y - 4.9 * tau * tau) : -50, v3.z + v3b.z * 0.25 * tau + 0.006 * Math.cos(i * 5.3)); }
      pp.needsUpdate = true; }

    // --- Adrian ---
    const ap = path(t, APATH), ar = ary(t), ta = talk('A', t);
    const aatt = K(t, [[0, [2, 1.6, -7]], [18, [2, 1.6, -7]], [19.5, [1, 1.6, -3.5]], [24.4, [1, 1.6, -3.5]], [25.4, [VP[0], 1.66, VP[1]]], [35.8, [VP[0], 1.66, VP[1]]], [36.8, [6.3, 1.3, -2.35]], [38.4, [VP[0], 1.66, VP[1]]], [50.2, [VP[0], 1.66, VP[1]]], [50.9, [10, 1.65, 1.2]], [52.5, [8.6, 1.66, 0]], [53.6, [VP[0], 1.66, VP[1]]], [55.4, [LP[0], 1.66, LP[1]]], [56.3, [VP[0], 1.66, VP[1]]], [57.6, [LP[0], 1.66, LP[1]]], [58.3, [VP[0], 1.66, VP[1]]], [61.3, [LP[0], 1.66, LP[1]]], [64.5, [VP2[0], 1.66, VP2[1]]], [70, [LP[0], 1.66, LP[1]]], [73.2, [VP2[0], 1.66, VP2[1]]], [73.9, [10, 1.6, 1]], [75, [VP2[0], 1.66, VP2[1]]], [76.5, [VP2[0], 1.66, VP2[1]]], [77.5, [10, 1.6, -7]]]);
    let [ahy, ahp] = aim(A, { x: ap.x, z: ap.z, ry: ar }, aatt[0], aatt[1], aatt[2]);
    const showW = K(t, [[0, 0], [35.9, 0], [36.8, 1], [43.6, 1], [44.4, 0]]);
    const tug = K(t, [[0, 0], [45.9, 0], [46.4, 1], [47.4, 1], [48.0, 0]]);
    const wave = K(t, [[0, 0], [50.5, 0], [51.0, 1], [52.2, 1], [52.8, 0]]);
    const pres = K(t, [[0, 0], [52.8, 0], [53.4, 1], [55.3, 1], [55.9, 0.3], [56.4, 1], [57.4, 0.4], [58.4, 0.2], [60.4, 0.2], [61.2, 1], [62.6, 1], [63.6, 0]]);
    let La = null;
    if (showW > 0) La = { sx: lerp(0.04, -0.5, showW), ex: lerp(-0.15, -1.5, showW), sy: lerp(0, -0.55, showW), ey: lerp(0, -0.85, showW), sz: 0 };
    if (tug > 0) La = { sx: lerp(0.04, -0.55, tug), ex: lerp(-0.15, -2.25, tug), sy: lerp(0, -0.5, tug), sz: 0.05 * tug, ey: 0 };
    if (wave > 0) La = { sx: lerp(0.04, -2.5, wave), ex: -0.35 * wave, ez: 0.45 * wave * Math.sin(t * 11), sz: 0.25 * wave };
    if (pres > 0 && wave <= 0) La = { sx: lerp(0.04, -0.75, pres), ex: lerp(-0.15, -0.8, pres), sz: lerp(0, 0.5, pres), sy: 0.4 * pres, ey: 1.2 * pres };
    if (t > 58.2 && t < 61.1) { const tg = K(t, [[58.2, 0], [58.8, 0], [59.5, 1], [60.6, 1], [61.1, 0]]); if (tg > 0) La = { sx: lerp(La ? La.sx : 0.04, -0.55, tg), ex: lerp(La ? La.ex : -0.15, -2.25, tg), sy: -0.5 * tg, sz: lerp(La ? La.sz : 0, 0.05, tg), ey: lerp(La ? La.ey || 0 : 0, 0, tg) }; }
    const sip = K(t, [[0, 0], [74.2, 0], [74.9, 1], [75.7, 1], [76.4, 0]]);
    const Ra = { sx: -0.3 - 0.55 * sip, ex: -1.6 - 0.72 * sip, sz: 0.05 };
    const awa = clamp(ap.v / 0.7);
    A.set({ t, x: ap.x, z: ap.z, ry: ar, walk: ap.d * PI / 0.62, walkAmt: awa, headYaw: ahy, headPitch: ahp - 0.15 * sip, R: awa > 0.05 ? { sx: -0.3, ex: -1.6, sz: 0.05 } : Ra, L: La,
      lookX: clamp(ahy * 0.6, -1, 1), lookY: -ahp, lid: 0.05 + blink(t, 2, 3.9) + 0.3 * sip, browUp: K(t, [[0, 0.3], [30.4, 0.3], [30.8, 0.9], [32, 0.4], [40.8, 0.5], [41.5, 0.9], [47.9, 0.6], [74, 0.6], [90, 0.4]]) + ta * 0.25,
      smile: K(t, [[0, 0.4], [25, 0.4], [26.5, 0.65], [40.8, 0.65], [41.2, 0.95], [50, 0.9], [73, 0.6], [73.6, 0.95], [77, 0.9]]), open: clamp(ta * 0.8 - sip * 0.2), glassTilt: -0.75 * sip, headRoll: 0.05 * Math.sin(t * 0.7) + 0.08 * tug });
    const afill = K(t, [[0, 0.62], [75, 0.62], [75.8, 0.45]]);
    A.flute.update(afill); A.flute.bubbles(t, afill);
    const sec = t * 1.0 + 20; S.hands[0].rotation.y = -(10.15 / 12) * 2 * PI; S.hands[1].rotation.y = -(9.5 / 60) * 2 * PI - sec * 0.0017; S.hands[2].rotation.y = -Math.floor(sec * 2) / 2 / 60 * 2 * PI * 6;

    // --- Lena ---
    const lp = path(t, LPATH), lr = lry(t), tl = talk('L', t), lwa = clamp(lp.v / 0.7);
    L.root.visible = t > C.lenaIn0 - 0.2 && t < C.lenaOut1 + 0.5;
    const latt = K(t, [[0, [AP[0], 1.7, AP[1]]], [53.6, [AP[0], 1.7, AP[1]]], [55.5, [VP[0], 1.66, VP[1]]], [64.6, [VP[0], 1.66, VP[1]]], [65.2, [VP2[0], 1.66, VP2[1]]], [73.3, [VP2[0], 1.66, VP2[1]]], [74, [12.4, 1.6, 3.2]]]);
    const [lhy, lhp] = aim(L, { x: lp.x, z: lp.z, ry: lr }, latt[0], latt[1], latt[2]);
    L.set({ t, x: lp.x, z: lp.z, ry: lr, walk: lp.d * PI / 0.6, walkAmt: lwa, headYaw: lhy, headPitch: lhp, headRoll: K(t, [[0, 0], [70.2, 0], [71.2, 0.1], [73.2, 0.06], [73.6, 0]]),
      L: { sx: -0.45, ex: -1.75, sz: -0.1, sy: -0.4 }, R: lwa > 0.05 ? null : { sx: 0.04, ex: -0.2 - 0.9 * K(t, [[0, 0], [70.9, 0], [71.5, 1], [72.9, 1], [73.4, 0]]), sz: 0.05, ey: 0 },
      lookX: clamp(lhy * 0.6, -1, 1), lookY: -lhp, lid: 0.22 + blink(t, 3, 4.3) * 0.8, browUp: K(t, [[0, 0.2], [65.6, 0.2], [67, 0.9], [69.6, 0.6], [71.2, 1.1], [73.2, 0.7], [74, 0.2]]), browUpL: K(t, [[0, 0.2], [70, 0.2], [71.2, 0.2], [72.6, 0.5], [74, 0.2]]),
      smile: K(t, [[0, 0.2], [53, 0.3], [65.5, 0.25], [70, 0.3], [72.8, 0.45], [73.3, 0.75], [77, 0.55]]), open: clamp(tl * 0.8) });

    // --- men + guests ---
    const g1 = { sx: -0.3, ex: -1.6, sz: 0.05 };
    M1.set({ t, x: 1.5, z: -4.0, ry: -0.75 + 0.05 * Math.sin(t * 0.4), headYaw: 0.2 * Math.sin(t * 0.5), R: g1, lid: 0.25 + blink(t, 4), browUp: -0.2, browTilt: 0.3, smile: 0.05, lookX: 0.2 * Math.sin(t * 0.5) });
    M2.set({ t, x: 4.1, z: -5.2, ry: -0.6 + 0.05 * Math.sin(t * 0.33 + 1), headYaw: 0.25 * Math.sin(t * 0.45 + 2), R: { sx: -0.3 - 0.4 * ss(Math.sin(t * 0.6) * 2 - 1), ex: -1.6 - 0.5 * ss(Math.sin(t * 0.6) * 2 - 1), sz: 0.05 }, lid: 0.1 + blink(t, 5), browUp: 0.4, smile: 0.4 });
    guests.forEach((c) => { const s = c.o.seed; c.holder.position.set(c.gp.x, 0, c.gp.z); c.holder.rotation.set(0.015 * Math.sin(t * 0.7 + s), c.gp.ry + 0.1 * Math.sin(t * 0.35 + s), 0.012 * Math.sin(t * 0.9 + s * 2)); });

    // camera-mounted foreground flute
    const fg = id === 'orbit';
    camFl.g.visible = fg; if (fg) camFl.bubbles(t, 0.92);

    // lights
    const dim = K(t, [[0, 1], [C.dim, 1], [C.dim + 1.5, 0.28], [C.pull + 0.3, 0.28], [C.pull + 3, 0.7]]);
    S.dim = dim;
    W.hemi.intensity = 0.42 * (0.55 + 0.45 * dim);
    W.key.intensity = 1.2 * dim; W.pointLights.forEach((p) => (p.intensity = 20 * dim)); W.bulbMat.emissiveIntensity = 5 * (0.15 + 0.85 * dim); W.chGlow.forEach((g) => (g.material.opacity = 0.5 * dim));
    const spI = 16 * K(t, [[0, 0], [C.dim + 0.6, 0], [C.dim + 1.6, 1], [C.pull + 1.5, 1], [C.pull + 3.5, 0.3]]);
    W.spot.intensity = spI; W.spot.visible = spI > 0; W.spot.position.set(VP2[0] + 1.2, 3.6, VP2[1] + 4.2); W.spot.target.position.set(VP2[0], 1.3, VP2[1]);
    W.beacon.material.opacity = 0.5 + 0.5 * Math.sin(t * 3);
    // eye sparkle
    const spk = K(t, [[0, 0], [C.sparkle - 0.1, 0], [C.sparkle + 0.15, 1], [90, 1]]);
    V.eyes.forEach((e) => { e.spark.visible = spk > 0; e.spark.scale.setScalar(0.6 * spk * (1 + 0.25 * Math.sin(t * 9))); });
    // glass reflection patch
    patch.material.opacity = K(t, [[0, 0], [77.9, 0], [78.6, 0.92], [79.9, 0.92], [80.2, 0]]);
    if (t > 79 && t < 84) drawPhone(t);
  };

  // extra render passes before the main one
  S.pre = (t, cam) => {
    if (t > 77.5 && t < 80.1) {
      V.flute.g.updateWorldMatrix(true, false);
      v3.set(0, 0.2, 0).applyMatrix4(V.flute.g.matrixWorld);
      faceCam.position.copy(v3); faceCam.lookAt(V.headPos.x, V.headPos.y - 0.01, V.headPos.z); faceCam.updateMatrixWorld();
      // turn the patch toward the film camera
      v3b.copy(cam.position); V.flute.g.worldToLocal(v3b); patch.rotation.y = Math.atan2(v3b.x, v3b.z);
      const vis = [V.flute.g.visible, W.reflector.visible]; V.flute.g.visible = false; W.reflector.visible = false; V.flute.cap.visible = false;
      renderer.setRenderTarget(faceRT); renderer.clear(); renderer.render(scene, faceCam); renderer.setRenderTarget(null);
      V.flute.g.visible = vis[0]; W.reflector.visible = vis[1]; V.flute.cap.visible = true;
    }
  };

  // ---------- shots ----------
  const hp = (c, dy = 0) => [c.headPos.x, c.headPos.y + dy, c.headPos.z];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const shot = (id, t0, cam, o = {}) => ({ id, t0, cam, ...o });
  S.shots = [
    shot('ext', 0, (t) => { const u = EASE.s(clamp(t / 4.7)), e = u * u * (3 - 2 * u) * 0.5 + u * 0.5; return { pos: [lerp(-80, -3, e), lerp(120, 5.5, e), lerp(600, 40, e)], look: [lerp(25, 0, e), lerp(170, 2.6, e), lerp(-100, 0, e)], fov: 42, dof: 0, focus: 50 }; }),
    shot('track', C.interior, (t) => { const u = clamp((t - 4.5) / 7.5), vx = V.root.position.x; return { pos: [vx + 1.6 + 1.2 * (1 - ss(u * 2)), lerp(2.1, 1.42, ss(u * 1.6)), 7.0 - 1.9 * ss(u)], look: [vx + 0.7, 1.22, 1.0], fov: lerp(48, 33, ss(u * 1.5)), focus: dist([vx + 1.6, 1.4, 6.6], [vx, 1.3, 1]), dof: 22 }; }, { in: 0.5 }),
    shot('vscan', 12, (t) => { const h = hp(V); return { pos: [h[0] + 1.5, h[1] + 0.0, h[2] - 0.85 + 0.05 * (t - 12)], look: [h[0], h[1] - 0.06, h[2]], fov: 27, focus: 1.72, dof: 26 }; }),
    shot('pov', 14.2, (t) => { const m1 = hp(M1, 0.12), m2 = hp(M2, 0.12), a = hp(A, 0.12); const look = K(t, [[14.2, m1], [15.9, m1], [16.3, m2, 'out'], [17.9, m2], [18.3, a, 'out'], [21, a]]); const pos = [-1.4, 1.62, 0.55]; return { pos, look, fov: K(t, [[14.2, 17.5], [15.9, 17], [16.3, 14, 'out'], [17.9, 13.5], [18.3, 12.5, 'out'], [19.8, 12], [21, 10]]), focus: dist(pos, look), dof: 30 }; }),
    shot('vwhisper', 21, (t) => { const h = hp(V), u = (t - 21) / 3; return { pos: [h[0] + 1.4 - 0.15 * u, h[1], h[2] - 0.45 - 0.1 * u], look: [h[0], h[1] - 0.07, h[2]], fov: 26, focus: 1.45, dof: 26 }; }),
    shot('orbit', 24, (t) => { const a = K(t, [[24, 0.3], [30.2, 1.22]]), r = K(t, [[24, 4.9], [30.2, 3.1]]); const pos = [6.0 + r * (UX * Math.cos(a) + NX * Math.sin(a)), 1.42, -2.45 + r * (UZ * Math.cos(a) + NZ * Math.sin(a))]; const h = hp(V); return { pos, look: [lerp(h[0], 6.0, 0.45), 1.36, lerp(h[2], -2.45, 0.45)], fov: 36, focus: dist(pos, h), dof: 26 }; }, { lightT: 29.5 }),
    shot('adr1', 30.2, (t) => { const h = hp(A); const pos = [VP[0] - UX * 0.6 + NX * 0.95, 1.62, VP[1] - UZ * 0.6 + NZ * 0.95]; return { pos, look: [h[0] - UX * 0.25, h[1] - 0.04, h[2] - UZ * 0.25], fov: 27 - 0.4 * (t - 30.2), focus: dist(pos, h), dof: 26 }; }),
    shot('vflirt', 32.6, (t) => { const h = hp(V); const pos = [AP[0] + UX * 0.55 + NX * 0.55, 1.6, AP[1] + UZ * 0.55 + NZ * 0.55]; return { pos, look: [h[0] + UX * 0.15, h[1] - 0.05, h[2] + UZ * 0.15], fov: 27 - 0.5 * (t - 32.6), focus: dist(pos, h), dof: 26 }; }),
    shot('watch', 37, (t) => { S.watchCase.updateWorldMatrix(true, false); const w = new THREE.Vector3().setFromMatrixPosition(S.watchCase.matrixWorld), n = new THREE.Vector3(0, 1, 0).transformDirection(S.watchCase.matrixWorld); const u = ss((t - 38.4) / 1.5), h = hp(V); const d = 0.27; const p0 = [w.x + n.x * d, w.y + n.y * d, w.z + n.z * d], p1 = [w.x + NX * 0.62 + UX * 0.36, 1.22, w.z + NZ * 0.62 + UZ * 0.36]; const pos = p0.map((v, i) => lerp(v, p1[i], u)); const tgt = [lerp(w.x, h[0], 0.55), lerp(w.y, h[1], 0.55), lerp(w.z, h[2], 0.55)]; const look = [lerp(w.x, tgt[0], u), lerp(w.y, tgt[1], u), lerp(w.z, tgt[2], u)]; return { pos, look, fov: lerp(34, 36, u), focus: lerp(d, dist(pos, h), ss((t - 38.9) / 1.0)), dof: 18 }; }),
    shot('adr2', 40.6, (t) => { const h = hp(A); const pos = [VP[0] - UX * 0.45 + NX * 0.95, 1.6, VP[1] - UZ * 0.45 + NZ * 0.95]; return { pos, look: [h[0] - UX * 0.2, h[1] - 0.08, h[2] - UZ * 0.2], fov: 25, focus: dist(pos, h), dof: 26 }; }),
    shot('vsnap', C.snap, (t) => { const h = hp(V); const pos = [AP[0] + UX * 0.5 + NX * 0.5, 1.6, AP[1] + UZ * 0.5 + NZ * 0.5]; return { pos, look: [h[0], h[1] - 0.02, h[2]], fov: K(t, [[43.2, 38], [43.5, 15.5, 'out'], [45.8, 14.5]]), focus: dist(pos, h), dof: 26 }; }),
    shot('adr3', 45.8, (t) => { const h = hp(A); const pos = [VP[0] - UX * 0.6 + NX * 0.95, 1.58, VP[1] - UZ * 0.6 + NZ * 0.95]; return { pos, look: [h[0] - UX * 0.25, h[1] - 0.14, h[2] - UZ * 0.25], fov: 29, focus: dist(pos, h), dof: 26 }; }),
    shot('vfrozen', 47.6, (t) => { const h = hp(V); const pos = [AP[0] + UX * 0.25 + NX * 0.8, 1.45, AP[1] + UZ * 0.25 + NZ * 0.8]; return { pos, look: [h[0] + NX * 0.16, h[1] - 0.17, h[2] + NZ * 0.16], fov: 27 - 0.6 * (t - 47.6), focus: dist(pos, h), dof: 22 }; }),
    shot('lenaIn', 50, (t) => { const pos = [6.3 + 0.1 * (t - 50), 1.62, -5.3]; const l = hp(L); return { pos, look: [lerp(7.6, l[0], 0.4), 1.4, lerp(-0.8, l[2], 0.4)], fov: 40, focus: dist(pos, l), dof: 14 }; }),
    shot('three', 52.5, (t) => { const u = (t - 52.5) / 10.7; const pos = [3.0 + 0.5 * u, 1.5, -0.8 - 0.15 * u]; return { pos, look: [6.5, 1.56, -1.9], fov: 36 - 2 * u, focus: 3.9, dof: 12 }; }),
    shot('vjaw', 63.2, (t) => { const h = hp(V); const f = [Math.sin(0.4), Math.cos(0.4)]; return { pos: [h[0] + 0.85, h[1] + 0.0, h[2] + 0.75], look: [h[0], h[1] - 0.02, h[2]], fov: 24 - 3 * (t - 63.2), focus: 1.13, dof: 26 }; }),
    shot('pivot', 64, (t) => { const b = K(t, [[64, 0], [C.orbit0, 0.04], [C.orbit1, PI, 's'], [69.7, PI + 0.12]]); const r = K(t, [[64, 3.67], [C.orbit1, 3.67], [69.7, 2.7]]); const vx = -3.5 / 3.67, vz = 1.1 / 3.67; const pos = [6.5 + r * (vx * Math.cos(b) + vz * Math.sin(b)), 1.52, -1.9 + r * (vz * Math.cos(b) - vx * Math.sin(b))]; const h = hp(V); const k = ss((t - 65) / 1.2); return { pos, look: [lerp(6.5, h[0], k * 0.8), lerp(1.5, h[1] - 0.04, k), lerp(-1.9, h[2], k * 0.8)], fov: K(t, [[64, 34.5], [C.orbit1, 34], [69.7, 30]]), focus: dist(pos, h), dof: K(t, [[64, 10], [66, 20]]) }; }, { lightT: 68 }),
    shot('lenaCU', 69.7, (t) => { const h = hp(L), v = hp(V); const pos = [v[0] - 0.61, 1.63, v[2] + 0.56]; return { pos, look: [h[0] - 0.12, h[1] - 0.03, h[2] - 0.05], fov: 24 - 0.5 * (t - 69.7), focus: dist(pos, h), dof: 26 }; }),
    shot('exit', 73.3, (t) => { const h = hp(V), u = ss((t - 73.3) / 3.7); const pos = [9.6 - 0.9 * u, 1.5, -2.0 + 0.25 * u]; return { pos, look: [h[0], h[1] - 0.12 + 0.08 * u, h[2] - 0.35 + 0.3 * u], fov: 36 - 9 * u, focus: dist(pos, h), dof: 20 }; }),
    shot('glass', 77, (t) => { V.flute.g.updateWorldMatrix(true, false); const g = new THREE.Vector3(0, 0.2, 0).applyMatrix4(V.flute.g.matrixWorld); const u = ss((t - 77.2) / 1.6), ry = V.root.rotation.y, fx = Math.sin(ry), fz = Math.cos(ry), h = hp(V); const p0 = [VP2[0] - 0.5, 1.5, VP2[1] + 1.9], p1 = [g.x + fx * 0.36 - fz * 0.05, g.y + 0.012, g.z + fz * 0.36 + fx * 0.05]; const d = 0.36 - 0.03 * clamp((t - 78.8)); return { pos: p0.map((v, i) => lerp(v, p1[i], u)), look: [lerp(h[0], g.x, u), lerp(h[1] - 0.1, g.y, u), lerp(h[2], g.z, u)], fov: lerp(36, 31, u), focus: lerp(1.9, d, u), dof: 20 }; }, { in: 0.4 }),
    shot('phone', 79.9, (t) => { phone.updateWorldMatrix(true, false); const p = new THREE.Vector3().setFromMatrixPosition(phone.matrixWorld), n = new THREE.Vector3(0, 0, 1).transformDirection(phone.matrixWorld), up = new THREE.Vector3(0, 1, 0).transformDirection(phone.matrixWorld); const d = 0.33 - 0.015 * (t - 79.9); return { pos: [p.x + n.x * d, p.y + n.y * d, p.z + n.z * d], look: [p.x, p.y, p.z], up: [up.x, up.y, up.z], fov: 30, focus: d, dof: 14 }; }),
    shot('eyes', 82.3, (t) => { const h = hp(V); const d = 0.5 - 0.05 * (t - 82.3); return { pos: [h[0] + 0.02, h[1] + 0.012, h[2] + d], look: [h[0], h[1] + 0.012, h[2]], fov: 19, focus: d - 0.15, dof: 16 }; }),
    shot('pull', C.pull, (t) => { const h = hp(V), u = clamp((t - C.pull) / 5.6); const e = u * u * (3 - 2 * u); const d = 0.75 * Math.pow(640 / 0.75, Math.pow(e, 1.25)); const far = ss((d - 12) / 300); return { pos: [lerp(lerp(h[0], 7.5, clamp(d / 8)), -70, far), lerp(h[1], 115, ss((d - 9) / 500)), h[2] + d], look: [lerp(h[0], 25, far), lerp(h[1] - 0.02, 150, far), lerp(h[2], -100, far)], fov: lerp(30, 42, ss(d / 30)), focus: d, dof: d < 14 ? 16 : 0 }; }),
  ];
  S.shots.forEach((s, i) => (s.t1 = i < S.shots.length - 1 ? S.shots[i + 1].t0 : beats.duration));

  // ---------- 2D overlay ----------
  const GOLDS = ['#fff3c4', '#ffd76a', '#e8b23a', '#b8801e'];
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  function label(g, x, y, sc, caption, value, col, glow, a) {
    g.save(); g.translate(x, y); g.scale(sc, sc); g.globalAlpha = a;
    g.font = '800 62px Montserrat'; const w = Math.max(g.measureText(value).width + 70, 300);
    g.fillStyle = 'rgba(8,6,12,0.74)'; g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.roundRect(-w / 2, -150, w, 128, 18); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0, -22); g.lineTo(0, 30); g.stroke(); g.beginPath(); g.arc(0, 36, 6, 0, 7); g.fillStyle = col; g.fill();
    g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,0.75)'; g.font = '600 21px Montserrat'; g.letterSpacing = '5px'; g.fillText(caption, 2, -116); g.letterSpacing = '0px';
    g.font = '800 62px Montserrat'; g.shadowColor = glow; g.shadowBlur = glow ? 26 : 0; g.fillStyle = col; g.fillText(value, 0, -48); g.shadowBlur = 0;
    g.restore();
  }
  function ring(g, x, y, r, t, col, a, text) {
    g.save(); g.translate(x, y); g.globalAlpha = a; g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 18; g.lineWidth = 5;
    g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
    g.lineWidth = 3; g.setLineDash([26, 18]); g.lineDashOffset = -t * 60; g.beginPath(); g.arc(0, 0, r * 1.22, 0, 7); g.stroke(); g.setLineDash([]);
    g.lineWidth = 5; for (let i = 0; i < 4; i++) { g.rotate(PI / 2); g.beginPath(); g.moveTo(r * 0.78, 0); g.lineTo(r * 1.4, 0); g.stroke(); }
    g.rotate(t * 1.5); for (let i = 0; i < 4; i++) { g.rotate(PI / 2); g.beginPath(); g.arc(0, 0, r * 1.42, -0.25, 0.25); g.stroke(); }
    g.rotate(-t * 1.5); g.shadowBlur = 10;
    if (text) { g.font = '800 30px Montserrat'; g.letterSpacing = '6px'; g.textAlign = 'center'; const w = g.measureText(text).width + 36; g.fillStyle = 'rgba(8,6,12,0.78)'; g.shadowBlur = 0; g.beginPath(); g.roundRect(-w / 2, r * 1.55, w, 50, 10); g.fill(); g.fillStyle = col; g.fillText(text, 3, r * 1.55 + 36); }
    g.restore();
  }
  const ICONS = {
    hotel: (g) => { g.fillRect(-26, -34, 52, 68); g.clearRect(-8, 14, 16, 20); g.fillStyle = '#1a1206'; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) g.fillRect(-19 + c * 14, -27 + r * 11, 9, 6); g.fillRect(-7, 16, 14, 18); g.fillStyle = g.strokeStyle; g.fillRect(-34, 32, 68, 5); g.beginPath(); g.moveTo(0, -52); g.lineTo(5, -42); g.lineTo(-5, -42); g.fill(); g.fillRect(-1.5, -44, 3, 10); },
    yacht: (g) => { g.beginPath(); g.moveTo(-44, 6); g.lineTo(44, 6); g.lineTo(30, 26); g.lineTo(-34, 26); g.closePath(); g.fill(); g.beginPath(); g.moveTo(-24, 2); g.lineTo(16, 2); g.lineTo(6, -14); g.lineTo(-24, -14); g.closePath(); g.fill(); g.fillRect(-16, -28, 16, 12); g.fillRect(-4, -44, 3, 18); g.lineWidth = 4; g.beginPath(); for (let i = -44; i < 44; i += 22) { g.moveTo(i, 38); g.quadraticCurveTo(i + 5.5, 32, i + 11, 38); g.quadraticCurveTo(i + 16.5, 44, i + 22, 38); } g.stroke(); },
    tux: (g) => { g.beginPath(); g.moveTo(-34, -30); g.lineTo(-12, -40); g.lineTo(0, -8); g.lineTo(12, -40); g.lineTo(34, -30); g.lineTo(38, 40); g.lineTo(-38, 40); g.closePath(); g.fill(); g.fillStyle = '#1a1206'; g.beginPath(); g.moveTo(-12, -40); g.lineTo(0, 12); g.lineTo(12, -40); g.lineTo(0, -30); g.closePath(); g.fill(); g.beginPath(); g.moveTo(0, -28); g.lineTo(-13, -36); g.lineTo(-13, -20); g.closePath(); g.moveTo(0, -28); g.lineTo(13, -36); g.lineTo(13, -20); g.closePath(); g.fillStyle = g.strokeStyle; g.fill(); g.fillStyle = '#1a1206'; g.beginPath(); g.arc(0, 22, 3, 0, 7); g.arc(0, 34, 3, 0, 7); g.fill(); },
  };
  function icon(g, kind, x, y, sc, a, name, t) {
    g.save(); g.translate(x, y); g.scale(sc, sc); g.globalAlpha = a;
    g.shadowColor = '#ffb93a'; g.shadowBlur = 40; g.fillStyle = 'rgba(14,9,4,0.86)'; g.beginPath(); g.arc(0, 0, 78, 0, 7); g.fill();
    g.lineWidth = 5; g.strokeStyle = '#ffd76a'; g.stroke(); g.shadowBlur = 0; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 68, 0, 7); g.stroke();
    g.fillStyle = '#ffd76a'; g.strokeStyle = '#ffd76a'; g.shadowColor = '#ffb93a'; g.shadowBlur = 14 + 8 * Math.sin(t * 5);
    ICONS[kind](g); g.shadowBlur = 0;
    if (name) { g.font = '700 25px Montserrat'; g.letterSpacing = '4px'; g.textAlign = 'center'; const w = g.measureText(name).width + 30; g.fillStyle = 'rgba(8,6,12,0.7)'; g.beginPath(); g.roundRect(-w / 2, 92, w, 40, 8); g.fill(); g.fillStyle = '#fff3c4'; g.fillText(name, 2, 121); }
    g.restore();
  }
  function goldText(g, txt, x, y, font, a, blur = 30) {
    g.save(); g.globalAlpha = a; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    const m = g.measureText(txt), h = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) || 100;
    const gr = g.createLinearGradient(0, y - h / 2, 0, y + h / 2); gr.addColorStop(0, '#fff6cf'); gr.addColorStop(0.45, '#ffd35e'); gr.addColorStop(0.55, '#d79a26'); gr.addColorStop(1, '#fbe08a');
    g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,10,0,0.9)'; g.lineWidth = 10; g.strokeText(txt, x, y);
    g.shadowColor = '#ffae2a'; g.shadowBlur = blur; g.fillStyle = gr; g.fillText(txt, x, y); g.shadowBlur = blur / 3; g.fillText(txt, x, y);
    g.restore();
  }
  function star(g, x, y, r, a, rot = 0) { if (a <= 0 || r <= 0) return; g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = a; g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, 'rgba(255,240,190,1)'); gr.addColorStop(0.3, 'rgba(255,200,90,0.5)'); gr.addColorStop(1, 'rgba(255,180,60,0)'); g.fillStyle = gr; for (let i = 0; i < 2; i++) { g.rotate(PI / 2 * i); g.beginPath(); g.ellipse(0, 0, r, r * 0.09, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, 0, r * 0.09, r, 0, 0, 7); g.fill(); } g.beginPath(); g.arc(0, 0, r * 0.3, 0, 7); g.fill(); g.restore(); }

  // title particles (targets sampled from the rendered title text)
  const TITLE = 'THE GOLD DIGGER', TFONT = '900 150px Cinzel', TY = 455;
  const parts = [];
  { const c = document.createElement('canvas'); c.width = 1920; c.height = 400; const g = c.getContext('2d'); g.font = TFONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '6px'; g.fillStyle = '#fff'; g.fillText(TITLE, 963, 200);
    const d = g.getImageData(0, 0, 1920, 400).data, r = rng(99);
    for (let y = 2; y < 400; y += 5) for (let x = 2; x < 1920; x += 5) if (d[(y * 1920 + x) * 4 + 3] > 128) {
      const a = r() * PI * 2, rad = 700 + r() * 900;
      parts.push({ tx: x + (r() - 0.5) * 3, ty: y + TY - 200 + (r() - 0.5) * 3, sx: 960 + Math.cos(a) * rad * 1.3, sy: 540 + Math.sin(a) * rad, d: (x / 1920) * 0.7 + r() * 0.55, c: (r() * 4) | 0, s: 1.4 + r() * 2.2, k: (r() - 0.5) * 500, p: r() * 7 });
    } }

  S.overlay = (g, t, proj, shot) => {
    const id = shot.id;
    if (id === 'pov') {
      const men = [[M1, C.count1, 0.7, 'NET WORTH', (u) => '$' + fmt(250000 * u), '#c9ccd4', '', 1.25], [M2, C.count2, 0.8, 'NET WORTH', (u) => '$' + (3.2 * u).toFixed(1) + ' MILLION', '#ffffff', '', 1.45], [A, C.count3, 1.0, 'NET WORTH', (u) => '$' + fmt(850 * u) + ' MILLION', '#ffd76a', '#ffae2a', 1.75]];
      men.forEach(([c, t0, d, cap, val, col, glow, sc], i) => {
        const p = proj(c.headPos.x, c.headPos.y + 0.23, c.headPos.z); if (!p.vis || t < t0 - 0.25) return;
        const u = EASE.out(clamp((t - t0) / d)), pop = EASE.back(clamp((t - t0 + 0.25) / 0.3));
        const done = t > t0 + d, bump = done ? 1 + 0.12 * Math.max(0, 1 - (t - t0 - d) / 0.25) : 1;
        label(g, p.x, p.y - 10, sc * pop * bump * (i === 2 ? 1 + 0.02 * Math.sin(t * 8) : 1), cap, val(u), col, glow, clamp(pop));
        if (i === 2 && done) for (let k = 0; k < 7; k++) { const a = k * 0.9 + t * 0.6, rr = 190 + 40 * Math.sin(t * 3 + k); star(g, p.x + Math.cos(a) * rr * 1.5, p.y - 140 + Math.sin(a) * rr * 0.5, 16 + 10 * Math.sin(t * 7 + k * 2), 0.9); }
        if (i === 0 && done) { g.save(); g.globalAlpha = clamp((t - t0 - d) * 4); g.font = '700 30px Montserrat'; g.textAlign = 'center'; g.fillStyle = '#ff6a5a'; g.fillText('NEXT.', p.x, p.y - 30 - 162 * sc); g.restore(); }
        if (i === 1 && done) { g.save(); g.globalAlpha = clamp((t - t0 - d) * 4); g.font = '700 30px Montserrat'; g.textAlign = 'center'; g.fillStyle = '#ffe9a0'; g.fillText('WARMER...', p.x, p.y - 30 - 162 * sc); g.restore(); }
      });
      if (t > C.lock - 0.7) {
        const p = proj(A.headPos.x, A.headPos.y, A.headPos.z), k = EASE.out(clamp((t - C.lock + 0.7) / 0.7)), locked = t >= C.lock;
        ring(g, p.x + (1 - k) * 420, p.y - (1 - k) * 160, lerp(380, 150, k) * (locked ? 1 + 0.08 * Math.max(0, 1 - (t - C.lock) * 5) : 1), t, locked ? '#ffd76a' : '#ffffff', clamp(k * 1.5), locked && (t * 4 % 1 < 0.75) ? 'TARGET LOCKED' : (locked ? '' : 'SCANNING'));
      }
    }
    if (id === 'three') {
      const hs = [['hotel', C.icon1, 'THE HOTEL', 900], ['yacht', C.icon2, 'THE YACHT', 1220], ['tux', C.icon3, 'THE TUXEDO RENTAL', 1560]];
      const cb = EASE.in(clamp((t - C.combine) / (C.billion - C.combine)));
      const lpz = proj(L.headPos.x, L.headPos.y + 0.3, L.headPos.z); const cx = clamp(lpz.x, 520, 1400), cy = 200;
      hs.forEach(([k, t0, name, x], i) => {
        if (t < t0 || t > C.billion) return;
        const pop = EASE.back(clamp((t - t0) / 0.35));
        const xx = lerp(x, cx, cb), yy = lerp(215, cy, cb) - 40 * Math.sin(cb * PI) * (i - 1);
        icon(g, k, xx, yy, 1.18 * pop * (1 - 0.5 * cb) * (1 + 0.05 * Math.sin(t * 4 + i)), clamp(pop), cb > 0 ? '' : name, t);
        if (t - t0 < 0.5) star(g, xx, yy, 220 * (t - t0) / 0.5 + 40, 1 - (t - t0) / 0.5);
      });
      if (t >= C.billion) {
        const u = t - C.billion, pop = EASE.back(clamp(u / 0.35));
        star(g, cx, cy, 420 * clamp(u / 0.3) + 100, clamp(1 - u / 0.5), 0.3);
        g.save(); g.translate(cx, cy); g.scale(pop * (1 + 0.025 * Math.sin(t * 7)), pop * (1 + 0.025 * Math.sin(t * 7)));
        g.fillStyle = 'rgba(8,5,2,0.66)'; g.beginPath(); g.roundRect(-455, -98, 910, 196, 30); g.fill();
        goldText(g, '$1.2 BILLION', 0, 6, '900 132px Montserrat', 1, 42); g.restore();
        const r = rng(5); for (let k = 0; k < 16; k++) { const a = r() * PI * 2, sp = 300 + r() * 500, x = cx + Math.cos(a) * sp * u * 0.9, y = cy + Math.sin(a) * sp * u * 0.6 + 250 * u * u; star(g, x, y, 22 * (1 - u * 0.5) * (0.5 + r()), clamp(1.2 - u * 0.9), a); }
      }
    }
    if (id === 'vjaw') { V.eyes.forEach((e) => { const w = new THREE.Vector3().setFromMatrixPosition(e.ir.matrixWorld); const p = proj(w.x, w.y, w.z); const u = clamp((t - 63.25) / 0.2); goldText(g, '$', p.x, p.y + 4, `900 ${Math.round(64 * EASE.back(u))}px Montserrat`, u, 22); }); }
    if (id === 'pivot' && t < 67.2) {
      const a = proj(A.headPos.x, A.headPos.y - 0.02, A.headPos.z), l = proj(L.headPos.x, L.headPos.y - 0.02, L.headPos.z);
      const k = EASE.back(clamp((t - 64.55) / (C.relock - 64.55))), locked = t >= C.relock;
      const lost = t < 64.55;
      const x = lerp(a.x, l.x, k), y = lerp(a.y, l.y, k);
      const al = clamp((t - 64.0) / 0.15) * clamp((67.2 - t) / 0.4);
      ring(g, x, y, locked ? 170 * (1 + 0.1 * Math.max(0, 1 - (t - C.relock) * 5)) : 150, t, lost ? '#ff5a4a' : locked ? '#ffd76a' : '#ffffff', al, lost ? (t * 6 % 1 < 0.6 ? 'TARGET LOST' : '') : locked ? (t * 4 % 1 < 0.75 ? 'NEW TARGET LOCKED' : '') : 'RETARGETING');
    }
    if (id === 'eyes' && t > C.sparkle - 0.05) { V.eyes.forEach((e, i) => { const w = new THREE.Vector3().setFromMatrixPosition(e.spark.matrixWorld); const p = proj(w.x, w.y, w.z); const u = t - C.sparkle; star(g, p.x, p.y, 150 * EASE.out(clamp(u / 0.25)) * (1 - 0.45 * clamp((u - 0.25) / 0.5)) * (1 + 0.1 * Math.sin(t * 20)), clamp(u * 8), u * 1.2); }); }
    if (t > C.particles - 0.5) {
      const u0 = t - C.particles, hit = C.titleHit;
      g.save(); const a = clamp(u0 / 1.6) * 0.62; const gr = g.createRadialGradient(960, 500, 100, 960, 500, 1000); gr.addColorStop(0, `rgba(4,3,10,${a})`); gr.addColorStop(1, 'rgba(4,3,10,0)'); g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080); g.restore();
      const span = hit - C.particles; const solid = clamp((t - hit + 0.12) / 0.3);
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const p of parts) {
        const u = clamp((u0 - p.d * (span - 1.0) / 1.25) / 1.0); if (u <= 0) continue;
        const e = 1 - Math.pow(1 - u, 3), sw = Math.sin(e * PI) * p.k * (1 - e);
        const dx = p.tx - p.sx, dy = p.ty - p.sy, dl = Math.hypot(dx, dy);
        const x = p.sx + dx * e - dy / dl * sw, y = p.sy + dy * e + dx / dl * sw;
        const tw = 0.6 + 0.4 * Math.sin(t * 9 + p.p);
        g.globalAlpha = (u < 1 ? 0.95 : lerp(0.95, 0.28, solid)) * tw; g.fillStyle = GOLDS[p.c];
        const s = p.s * (u < 1 ? 1.5 : 1); g.fillRect(x - s / 2, y - s / 2, s, s);
      }
      g.restore();
      if (solid > 0) {
        g.save(); g.letterSpacing = '6px'; goldText(g, TITLE, 963, TY, TFONT, solid, 36 + 30 * Math.max(0, 1 - (t - hit) * 1.5)); g.restore();
        const fl = t - hit; if (fl < 0.7) star(g, 960, TY, 1500 * clamp(fl / 0.3), clamp(1 - fl / 0.7) * 0.9);
        const sh = (t - hit - 0.3) / 1.1; if (sh > 0 && sh < 1) { g.save(); g.globalCompositeOperation = 'lighter'; const x = lerp(200, 1720, sh); const gr2 = g.createLinearGradient(x - 90, 0, x + 90, 0); gr2.addColorStop(0, 'rgba(255,255,255,0)'); gr2.addColorStop(0.5, 'rgba(255,250,220,0.5)'); gr2.addColorStop(1, 'rgba(255,255,255,0)'); g.font = TFONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '6px'; g.fillStyle = gr2; g.fillText(TITLE, 963, TY); g.restore(); }
        const tg = clamp((t - C.tagline) / 0.7);
        if (tg > 0) { g.save(); const e = EASE.out(tg); g.globalAlpha = e; g.fillStyle = '#e8b23a'; g.fillRect(960 - 230 * e, 578, 460 * e, 3); g.font = 'italic 500 62px "Playfair Display"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = 'rgba(0,0,0,0.95)'; g.shadowBlur = 18; g.fillStyle = '#fbf3df'; g.fillText('Maybe it’s time to own the mine.', 960, 650 + 14 * (1 - e)); g.fillText('Maybe it’s time to own the mine.', 960, 650 + 14 * (1 - e)); g.restore(); }
      }
    }
  };
  S.grade = (t) => ({ exposure: K(t, [[0, 1.05], [4.3, 1.05], [5, 1.0], [C.dim, 1.0], [C.dim + 1.5, 0.92], [C.pull, 0.95], [C.pull + 3, 1.05]]), fade: Math.min(clamp(t / 0.8), 1) });
  return S;
}

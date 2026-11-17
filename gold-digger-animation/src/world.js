// Dubai night skyline + penthouse ballroom, built once in a single scene.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { M, mesh, grp, GOLD, glassMat, makeFlute } from './chars.js';

export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const GROUND = -190;

function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; Object.assign(t, opts); return t;
}

function windowTex(seed, warm) {
  const r = rng(seed);
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (r() > 0.42) continue;
      const v = r(), b = 0.35 + 0.65 * r();
      const col = v < warm ? [255, 196, 120] : v < warm + 0.2 ? [255, 240, 215] : [150, 200, 255];
      g.fillStyle = `rgb(${col.map((c) => (c * b) | 0).join(',')})`;
      g.fillRect(x * 16 + 4, y * 16 + 4, 9, 9);
    }
  });
}

export function buildWorld(scene) {
  const W = {};
  const r = rng(42);
  // ---------- sky ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2600, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; void main(){ float h=clamp(d.y*1.0+0.09,0.,1.);
      vec3 hor=vec3(0.30,0.13,0.20), mid=vec3(0.05,0.035,0.13), top=vec3(0.006,0.008,0.03);
      vec3 c=mix(hor,mid,smoothstep(0.,0.22,h)); c=mix(c,top,smoothstep(0.15,0.8,h));
      c+=vec3(0.5,0.22,0.08)*pow(1.-h,10.)*0.6; gl_FragColor=vec4(c,1.); }` }));
  scene.add(sky);
  const sp = new Float32Array(1400 * 3);
  for (let i = 0; i < 1400; i++) { const a = r() * Math.PI * 2, e = 0.08 + r() * 1.4; sp.set([Math.cos(a) * Math.cos(e) * 2400, Math.sin(e) * 2400, Math.sin(a) * Math.cos(e) * 2400], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 })));
  const moon = new THREE.Mesh(new THREE.CircleGeometry(30, 32), new THREE.MeshBasicMaterial({ color: 0xfff1d0, fog: false }));
  moon.position.set(-620, 520, -1900); moon.lookAt(0, 0, 0); moon.material.color.multiplyScalar(2.2); scene.add(moon);

  // ---------- ground + streets ----------
  const street = canvasTex(512, 512, (g) => {
    g.fillStyle = '#05060c'; g.fillRect(0, 0, 512, 512);
    const rr = rng(5);
    for (let i = 0; i < 8; i++) { const p = i * 64 + 8; g.fillStyle = `rgba(255,${150 + rr() * 60 | 0},70,${0.45 + rr() * 0.4})`; g.fillRect(p, 0, 3, 512); g.fillRect(0, p, 512, 3); }
    for (let i = 0; i < 500; i++) { g.fillStyle = rr() < 0.5 ? 'rgba(255,230,180,0.9)' : 'rgba(255,80,60,0.9)'; const a = rr() * 8 | 0; if (rr() < 0.5) g.fillRect(a * 64 + 6 + rr() * 6, rr() * 512, 2, 2); else g.fillRect(rr() * 512, a * 64 + 6 + rr() * 6, 2, 2); }
  });
  street.repeat.set(14, 14);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x06070d, emissive: 0xffffff, emissiveMap: street, emissiveIntensity: 1.3, roughness: 0.9 }));
  ground.position.y = GROUND; scene.add(ground);
  // sea + marina to the east
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2600, 5000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x050d1c, roughness: 0.25, metalness: 0.7, envMapIntensity: 0.6 }));
  sea.position.set(1750, GROUND + 0.5, 0); scene.add(sea);
  const yl = [];
  for (let i = 0; i < 40; i++) { const b = new THREE.BoxGeometry(5 + r() * 8, 2.5, 18 + r() * 30); b.translate(470 + r() * 160, GROUND + 2, -700 + r() * 1400); yl.push(b); }
  scene.add(new THREE.Mesh(mergeGeometries(yl), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 1.6 })));

  // ---------- towers ----------
  const groups = [[], [], []];
  const addTower = (x, z, w, d, h, gi) => {
    const b = new THREE.BoxGeometry(w, h, d); const uv = b.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const face = (i / 4) | 0; // 0,1: x faces; 2,3: y faces; 4,5: z faces
      if (face === 2 || face === 3) uv.setXY(i, 0.01, 0.01);
      else uv.setXY(i, uv.getX(i) * (face < 2 ? d : w) / 52, uv.getY(i) * h / 52);
    }
    b.translate(x, GROUND + h / 2, z); groups[gi].push(b);
  };
  for (let i = 0; i < 520; i++) {
    const a = r() * Math.PI * 2, rad = 75 + Math.pow(r(), 0.7) * 1250;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (Math.abs(x) < 46 && z > 0) continue;            // camera corridor
    if (Math.hypot(x - 60, z + 360) < 70) continue;     // Burj plot
    if (x > 440) continue;                              // sea
    const near = rad < 420;
    const h = (near ? 70 + r() * 150 : 40 + r() * 190) * (r() < 0.12 ? 1.5 : 1);
    const w = 18 + r() * 26, d = 18 + r() * 26;
    addTower(x, z, w, d, Math.min(h, 330), (r() * 3) | 0);
    if (r() < 0.3) addTower(x, z, w * 0.6, d * 0.6, Math.min(h * 1.25, 350), (r() * 3) | 0);
  }
  addTower(0, 0, 27, 19, -GROUND - 0.45, 0); // the hotel under the penthouse
  [[0x1b2233, 0.55], [0x221d2c, 0.75], [0x16242c, 0.3]].forEach(([col, warm], i) => {
    const tex = windowTex(100 + i, warm);
    scene.add(new THREE.Mesh(mergeGeometries(groups[i]), new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.5, envMapIntensity: 0.5 })));
  });

  // ---------- Burj Khalifa ----------
  const burj = grp(scene, [60, GROUND, -360]);
  const BH = 700, bt = windowTex(77, 0.25); bt.repeat.set(2, 30);
  const bm = new THREE.MeshStandardMaterial({ color: 0x8fa6c4, metalness: 0.9, roughness: 0.22, emissive: 0xcfe4ff, emissiveMap: bt, emissiveIntensity: 1.3, envMapIntensity: 1.2 });
  const core = new THREE.CylinderGeometry(3, 15, BH * 0.86, 12); core.translate(0, BH * 0.43, 0);
  const parts = [core];
  for (let k = 0; k < 3; k++) for (let j = 0; j < 9; j++) {
    const a = k * Math.PI * 2 / 3 + 0.3, dist = 40 * (1 - j / 9) + 5, h = BH * (0.16 + 0.072 * j + 0.024 * k);
    const c = new THREE.CylinderGeometry(8.5 - j * 0.45, 10.5 - j * 0.45, h, 10); c.translate(Math.cos(a) * dist, h / 2, Math.sin(a) * dist); parts.push(c);
  }
  burj.add(new THREE.Mesh(mergeGeometries(parts), bm));
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 3, BH * 0.16, 8), new THREE.MeshStandardMaterial({ color: 0xdde8ff, emissive: 0xbfd8ff, emissiveIntensity: 1.2 }));
  spire.position.y = BH * 0.93; burj.add(spire);
  const glowTex = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  W.glowTex = glowTex;
  const glow = (col, s, p, parent, op = 1) => { const sp2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op, fog: false })); sp2.scale.setScalar(s); sp2.position.set(p[0], p[1], p[2]); parent.add(sp2); return sp2; };
  W.beacon = glow(0xff3020, 26, [0, BH + 2, 0], burj);
  glow(0x9fc4ff, 260, [0, BH * 0.45, 0], burj, 0.16);


  // ---------- penthouse ----------
  const P = grp(scene);
  const HX = 12, HZ = 8, CEIL = 5.1;
  const marble = canvasTex(1024, 1024, (g) => {
    g.fillStyle = '#ece4d6'; g.fillRect(0, 0, 1024, 1024);
    const rr = rng(9);
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = `rgba(${110 + rr() * 50 | 0},${95 + rr() * 40 | 0},${80 + rr() * 30 | 0},${0.06 + rr() * 0.2})`; g.lineWidth = 0.6 + rr() * 3.5;
      g.beginPath(); let x = rr() * 1024, y = rr() * 1024; g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (rr() - 0.5) * 300; y += (rr() - 0.3) * 240; g.lineTo(x, y); } g.stroke();
    }
    g.strokeStyle = '#b8892e'; g.lineWidth = 5; for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * 512, 0); g.lineTo(i * 512, 1024); g.moveTo(0, i * 512); g.lineTo(1024, i * 512); g.stroke(); }
    g.fillStyle = '#2a2320'; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.save(); g.translate(i * 512, j * 512); g.rotate(Math.PI / 4); g.fillRect(-26, -26, 52, 52); g.restore(); }
  });
  marble.repeat.set(6, 4);
  const refl = W.reflector = new Reflector(new THREE.PlaneGeometry(HX * 2, HZ * 2), { textureWidth: 768, textureHeight: 432, color: 0x8a8580, clipBias: 0.003 });
  refl.rotation.x = -Math.PI / 2; refl.position.y = 0; P.add(refl);
  const floor = W.floor = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: marble, roughness: 0.22, transparent: true, opacity: 0.74, envMapIntensity: 0.7 }));
  floor.position.y = 0.004; floor.receiveShadow = true; P.add(floor);
  const dark = M(0x15100e, { roughness: 0.6 });
  const slab = mesh(new THREE.BoxGeometry(27, 0.45, 19), dark, [0, -0.24, 0], P); slab.castShadow = false;
  const roof = mesh(new THREE.BoxGeometry(28, 0.5, 20), dark, [0, CEIL + 0.3, 0], P); roof.castShadow = false;
  const goldGlow = new THREE.MeshStandardMaterial({ color: 0xffc35a, emissive: 0xffa93a, emissiveIntensity: 2.2 });
  W.trim = goldGlow;
  for (const y of [-0.02, CEIL + 0.04]) for (const z of [-9.55, 9.55]) mesh(new THREE.BoxGeometry(27.2, 0.07, 0.07), goldGlow, [0, y, z], P).castShadow = false;
  for (const y of [-0.02, CEIL + 0.04]) for (const x of [-13.55, 13.55]) mesh(new THREE.BoxGeometry(0.07, 0.07, 19.2), goldGlow, [x, y, 0], P).castShadow = false;
  // ceiling
  const ceilTex = canvasTex(512, 512, (g) => { g.fillStyle = '#17110d'; g.fillRect(0, 0, 512, 512); g.strokeStyle = '#9a6f22'; g.lineWidth = 10; g.strokeRect(20, 20, 472, 472); g.strokeStyle = '#5a4014'; g.lineWidth = 4; g.strokeRect(60, 60, 392, 392); });
  ceilTex.repeat.set(6, 4);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, HZ * 2).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.5, metalness: 0.3 }));
  ceil.position.y = CEIL; P.add(ceil);
  // glass walls with mullions
  const wallGlass = new THREE.MeshBasicMaterial({ color: 0x9fb8e8, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false });
  const mull = M(0x2a2118, { metalness: 0.8, roughness: 0.35 });
  for (const z of [-HZ, HZ]) {
    const gw = new THREE.Mesh(new THREE.PlaneGeometry(HX * 2, CEIL), wallGlass); gw.position.set(0, CEIL / 2, z); gw.renderOrder = 1; P.add(gw);
    for (let x = -HX; x <= HX; x += 3) mesh(new THREE.BoxGeometry(0.07, CEIL, 0.1), mull, [x, CEIL / 2, z], P).castShadow = false;
    mesh(new THREE.BoxGeometry(HX * 2, 0.08, 0.1), mull, [0, 0.04, z], P).castShadow = false;
    mesh(new THREE.BoxGeometry(HX * 2, 0.12, 0.1), mull, [0, CEIL - 0.06, z], P).castShadow = false;
  }
  // side walls: walnut panels + gold strips
  const wall = M(0x2b1a12, { roughness: 0.45 });
  for (const x of [-HX, HX]) {
    const w = mesh(new THREE.BoxGeometry(0.3, CEIL, HZ * 2), wall, [x + Math.sign(x) * 0.15, CEIL / 2, 0], P); w.castShadow = false; w.receiveShadow = true;
    for (let z = -HZ + 1; z < HZ; z += 2) mesh(new THREE.BoxGeometry(0.03, CEIL - 0.6, 0.05), GOLD, [x - Math.sign(x) * 0.02, CEIL / 2, z], P).castShadow = false;
    for (let z = -6; z <= 6; z += 4) { const s = mesh(new THREE.BoxGeometry(0.06, 0.5, 0.18), goldGlow, [x - Math.sign(x) * 0.05, 2.7, z + (x < 0 ? 2 : 0)], P); s.castShadow = false; }
  }
  // entrance door glow on -x wall
  const door = mesh(new THREE.BoxGeometry(0.05, 3.1, 2.2), M(0x3a2214, { roughness: 0.35 }), [-HX + 0.03, 1.55, 1.1], P); door.castShadow = false; mesh(new THREE.BoxGeometry(0.06, 3.0, 0.03), goldGlow, [-HX + 0.04, 1.55, 1.1], P).castShadow = false; for (const dz of [0.55, 1.65]) mesh(new THREE.BoxGeometry(0.07, 2.3, 0.7), M(0x4a2c1a, { roughness: 0.3 }), [-HX + 0.03, 1.6, dz], P).castShadow = false;
  mesh(new THREE.BoxGeometry(0.1, 3.3, 0.12), GOLD, [-HX + 0.06, 1.65, -0.06], P); mesh(new THREE.BoxGeometry(0.1, 3.3, 0.12), GOLD, [-HX + 0.06, 1.65, 2.26], P); mesh(new THREE.BoxGeometry(0.1, 0.12, 2.44), GOLD, [-HX + 0.06, 3.26, 1.1], P);
  // columns
  const colM = M(0xe9e0d0, { roughness: 0.25 });
  for (const x of [-9, 0, 9]) for (const z of [-7.3, 7.3]) {
    mesh(new THREE.CylinderGeometry(0.26, 0.28, CEIL - 0.5, 20), colM, [x, CEIL / 2, z], P);
    mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.28, 20), GOLD, [x, CEIL - 0.14, z], P); mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.25, 20), GOLD, [x, 0.125, z], P);
  }
  // chandeliers
  const bulbM = W.bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffc878, emissiveIntensity: 5 });
  const crystalM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0.9, envMapIntensity: 3, transparent: true, opacity: 0.85 });
  W.chGlow = []; W.pointLights = [];
  const bulbs = [], crystals = [];
  for (const cx of [-6, 0, 6]) {
    const ch = grp(P, [cx, 0, 0]);
    mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6), GOLD, [0, CEIL - 0.5, 0], ch).castShadow = false;
    [[1.05, 4.15, 18], [0.72, 3.8, 12], [0.4, 3.45, 8]].forEach(([rad, y, n], ti) => {
      const ring = mesh(new THREE.TorusGeometry(rad, 0.028, 8, 48), GOLD, [0, y, 0], ch); ring.rotation.x = Math.PI / 2; ring.castShadow = false;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + ti;
        bulbs.push([cx + Math.cos(a) * rad, y + 0.06, Math.sin(a) * rad]);
        for (let k = 0; k < 3; k++) crystals.push([cx + Math.cos(a + 0.12 * k) * (rad - 0.02 * k), y - 0.1 - 0.11 * k - 0.05 * ((i + k) % 2), Math.sin(a + 0.12 * k) * (rad - 0.02 * k), a]);
      }
    });
    mesh(new THREE.OctahedronGeometry(0.11), crystalM, [0, 3.05, 0], ch, [1, 1.7, 1]).castShadow = false;
    W.chGlow.push(glow(0xffc070, 4.2, [0, 3.8, 0], ch, 0.5));
    if (cx !== 0) { const pl = new THREE.PointLight(0xffc988, 36, 20, 1.5); pl.position.set(cx * 0.8, 3.5, 0); P.add(pl); W.pointLights.push(pl); }
  }
  const d4 = new THREE.Object3D();
  const bi = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), bulbM, bulbs.length);
  bulbs.forEach((b, i) => { d4.position.set(b[0], b[1], b[2]); d4.rotation.set(0, 0, 0); d4.scale.setScalar(1); d4.updateMatrix(); bi.setMatrixAt(i, d4.matrix); }); P.add(bi);
  const ci = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.028), crystalM, crystals.length);
  crystals.forEach((b, i) => { d4.position.set(b[0], b[1], b[2]); d4.rotation.set(0, b[3], 0); d4.scale.set(1, 2.2, 1); d4.updateMatrix(); ci.setMatrixAt(i, d4.matrix); }); P.add(ci);
  // downlights
  const dl = []; for (let x = -10; x <= 10; x += 4) for (const z of [-5.5, 5.5]) dl.push([x, CEIL - 0.01, z]);
  const di = new THREE.InstancedMesh(new THREE.CircleGeometry(0.12, 12).rotateX(Math.PI / 2), bulbM, dl.length);
  dl.forEach((b, i) => { d4.position.set(b[0], b[1], b[2]); d4.rotation.set(0, 0, 0); d4.scale.setScalar(1); d4.updateMatrix(); di.setMatrixAt(i, d4.matrix); }); P.add(di);

  // champagne tower
  const gM = W.glassMat = glassMat();
  const cloth = M(0xf4efe6, { roughness: 0.8 });
  const tw = grp(P, [-6, 0, -1.6]);
  mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.82, 32), cloth, [0, 0.41, 0], tw);
  mesh(new THREE.CylinderGeometry(0.97, 0.97, 0.02, 32), GOLD, [0, 0.83, 0], tw);
  const coupe = new THREE.LatheGeometry([[0.035, 0], [0.033, 0.004], [0.004, 0.008], [0.004, 0.07], [0.02, 0.085], [0.048, 0.11], [0.052, 0.135]].map((p) => new THREE.Vector2(p[0], p[1])), 14);
  const cps = [];
  for (let tier = 0; tier < 5; tier++) { const n = 5 - tier; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) cps.push([(i - (n - 1) / 2) * 0.108, 0.84 + tier * 0.137, (j - (n - 1) / 2) * 0.108]); }
  const cI = new THREE.InstancedMesh(coupe, gM, cps.length); cI.renderOrder = 3;
  const lI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.022, 0.035, 12), new THREE.MeshStandardMaterial({ color: 0xf2b83a, emissive: 0x9a5f08, emissiveIntensity: 0.8, roughness: 0.15 }), cps.length);
  cps.forEach((b, i) => { d4.position.set(b[0], b[1], b[2]); d4.rotation.set(0, 0, 0); d4.scale.setScalar(1); d4.updateMatrix(); cI.setMatrixAt(i, d4.matrix); d4.position.y += 0.108; d4.updateMatrix(); lI.setMatrixAt(i, d4.matrix); });
  tw.add(lI, cI);
  // high tables
  for (const [x, z] of [[2.8, -5.6], [8.6, -4.6], [-9.2, 3.2], [0.2, 6.2], [-2.2, -6.4]]) {
    const t = grp(P, [x, 0, z]);
    mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.035, 24), M(0xf0e8da, { roughness: 0.2 }), [0, 1.05, 0], t);
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.03, 10), GOLD, [0, 0.52, 0], t);
    mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.03, 20), GOLD, [0, 0.015, 0], t);
    for (const [fx, fz] of [[0.12, 0.05], [-0.1, -0.08]]) { const f = makeFlute(false, gM); f.g.position.set(fx, 1.068, fz); t.add(f.g); }
  }
  // ---------- lights ----------
  W.hemi = new THREE.HemisphereLight(0xffe0b0, 0x3a3050, 0.55); scene.add(W.hemi);
  const key = W.key = new THREE.DirectionalLight(0xfff0e2, 1.9);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const rim = W.rim = new THREE.DirectionalLight(0x86a8ff, 1.1); scene.add(rim, rim.target);
  const spot = W.spot = new THREE.SpotLight(0xfff0d8, 0, 14, 0.34, 0.7, 1.2); scene.add(spot, spot.target);
  
  scene.fog = new THREE.FogExp2(0x1a1026, 0.00075);
  W.GROUND = GROUND;
  return W;
}

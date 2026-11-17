// Stylized characters and hand props. Everything is posed from explicit parameters; no state.
import * as THREE from 'three';

const GC = {};
const geo = (k, f) => GC[k] || (GC[k] = f());
export const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
export function mesh(g, m, p, parent, s) {
  const x = new THREE.Mesh(g, m);
  if (p) x.position.set(p[0], p[1], p[2]);
  if (s) x.scale.set(s[0], s[1], s[2]);
  x.castShadow = true;
  if (parent) parent.add(x);
  return x;
}
export function grp(parent, p) {
  const g = new THREE.Group();
  if (p) g.position.set(p[0], p[1], p[2]);
  if (parent) parent.add(g);
  return g;
}
const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg);

export const GOLD = M(0xd9a73a, { metalness: 1, roughness: 0.25 });
export const glassMat = () => new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, roughness: 0.03, metalness: 0.1, envMapIntensity: 2.6, side: THREE.DoubleSide, depthWrite: false });

// ---------- champagne flute ----------
const FL_GLASS = [[0.032, 0], [0.03, 0.004], [0.004, 0.008], [0.004, 0.09], [0.012, 0.1], [0.026, 0.13], [0.031, 0.18], [0.029, 0.24], [0.0275, 0.27]];
const FL_LIQ = [[0.0, 0.101], [0.011, 0.103], [0.024, 0.131], [0.029, 0.18], [0.0272, 0.24], [0.0258, 0.268]];
export function fluteRadius(y) {
  for (let i = 0; i < FL_LIQ.length - 1; i++) { const a = FL_LIQ[i], b = FL_LIQ[i + 1]; if (y <= b[1]) return a[0] + (b[0] - a[0]) * Math.max(0, (y - a[1]) / (b[1] - a[1])); }
  return 0.0258;
}
export function makeFlute(hero = false, sharedMat) {
  const g = new THREE.Group();
  const gm = sharedMat || glassMat();
  const gl = mesh(geo('flG', () => lathe(FL_GLASS, 24)), gm, null, g); gl.castShadow = false; gl.renderOrder = 3;
  const lm = new THREE.MeshStandardMaterial({ color: 0xf2b83a, emissive: 0x7a4a05, emissiveIntensity: 0.5, roughness: 0.15, transparent: true, opacity: 0.86, side: THREE.DoubleSide });
  const f = { g, glass: gl, liquidMat: lm };
  if (hero) {
    const rm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d8, emissiveIntensity: 0.55, roughness: 0.1 });
    const rim = mesh(geo('flRim', () => new THREE.TorusGeometry(0.0275, 0.0011, 6, 32)), rm, [0, 0.27, 0], g); rim.rotation.x = Math.PI / 2; rim.castShadow = false;
    const bs = mesh(geo('flBase', () => new THREE.TorusGeometry(0.031, 0.0012, 6, 32)), rm, [0, 0.003, 0], g); bs.rotation.x = Math.PI / 2; bs.castShadow = false;
    gm.opacity = 0.3; gm.depthWrite = true;
    f.plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    lm.clippingPlanes = [f.plane];
    f.liquid = mesh(geo('flL', () => lathe(FL_LIQ, 24)), lm, null, g); f.liquid.castShadow = false; f.liquid.renderOrder = 2;
    f.cap = new THREE.Mesh(geo('cap', () => new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2)), new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0x8a5a10, emissiveIntensity: 0.6, roughness: 0.1 }));
    f.cap.renderOrder = 2;
    // world-space update: fill 0..1, call after matrices are current
    const a = new THREE.Vector3(), b = new THREE.Vector3(), ax = new THREE.Vector3();
    f.update = (fill) => {
      g.updateWorldMatrix(true, false);
      a.set(0, 0.101, 0).applyMatrix4(g.matrixWorld); b.set(0, 0.268, 0).applyMatrix4(g.matrixWorld);
      ax.subVectors(b, a); const len = ax.length(); ax.divideScalar(len);
      const cosT = Math.max(0.05, ax.y);
      const s = len / 0.167;
      // surface height: along-axis fill length shrinks as the glass tips
      const along = 0.101 + 0.167 * fill;
      const py = a.y + (along - 0.101) * s * cosT + (1 - cosT) * 0.02 * s * fill;
      f.plane.constant = py;
      const tAx = (py - a.y) / (ax.y * len + 1e-6);
      const visible = fill > 0.01 && tAx > 0;
      f.liquid.visible = visible; f.cap.visible = visible && tAx < 1.25;
      if (visible) {
        const yLoc = 0.101 + Math.min(1, tAx) * 0.167;
        const r = fluteRadius(yLoc) * s * 0.97;
        f.cap.position.copy(a).addScaledVector(ax, Math.min(1.15, tAx) * len);
        f.cap.position.y = py;
        const hx = ax.x, hz = ax.z, hl = Math.hypot(hx, hz);
        f.cap.rotation.set(0, hl > 1e-4 ? Math.atan2(-hz, hx) : 0, 0);
        f.cap.scale.set(r * Math.min(1.7, 1 / cosT), 1, r);
      }
    };
  } else {
    const l = mesh(geo('flLs', () => lathe(FL_LIQ.slice(0, 5).concat([[0, 0.24]]), 12)), lm, null, g); l.castShadow = false;
  }
  return f;
}

// ---------- character ----------
const RX = 0.165, RY = 0.185, RZ = 0.172;
const surfZ = (x, y) => RZ * Math.sqrt(Math.max(0.02, 1 - (x / RX) ** 2 - (y / RY) ** 2));
const MOUTH_Y = -0.088, MN = 11;

function buildSkirt(c, color, o) {
  const R = 16, S = 32;
  const pos = new Float32Array((R + 1) * (S + 1) * 3), idx = [];
  for (let r = 0; r < R; r++) for (let s = 0; s < S; s++) {
    const a = r * (S + 1) + s, b = a + S + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.clothRough ?? 0.38, metalness: 0.05, side: THREE.DoubleSide, envMapIntensity: 1.2 });
  const sk = mesh(g, m, null, c.body); sk.frustumCulled = false;
  const top = o.waistY, hem = o.hem ?? 0.42, train = o.train ?? 0;
  c.skirt = (t, sx, sz, twist, move) => {
    for (let r = 0; r <= R; r++) {
      const f = r / R, f2 = f * f;
      const y = top - (top - 0.015) * f;
      const base = 0.1 + (hem - 0.1) * Math.pow(f, 0.8) + 0.035 * Math.sin(Math.min(1, f * 3.2) * Math.PI) * (1 - f);
      for (let s = 0; s <= S; s++) {
        const th = (s % S) / S * Math.PI * 2 + twist * f2;
        const fold = 1 + f * (0.075 * Math.sin(th * 7 + 0.6) + 0.035 * Math.sin(th * 13 + 2));
        const rip = f2 * (0.03 + 0.05 * move) * Math.sin(th * 4 - t * 4.2 + f * 5) + f2 * 0.02 * Math.sin(th * 9 + t * 2.3 + f * 8);
        const rr = base * fold + rip;
        let x = Math.sin(th) * rr * 0.92, z = Math.cos(th) * rr;
        const back = Math.max(0, -Math.cos(th));
        z -= back * train * f2 * (1 + 0.15 * Math.sin(t * 1.7 + th * 3));
        x += sx * f2 + 0.02 * f2 * Math.sin(t * 1.3 + f * 4) * (0.3 + move);
        z += sz * f2;
        const i = (r * (S + 1) + s) * 3;
        pos[i] = x; pos[i + 1] = y + (back * train > 0.01 ? 0 : 0) + 0.012 * f2 * Math.sin(th * 5 + t * 3) * move; pos[i + 2] = z;
      }
    }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals();
  };
  c.skirt(0, 0, 0, 0, 0);
}

function buildHair(c, o, head) {
  const hm = M(o.hair, { roughness: o.hairRough ?? 0.4, side: THREE.DoubleSide, envMapIntensity: 1.3 });
  const sph = (r, ps, pl, ts, tl) => new THREE.SphereGeometry(r, 28, 18, ps, pl, ts, tl);
  const PI = Math.PI, st = o.hairStyle;
  if (st === 'bob') {
    const hw = 0.92;
    mesh(sph(1, PI / 2 + hw, 2 * PI - 2 * hw, 0, PI * 0.74), hm, [0, 0.012, -0.004], head, [RX * 1.13, RY * 1.17, RZ * 1.15]);
    mesh(sph(1, 0, 2 * PI, 0, PI * 0.29), hm, [0, 0.014, 0.0], head, [RX * 1.135, RY * 1.16, RZ * 1.13]);
    // side-swept fringe
    const fr = mesh(sph(1, PI / 2 - 1.1, 1.7, PI * 0.2, PI * 0.125), hm, [0.0, 0.014, 0.004], head, [RX * 1.15, RY * 1.17, RZ * 1.14]);
    fr.rotation.z = -0.14;
  } else if (st === 'bun') {
    mesh(sph(1, PI / 2 + 1.15, 2 * PI - 2.3, 0, PI * 0.6), hm, [0, 0.01, -0.006], head, [RX * 1.08, RY * 1.1, RZ * 1.1]);
    mesh(sph(1, 0, 2 * PI, 0, PI * 0.3), hm, [0, 0.012, -0.004], head, [RX * 1.085, RY * 1.1, RZ * 1.09]);
    mesh(sph(0.075, 0, 2 * PI, 0, PI), hm, [0, 0.13, -0.15], head, [1, 0.9, 1]);
  } else if (st === 'long') {
    mesh(sph(1, PI / 2 + 1.0, 2 * PI - 2.0, 0, PI * 0.9), hm, [0, 0.0, -0.01], head, [RX * 1.12, RY * 1.5, RZ * 1.12]);
    mesh(sph(1, 0, 2 * PI, 0, PI * 0.32), hm, [0, 0.014, 0], head, [RX * 1.125, RY * 1.15, RZ * 1.12]);
  } else if (st === 'short' || st === 'quiff') {
    mesh(sph(1, PI / 2 + 1.25, 2 * PI - 2.5, 0, PI * 0.56), hm, [0, 0.008, -0.006], head, [RX * 1.06, RY * 1.08, RZ * 1.08]);
    mesh(sph(1, 0, 2 * PI, 0, PI * 0.27), hm, [0, 0.014, -0.004], head, [RX * 1.07, RY * 1.1, RZ * 1.07]);
    if (st === 'quiff') mesh(sph(1, 0, 2 * PI, 0, PI), hm, [0.01, 0.168, 0.07], head, [0.11, 0.05, 0.085]).rotation.x = -0.3;
  } else if (st === 'bald') {
    mesh(sph(1, PI / 2 + 1.5, 2 * PI - 3.0, PI * 0.3, PI * 0.26), hm, [0, 0.0, -0.004], head, [RX * 1.04, RY * 1.04, RZ * 1.05]);
  }
  if (o.moustache) mesh(new THREE.CapsuleGeometry(0.012, 0.05, 4, 8).rotateZ(PI / 2), hm, [0, -0.062, surfZ(0, -0.062) + 0.006], head);
}

export function makeChar(o) {
  const c = { o, name: o.name };
  const root = c.root = new THREE.Group();
  const S = o.scale || 1; root.scale.setScalar(S);
  const body = c.body = grp(root);
  const fem = !!o.female, gown = o.outfit === 'gown';
  const skin = M(o.skin, { roughness: 0.5 });
  const cloth = M(o.cloth, { roughness: o.clothRough ?? 0.7, metalness: o.clothMetal ?? 0, envMapIntensity: 1.1 });
  const HIP = 0.93;
  const sh = fem ? 0.172 : 0.21, shY = 0.44;
  // torso
  const torso = c.torso = grp(body, [0, HIP, 0]);
  const prof = fem
    ? [[0.0, -0.07], [0.12, -0.06], [0.135, 0], [0.1, 0.14], [0.125, 0.3], [0.14, 0.39], [0.132, 0.45], [0.07, 0.5], [0.045, 0.53]]
    : [[0.0, -0.07], [0.135, -0.06], [0.152, 0], [0.147, 0.12], [0.155, 0.25], [0.18, 0.38], [0.182, 0.44], [0.12, 0.5], [0.055, 0.53]];
  const zs = fem ? 0.7 : 0.66;
  if (gown) {
    mesh(lathe(prof.slice(0, 6)), cloth, null, torso, [1, 1, zs]);
    mesh(lathe(prof.slice(5)), skin, null, torso, [1, 1, zs]);
  } else mesh(lathe(prof), cloth, null, torso, [1, 1, zs]);
  mesh(geo('yoke', () => new THREE.SphereGeometry(1, 20, 12)), gown ? skin : cloth, [0, shY - 0.012, 0], torso, [sh + 0.02, 0.055, fem ? 0.075 : 0.092]);
  mesh(geo('neck', () => new THREE.CylinderGeometry(0.04, 0.046, 0.12, 12)), skin, [0, 0.56, 0], torso);
  if (!gown) {
    // shirt front, lapels, tie
    const cz = 0.182 * zs;
    const shirt = new THREE.Shape(); shirt.moveTo(-0.055, 0.5); shirt.lineTo(0.055, 0.5); shirt.lineTo(0.0, 0.2); shirt.closePath();
    const sm = mesh(new THREE.ShapeGeometry(shirt), M(o.shirt ?? 0xf6f3ec, { roughness: 0.8 }), [0, 0, cz + 0.004], torso); sm.rotation.x = -0.07; sm.castShadow = false;
    const lap = (sgn) => { const s = new THREE.Shape(); s.moveTo(sgn * 0.058, 0.5); s.lineTo(sgn * 0.1, 0.46); s.lineTo(sgn * 0.004, 0.19); s.lineTo(sgn * 0.03, 0.36); s.closePath(); const l = mesh(new THREE.ShapeGeometry(s), M(o.lapel ?? o.cloth, { roughness: 0.35, side: THREE.DoubleSide }), [0, 0, cz + 0.008], torso); l.rotation.x = -0.07; l.castShadow = false; };
    lap(1); lap(-1);
    if (o.bow) {
      const bm = M(o.bow, { roughness: 0.4 });
      const b = grp(torso, [0, 0.485, cz - 0.028]);
      mesh(geo('bowc', () => new THREE.ConeGeometry(0.022, 0.05, 10)), bm, [-0.028, 0, 0], b).rotation.z = -Math.PI / 2;
      mesh(geo('bowc', () => new THREE.ConeGeometry(0.022, 0.05, 10)), bm, [0.028, 0, 0], b).rotation.z = Math.PI / 2;
      mesh(geo('bowk', () => new THREE.SphereGeometry(0.011, 8, 8)), bm, null, b);
    }
    if (o.tie) { const s = new THREE.Shape(); s.moveTo(-0.014, 0.49); s.lineTo(0.014, 0.49); s.lineTo(0.024, 0.26); s.lineTo(0, 0.22); s.lineTo(-0.024, 0.26); s.closePath(); const tm = mesh(new THREE.ShapeGeometry(s), M(o.tie, { roughness: 0.4 }), [0, 0, cz + 0.007], torso); tm.rotation.x = -0.07; tm.castShadow = false; }
    if (o.pocket) mesh(geo('pkt', () => new THREE.BoxGeometry(0.045, 0.012, 0.01)), M(o.pocket), [0.1, 0.36, cz * 0.86], torso);
  }
  if (o.necklace) { const n = mesh(geo('neckl', () => new THREE.TorusGeometry(0.06, 0.005, 6, 24)), GOLD, [0, 0.49, 0.02], torso); n.rotation.x = Math.PI / 2 - 0.5; n.scale.set(1, 0.85, 1); }
  // arms
  const armMat = gown ? skin : cloth;
  const mkArm = (sgn) => {
    const s = grp(torso, [sgn * sh, shY, 0]);
    mesh(geo('sh', () => new THREE.SphereGeometry(0.052, 12, 10)), armMat, null, s, fem ? [0.85, 0.85, 0.85] : [1, 1, 1]);
    mesh(geo('ua' + fem, () => new THREE.CapsuleGeometry(fem ? 0.034 : 0.044, 0.24, 4, 10)), armMat, [0, -0.14, 0], s);
    const e = grp(s, [0, -0.28, 0]);
    mesh(geo('fa' + fem, () => new THREE.CapsuleGeometry(fem ? 0.03 : 0.039, 0.21, 4, 10)), armMat, [0, -0.125, 0], e);
    if (!gown) mesh(geo('cuff', () => new THREE.CylinderGeometry(0.036, 0.036, 0.022, 12)), M(o.shirt ?? 0xf6f3ec), [0, -0.245, 0], e);
    const h = grp(e, [0, -0.275, 0]);
    mesh(geo('hand', () => new THREE.SphereGeometry(0.043, 12, 10)), skin, null, h, [0.8, 1.1, 0.55]);
    mesh(geo('hand', () => new THREE.SphereGeometry(0.043, 12, 10)), skin, [0, -0.045, 0.004], h, [0.72, 0.95, 0.42]);
    mesh(geo('thumb', () => new THREE.CapsuleGeometry(0.011, 0.03, 4, 8)), skin, [sgn * -0.03, -0.02, 0.012], h).rotation.z = sgn * 0.5;
    return { s, e, h };
  };
  c.armL = mkArm(1); c.armR = mkArm(-1);
  // legs or skirt
  if (gown) buildSkirt(c, o.cloth, { waistY: HIP + 0.16, hem: o.hem, train: o.train, clothRough: o.clothRough });
  else {
    const pm = M(o.pants ?? o.cloth, { roughness: 0.7 }), shoe = M(o.shoe ?? 0x15110f, { roughness: 0.25 });
    const mkLeg = (sgn) => {
      const h = grp(body, [sgn * 0.082, HIP, 0]);
      mesh(geo('th', () => new THREE.CapsuleGeometry(0.066, 0.33, 4, 10)), pm, [0, -0.215, 0], h);
      const k = grp(h, [0, -0.45, 0]);
      mesh(geo('shn', () => new THREE.CapsuleGeometry(0.054, 0.34, 4, 10)), pm, [0, -0.215, 0], k);
      mesh(geo('shoe', () => new THREE.SphereGeometry(1, 12, 10)), shoe, [0, -0.445, 0.045], k, [0.052, 0.036, 0.115]);
      return { h, k };
    };
    c.legL = mkLeg(1); c.legR = mkLeg(-1);
  }
  // head
  const neck = c.neck = grp(torso, [0, 0.6, 0]);
  const head = c.head = grp(neck, [0, 0.105, 0.01]);
  mesh(geo('head', () => new THREE.SphereGeometry(1, 36, 28)), skin, null, head, [RX, RY, RZ]);
  mesh(geo('ear', () => new THREE.SphereGeometry(0.03, 10, 8)), skin, [RX * 0.97, -0.005, -0.01], head, [0.5, 1, 0.8]);
  mesh(geo('ear', () => new THREE.SphereGeometry(0.03, 10, 8)), skin, [-RX * 0.97, -0.005, -0.01], head, [0.5, 1, 0.8]);
  mesh(geo('nose', () => new THREE.SphereGeometry(0.018, 10, 8)), skin, [0, -0.034, surfZ(0, -0.034) + 0.006], head, [1, 0.9, 1.2]);
  if (fem) { const bl = M(0xf08a80, { transparent: true, opacity: 0.35, roughness: 1 }); for (const s of [-1, 1]) { const b = mesh(geo('blush', () => new THREE.CircleGeometry(0.03, 16)), bl, [s * 0.098, -0.05, surfZ(0.098, -0.05) + 0.002], head); b.rotation.y = s * 0.62; b.castShadow = false; } }
  // eyes
  const eyeW = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, emissive: 0x222222 });
  const irisM = new THREE.MeshStandardMaterial({ color: o.eye ?? 0x5a3a1c, roughness: 0.3, emissive: o.eye ?? 0x5a3a1c, emissiveIntensity: 0.25 });
  const pupM = new THREE.MeshBasicMaterial({ color: 0x0a0605 }), hiM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lidM = M(o.lid ?? o.skin, { roughness: 0.55 });
  const lashM = new THREE.MeshBasicMaterial({ color: 0x0c0808 });
  const EX = 0.066, EY = 0.01, EZ = surfZ(EX, EY) - 0.014;
  c.eyes = [];
  for (const sgn of [-1, 1]) {
    const e = grp(head, [sgn * EX, EY, EZ]); e.rotation.y = sgn * 0.2;
    mesh(geo('eyeW', () => new THREE.SphereGeometry(1, 20, 16)), eyeW, null, e, [0.043, 0.051, 0.026]).castShadow = false;
    const ir = grp(e, [0, 0, 0.0245]);
    mesh(geo('iris', () => new THREE.CircleGeometry(0.0215, 24)), irisM, null, ir).castShadow = false;
    mesh(geo('pup', () => new THREE.CircleGeometry(0.0115, 20)), pupM, [0, 0, 0.001], ir).castShadow = false;
    mesh(geo('hi', () => new THREE.CircleGeometry(0.0055, 12)), hiM, [0.008, 0.009, 0.002], ir).castShadow = false;
    const spark = mesh(geo('hi', () => new THREE.CircleGeometry(0.0055, 12)), new THREE.MeshBasicMaterial({ color: 0xffd76a }), [-0.006, -0.004, 0.0025], ir); spark.visible = false; spark.castShadow = false;
    const lid = grp(e);
    mesh(geo('lid', () => new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), lidM, null, lid, [0.0465, 0.0545, 0.0295]).castShadow = false;
    if (fem) { const l = mesh(geo('lash', () => new THREE.TorusGeometry(1, 0.075, 5, 16, Math.PI)), lashM, null, lid, [0.047, 0.03, 0.047]); l.rotation.x = Math.PI / 2; l.castShadow = false; }
    const brow = grp(head, [sgn * 0.068, 0.07, surfZ(0.068, 0.07) + 0.005]);
    const bm = mesh(geo('brow', () => new THREE.CapsuleGeometry(0.0075, 0.05, 4, 8).rotateZ(Math.PI / 2)), M(o.brow ?? o.hair, { roughness: 0.5 }), null, brow, fem ? [1, 0.75, 1] : [1.05, 1.1, 1]); bm.castShadow = false;
    brow.rotation.y = sgn * 0.35;
    c.eyes.push({ ir, lid, brow, spark, sgn });
  }
  // mouth
  const lipM = M(o.lip ?? 0xb0605a, { roughness: fem ? 0.25 : 0.6 });
  const mg = c.mouthG = grp(head);
  const strip = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MN * 2 * 3), 3)); const ix = []; for (let i = 0; i < MN - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } g.setIndex(ix); return g; };
  c.mIn = new THREE.Mesh(strip(), new THREE.MeshBasicMaterial({ color: 0x2a070b, side: THREE.DoubleSide })); mg.add(c.mIn);
  c.mTeeth = new THREE.Mesh(strip(), new THREE.MeshBasicMaterial({ color: 0xfaf6ee, side: THREE.DoubleSide })); mg.add(c.mTeeth);
  c.lipU = new THREE.Mesh(new THREE.BufferGeometry(), lipM); c.lipL = new THREE.Mesh(new THREE.BufferGeometry(), lipM); mg.add(c.lipU, c.lipL);
  const lipR = o.lipR ?? (fem ? 0.0085 : 0.0055);
  const U = [], L = []; for (let i = 0; i < MN; i++) { U.push(new THREE.Vector3()); L.push(new THREE.Vector3()); }
  c.mouth = (open, smile, pucker = 0) => {
    const w = 0.043 * (1 + 0.28 * smile - 0.3 * pucker - 0.1 * open);
    const lift = smile * 0.017, up = 0.002 + open * 0.008 - Math.max(0, smile) * 0.004, low = 0.002 + open * 0.042 + Math.max(0, smile) * 0.007;
    const pi = c.mIn.geometry.attributes.position, pt = c.mTeeth.geometry.attributes.position;
    const th = Math.min(0.011, open * 0.02);
    for (let i = 0; i < MN; i++) {
      const s = i / (MN - 1) * 2 - 1, k = 1 - s * s, x = s * w;
      const yu = MOUTH_Y + lift * s * s + k * up, yl = MOUTH_Y + lift * s * s - k * low;
      U[i].set(x, yu, surfZ(x, yu) + 0.003); L[i].set(x, yl, surfZ(x, yl) + 0.003);
      pi.setXYZ(i * 2, x, yu, U[i].z - 0.004); pi.setXYZ(i * 2 + 1, x, yl, L[i].z - 0.004);
      const yt = Math.max(yl, yu - th * k);
      pt.setXYZ(i * 2, x * 0.86, yu, U[i].z - 0.003); pt.setXYZ(i * 2 + 1, x * 0.86, yt, U[i].z - 0.003);
    }
    pi.needsUpdate = pt.needsUpdate = true;
    c.lipU.geometry.dispose(); c.lipL.geometry.dispose();
    c.lipU.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(U), 12, lipR * 0.9, 6);
    c.lipL.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(L), 12, lipR * 1.1, 6);
  };
  c.mouth(0, o.baseSmile ?? 0.2);
  buildHair(c, o, head);
  if (o.earrings) {
    c.ear = [];
    for (const s of [-1, 1]) {
      const e = grp(head, [s * RX * 1.1, -0.085, 0.045]);
      mesh(geo('erh', () => new THREE.TorusGeometry(0.024, 0.0045, 6, 18)), GOLD, [0, -0.026, 0], e).rotation.y = Math.PI / 2;
      mesh(geo('erd', () => new THREE.SphereGeometry(0.011, 8, 8)), GOLD, [0, -0.058, 0], e);
      c.ear.push(e);
    }
  }
  if (o.glasses) {
    const gm = M(0x1a1a1a, { roughness: 0.3, metalness: 0.6 });
    for (const s of [-1, 1]) { const r = mesh(geo('gls', () => new THREE.TorusGeometry(0.048, 0.004, 6, 24)), gm, [s * EX, EY, EZ + 0.034], head); r.rotation.y = s * 0.2; }
    mesh(geo('glb', () => new THREE.BoxGeometry(0.04, 0.005, 0.005)), gm, [0, EY + 0.012, EZ + 0.04], head);
  }
  // glass in right hand
  if (o.glass) {
    c.glassPivot = grp(c.armR.h, [0, -0.01, 0.03]);
    c.flute = makeFlute(!!o.heroGlass, o.glassMat);
    c.flute.g.position.y = -0.065; c.glassPivot.add(c.flute.g);
  }
  c.headPos = new THREE.Vector3();
  const D = { x: 0, z: 0, ry: 0, y: 0, walk: 0, walkAmt: 0, lean: 0, twist: 0, headYaw: 0, headPitch: 0, headRoll: 0,
    R: null, L: null, lookX: 0, lookY: 0, lid: 0.05, lidL: null, browUp: 0, browUpL: null, browTilt: 0, smile: o.baseSmile ?? 0.2, open: 0, pucker: 0,
    glassTilt: 0, skx: 0, skz: 0, sktw: 0, move: 0, t: 0, breath: 1 };
  c.set = (p) => {
    p = { ...D, ...p };
    const t = p.t;
    root.position.set(p.x, 0, p.z); root.rotation.y = p.ry;
    const ph = p.walk, wa = p.walkAmt;
    body.position.y = p.y + wa * 0.018 * Math.abs(Math.sin(ph)) - wa * 0.012;
    body.rotation.z = wa * 0.03 * Math.sin(ph);
    torso.rotation.set(p.lean + 0.012 * Math.sin(t * 1.4 + (o.seed || 0)) * p.breath, p.twist + wa * 0.09 * Math.sin(ph), 0);
    torso.position.x = wa * (gown ? 0.02 : 0.012) * Math.sin(ph);
    neck.rotation.set(p.headPitch * 0.4, p.headYaw * 0.4, 0);
    head.rotation.set(p.headPitch * 0.6, p.headYaw * 0.6, p.headRoll);
    const idle = 0.03 * Math.sin(t * 1.1 + (o.seed || 0) * 2);
    const R = p.R || { sx: 0.04 + wa * 0.45 * Math.sin(ph) + idle, sz: 0, ex: -0.15 - wa * 0.2 };
    const L = p.L || { sx: 0.04 - wa * 0.45 * Math.sin(ph) - idle, sz: 0, ex: -0.15 - wa * 0.2 };
    c.armR.s.rotation.set(R.sx, R.sy || 0, -(R.sz || 0) - 0.07); c.armR.e.rotation.set(R.ex, R.ey || 0, R.ez || 0);
    c.armL.s.rotation.set(L.sx, L.sy || 0, (L.sz || 0) + 0.07); c.armL.e.rotation.set(L.ex, L.ey || 0, L.ez || 0);
    if (c.glassPivot) c.glassPivot.rotation.set(-(R.sx + R.ex) + p.glassTilt, 0, (R.sz || 0) + 0.07 - (R.ez || 0));
    if (c.legL) {
      for (const [lg, off] of [[c.legL, 0], [c.legR, Math.PI]]) {
        lg.h.rotation.x = -wa * 0.5 * Math.sin(ph + off);
        lg.k.rotation.x = wa * 0.95 * Math.max(0, Math.cos(ph + off));
      }
    }
    if (c.skirt && !o.staticSkirt) c.skirt(t, p.skx, p.skz, p.sktw, p.move);
    for (const e of c.eyes) {
      e.ir.position.x = p.lookX * 0.014; e.ir.position.y = p.lookY * 0.012;
      const lid = (e.sgn > 0 && p.lidL != null) ? p.lidL : p.lid;
      e.lid.rotation.x = -0.92 + lid * 1.8 + Math.min(0, p.lookY) * -0.12;
      const bu = (e.sgn > 0 && p.browUpL != null) ? p.browUpL : p.browUp;
      e.brow.position.y = 0.07 + bu * 0.016; e.brow.rotation.z = e.sgn * p.browTilt * 0.45;
    }
    if (!o.staticFace) c.mouth(p.open, p.smile, p.pucker);
    if (c.ear) for (const e of c.ear) e.rotation.set(0.12 * Math.sin(t * 2.6) * (0.3 + wa), 0, 0.1 * Math.sin(t * 3.1 + 1) * (0.3 + wa));
    root.updateMatrixWorld(true);
    c.headPos.setFromMatrixPosition(head.matrixWorld);
  };
  return c;
}

// Engine: deterministic frame renderer (3D + post + 2D overlay) and a small player.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import beats from './beats.json';
import { buildWorld } from './world.js';
import { buildStory } from './story.js';

const Q = new URLSearchParams(location.search);
const SCALE = parseFloat(Q.get('scale') || '1');
const OW = 1920, OH = 1080, W = Math.round(OW * SCALE), H = Math.round(OH * SCALE);
const NEAR = 0.05, FAR = 4000;

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const BRIGHT = `uniform sampler2D t; varying vec2 vUv; void main(){ vec3 c=texture2D(t,vUv).rgb; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(1.1,2.4,l),1.); }`;
const BLUR = `uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 c=texture2D(t,vUv).rgb*0.227; c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*0.316; c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*0.0703; gl_FragColor=vec4(c,1.); }`;
const FINAL = `uniform sampler2D tColor,tDepth,tB1,tB2; uniform vec2 res; uniform float focus,dof,near,far,exposure,fade,time,bloom,maxR; varying vec2 vUv;
float lin(float d){ float z=d*2.-1.; return 2.*near*far/(far+near-z*(far-near)); }
float coc(float d){ return clamp(dof*abs(1./focus-1./d),0.,maxR); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec3 col=texture2D(tColor,vUv).rgb;
 if(dof>0.){ float d=lin(texture2D(tDepth,vUv).x); float c=coc(d); float nm=0.;
  for(int i=0;i<6;i++){ float a=float(i)*1.0472+0.3; vec2 o=vec2(cos(a),sin(a))*maxR*0.55/res; float ds=lin(texture2D(tDepth,vUv+o).x); if(ds<d-0.03) nm=max(nm,coc(ds)); }
  float R=max(c,nm*0.85);
  if(R>0.7){ vec3 acc=col; float ws=1.;
   for(int i=1;i<=22;i++){ float fi=float(i); float rr=sqrt(fi/22.)*R; float a=fi*2.39996; vec2 uv=vUv+vec2(cos(a),sin(a))*rr/res; float ds=lin(texture2D(tDepth,uv).x); float w=clamp(coc(ds)-rr+1.,0.,1.); if(ds>d) w=max(w,clamp(c-rr+1.,0.,1.)); vec3 s=texture2D(tColor,uv).rgb; w*=1.+max(s.r,max(s.g,s.b))*0.35; acc+=s*w; ws+=w; }
   col=acc/ws; } }
 col+=(texture2D(tB1,vUv).rgb*0.55+texture2D(tB2,vUv).rgb*0.85)*bloom;
 col=aces(col*exposure);
 float l=dot(col,vec3(.299,.587,.114)); col=mix(vec3(l),col,1.12);
 col=mix(col,col*col*(3.-2.*col),0.35);
 col+=vec3(0.004,0.006,0.016)*(1.-l);
 col=pow(col,vec3(1./2.2));
 vec2 q=(vUv-.5)*vec2(1.15,1.); col*=1.-0.55*pow(dot(q,q)*2.,1.4);
 col+=(hash(vUv*res+time*61.)-.5)*0.022;
 gl_FragColor=vec4(col*fade,1.); }`;

async function init() {
  await Promise.all(['900 172px Cinzel', '700 20px Cinzel', '800 60px Montserrat', '700 30px Montserrat', '600 20px Montserrat', '900 100px Montserrat', 'italic 500 62px "Playfair Display"'].map((f) => document.fonts.load(f)));
  const gl = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = !Q.has('noshadow'); renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true; renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  const envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(40, OW / OH, NEAR, FAR); scene.add(camera);
  const world = buildWorld(scene);
  const story = buildStory(scene, camera, world, renderer);

  // image-based reflections only where they read (metal, glass, gloss): keeps software rendering fast
  const seen = new Set();
  scene.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { if (seen.has(m) || !m.isMeshStandardMaterial) continue; seen.add(m); if (m.metalness >= 0.5 || m.roughness <= 0.3) { m.envMap = envTex; m.envMapIntensity = (m.envMapIntensity ?? 1) * 0.32; } } });
  const rt = new THREE.WebGLRenderTarget(W, H, { type: Q.has('rt8') ? THREE.UnsignedByteType : THREE.HalfFloatType, samples: parseInt(Q.get('msaa') || '4'), depthBuffer: true });
  rt.depthTexture = new THREE.DepthTexture(W, H); rt.depthTexture.type = THREE.UnsignedIntType;
  const mk = (w, h) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
  const b1a = mk(W >> 2, H >> 2), b1b = mk(W >> 2, H >> 2), b2a = mk(W >> 3, H >> 3), b2b = mk(W >> 3, H >> 3);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const sm = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
  const mBright = sm(BRIGHT, { t: { value: null } }), mBlur = sm(BLUR, { t: { value: null }, d: { value: new THREE.Vector2() } });
  const mFinal = sm(FINAL, { tColor: { value: rt.texture }, tDepth: { value: rt.depthTexture }, tB1: { value: b1a.texture }, tB2: { value: b2a.texture }, res: { value: new THREE.Vector2(W, H) }, focus: { value: 3 }, dof: { value: 0 }, near: { value: NEAR }, far: { value: FAR }, exposure: { value: 1 }, fade: { value: 1 }, time: { value: 0 }, bloom: { value: 1 }, maxR: { value: 20 * SCALE } });
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, qc); };

  const out = document.getElementById('film'); out.width = W; out.height = H;
  const ctx = out.getContext('2d');
  const pv = new THREE.Vector3();
  const proj = (x, y, z) => { pv.set(x, y, z).project(camera); return { x: (pv.x * 0.5 + 0.5) * OW, y: (-pv.y * 0.5 + 0.5) * OH, vis: pv.z < 1 && pv.z > -1 }; };
  const shotAt = (t) => { let s = story.shots[0]; for (const x of story.shots) if (t >= x.t0 - 1e-6) s = x; return s; };

  function render3D(t, shot) {
    story.update(t, shot);
    const c = shot.cam(t);
    camera.position.set(c.pos[0], c.pos[1], c.pos[2]); camera.up.set(0, 1, 0); if (c.up) camera.up.set(c.up[0], c.up[1], c.up[2]);
    camera.fov = c.fov; camera.updateProjectionMatrix(); camera.lookAt(c.look[0], c.look[1], c.look[2]); camera.updateMatrixWorld(true);
    // key light: 45 degrees off the lens axis so faces read in every setup; rim from behind
    const inside = Math.abs(c.pos[0]) < 13 && Math.abs(c.pos[2]) < 9 && c.pos[1] < 5.2;
    const fx = inside ? THREE.MathUtils.clamp(c.look[0], -9, 9) : 0, fz = inside ? THREE.MathUtils.clamp(c.look[2], -5, 5) : 0;
    const lc = shot.lightT != null ? shot.cam(shot.lightT) : c;
    let dx = lc.pos[0] - lc.look[0], dz = lc.pos[2] - lc.look[2]; const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    if (!inside) { dx = -0.3; dz = 0.95; }
    world.key.target.position.set(fx, 1, fz); world.key.position.set(fx + dx * 5 - dz * 4.5, 9.5, fz + dz * 5 + dx * 4.5);
    world.rim.target.position.set(fx, 1.2, fz); world.rim.position.set(fx - dx * 8 + dz * 3, 4.2, fz - dz * 8 - dx * 3);
    world.reflector.visible = !Q.has('norefl') && (inside || Math.hypot(c.pos[0], c.pos[2]) < 40);
    story.pre(t, camera);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
    mBright.uniforms.t.value = rt.texture; pass(mBright, b1a);
    for (let i = 0; i < 2; i++) { mBlur.uniforms.t.value = b1a.texture; mBlur.uniforms.d.value.set(1 / b1a.width, 0); pass(mBlur, b1b); mBlur.uniforms.t.value = b1b.texture; mBlur.uniforms.d.value.set(0, 1 / b1a.height); pass(mBlur, b1a); }
    mBlur.uniforms.t.value = b1a.texture; mBlur.uniforms.d.value.set(0.5 / b2a.width, 0); pass(mBlur, b2a);
    for (let i = 0; i < 3; i++) { mBlur.uniforms.t.value = b2a.texture; mBlur.uniforms.d.value.set(1.6 / b2a.width, 0); pass(mBlur, b2b); mBlur.uniforms.t.value = b2b.texture; mBlur.uniforms.d.value.set(0, 1.6 / b2a.height); pass(mBlur, b2a); }
    const g = story.grade(t), u = mFinal.uniforms;
    u.focus.value = Math.max(0.08, c.focus || 3); u.dof.value = Q.has('nodof') ? 0 : (c.dof || 0) * SCALE; u.exposure.value = g.exposure; u.fade.value = g.fade; u.time.value = t;
    pass(mFinal, null);
  }
  function renderTime(t) {
    t = Math.min(Math.max(t, 0), beats.duration - 1e-4);
    const shot = shotAt(t), i = story.shots.indexOf(shot);
    ctx.globalAlpha = 1; ctx.setTransform(1, 0, 0, 1, 0, 0);
    const k = shot.in ? (t - shot.t0) / shot.in : 1;
    if (k < 1 && i > 0) { render3D(t, story.shots[i - 1]); ctx.drawImage(gl, 0, 0); render3D(t, shot); ctx.globalAlpha = k * k * (3 - 2 * k); ctx.drawImage(gl, 0, 0); ctx.globalAlpha = 1; }
    else { render3D(t, shot); ctx.drawImage(gl, 0, 0); }
    ctx.save(); ctx.scale(SCALE, SCALE); story.overlay(ctx, t, proj, shot); ctx.restore();
  }
  window.FILM = {
    duration: beats.duration, fps: beats.fps, frames: beats.duration * beats.fps, renderTime,
    renderFrame: (f, q = 0.93) => { renderTime((f + 0.5) / beats.fps); return out.toDataURL('image/jpeg', q); },
    shots: story.shots.map((s) => [s.id, s.t0, s.t1]), story,
  };

  if (!Q.has('render')) {
    const audio = document.getElementById('audio'), ui = document.getElementById('ui');
    let playing = false, t = parseFloat(Q.get('t') || '0');
    const draw = () => { renderTime(t); ui.textContent = (playing ? '' : 'Click or press Space to play.  ') + t.toFixed(2) + ' s'; };
    const loop = () => { if (!playing) return; t = audio.currentTime; if (t >= beats.duration - 0.02 || audio.ended) { playing = false; t = beats.duration - 0.03; } draw(); requestAnimationFrame(loop); };
    const toggle = () => { playing = !playing; if (playing) { if (t >= beats.duration - 0.1) t = 0; audio.currentTime = t; audio.play(); loop(); } else { audio.pause(); draw(); } };
    out.addEventListener('click', toggle);
    addEventListener('keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); toggle(); } else if (!playing && e.code === 'ArrowRight') { t = Math.min(beats.duration - 0.03, t + (e.shiftKey ? 1 : 1 / beats.fps)); draw(); } else if (!playing && e.code === 'ArrowLeft') { t = Math.max(0, t - (e.shiftKey ? 1 : 1 / beats.fps)); draw(); } });
    draw();
  }
  window.READY = true;
}
init().catch((e) => { console.error(e); window.ERR = String(e && e.stack || e); });

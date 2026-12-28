// Edith's body: skinned mesh, face, hair, lantern, and fully procedural animation.
import * as THREE from 'three';
import { fx, tex } from './gfx.js';
const bin = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
function eyeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  const im = g.createImageData(512, 512), D = im.data;
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const r = y / 511, a = x / 512 * Math.PI * 2, i = (y * 512 + x) * 4; // v = angle from the pupil
    const s = Math.sin(a * 43) * .5 + Math.sin(a * 71 + 1) * .3 + Math.sin(a * 17 + 2) * .4;
    let R, G, B;
    if (r < .045) { R = G = B = 22; }
    else if (r < .165) { const k = (r - .045) / .12, m = 1 + s * .16; R = lerp(120, 178, k) * m; G = lerp(136, 190, k) * m; B = lerp(140, 186, k) * m; if (k > .8) { const q = 1 - (k - .8) * 3; R *= q; G *= q; B *= q; } }
    else {
      const k = clamp((r - .165) / .35, 0, 1); R = lerp(214, 176, k); G = lerp(204, 96, k); B = lerp(184, 82, k);
      const w = a + Math.sin(r * 38 + a * 3) * .07 + Math.sin(r * 90) * .02, v = Math.pow(Math.abs(Math.sin(w * 9)), 34) + Math.pow(Math.abs(Math.sin(w * 14 + 1)), 46) * .8;
      const q = clamp(v * (.25 + k), 0, .8); R = lerp(R, 150, q); G = lerp(G, 24, q); B = lerp(B, 20, q);
    }
    D[i] = R; D[i + 1] = G; D[i + 2] = B; D[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
export async function loadEdith(onProgress) {
  const res = await fetch('assets/edith.json'); if (!res.ok) throw new Error('character data ' + res.status);
  const rd = res.body.getReader(), ch = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; onProgress?.(n); }
  return new Edith(JSON.parse(await new Blob(ch).text()));
}
export class Edith {
  constructor(d) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.body.scale.setScalar(.945); this.root.add(this.body);
    this.b = {}; const bones = d.bones.map((x) => { const b = new THREE.Bone(); b.name = x.name; b.rotation.order = 'YXZ'; this.b[x.name] = b; return b; });
    d.bones.forEach((x, i) => { const p = x.parent < 0 ? [0, 0, 0] : d.bones[x.parent].pos; bones[i].position.set(x.pos[0] - p[0], x.pos[1] - p[1], x.pos[2] - p[2]); if (x.parent >= 0) bones[x.parent].add(bones[i]); else this.body.add(bones[i]); });
    this.rest = this.b.root.position.clone(); this.data = d;
    this.body.updateMatrixWorld(true);
    const inv = bones.map((b, i) => new THREE.Matrix4().makeTranslation(...d.bones[i].pos.map((v) => -v)));
    const skel = this.skel = new THREE.Skeleton(bones, inv);
    const mats = {
      body: fx(new THREE.MeshPhysicalMaterial({ color: 0x9a928c, map: tex('skin.jpg'), normalMap: tex('skin_n.jpg', { srgb: false }), normalScale: new THREE.Vector2(1.15, 1.15), roughness: .56, clearcoat: .12, clearcoatRoughness: .5, sheen: .25, sheenRoughness: .6, sheenColor: new THREE.Color(.5, .2, .14) })),
      teeth: fx(new THREE.MeshStandardMaterial({ color: 0x9c8455, roughness: .3 })),
      tongue: fx(new THREE.MeshStandardMaterial({ color: 0x4a1a1c, roughness: .35 })),
      gown: fx(new THREE.MeshStandardMaterial({ color: 0x6e675c, map: tex('cloth.jpg', { rep: [2, 2] }), normalMap: tex('cloth_n.jpg', { srgb: false, rep: [2, 2] }), normalScale: new THREE.Vector2(.8, .8), roughness: .95, side: THREE.DoubleSide, vertexColors: true }), {
        frag: `vec2 q=vMapUv*.5; float hem=.17+n3(vec3(q.x*9.,1.,2.))*.16+n3(vec3(q.x*42.,5.,2.))*.05; if(q.y<hem&&q.y>.02&&vColor.r<.45) discard;
        float ho=fbm(vec3(q*vec2(7.,5.),3.)); if(q.y<.62&&q.y>.02&&vColor.r<.6&&ho>.70) discard;
        float st=smoothstep(.5,.66,fbm(vec3(q*vec2(2.2,2.6),9.))); diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.30,.18),st*.8);
        float bl=smoothstep(.56,.62,fbm(vec3(q*vec2(3.4,2.1)+4.,1.)))*smoothstep(.7,1.25,q.y); diffuseColor.rgb*=mix(vec3(1.),vec3(.24,.07,.045),bl*.85);` }),
      hair: fx(new THREE.MeshStandardMaterial({ color: 0x7c7a78, map: tex('hair.png', { aniso: 4 }), alphaTest: .32, side: THREE.DoubleSide, roughness: .55, vertexColors: true }), {
        vert: `float hk=(1.-uv.y); transformed.x+=sin(uTime*1.7+position.y*9.+position.x*20.)*.008*hk; transformed.z+=cos(uTime*1.3+position.x*30.)*.007*hk;` }),
    };
    this.meshes = {};
    for (const k of ['body', 'teeth', 'tongue', 'gown', 'hair']) {
      const p = d.parts[k], g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin(p.p)), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bin(p.nr)), 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin(p.uv)), 2));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(bin(p.bi)), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(bin(p.bw)), 4, true));
      if (p.c) g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(bin(p.c)), 4, true));
      g.setIndex(new THREE.BufferAttribute(p.wide ? new Uint32Array(bin(p.i)) : new Uint16Array(bin(p.i)), 1));
      if (p.m) {
        g.morphAttributes.position = []; g.morphAttributes.normal = []; g.morphTargetsRelative = true;
        for (const m of d.morphs) { const a = Float32Array.from(new Int16Array(bin(p.m[m].d)), (v) => v / 20000), q = Float32Array.from(new Int8Array(bin(p.m[m].n)), (v) => v / 127); const A = new THREE.BufferAttribute(a, 3); A.name = m; g.morphAttributes.position.push(A); g.morphAttributes.normal.push(new THREE.BufferAttribute(q, 3)); }
      }
      const s = new THREE.SkinnedMesh(g, mats[k]); s.frustumCulled = false; s.castShadow = k !== 'teeth' && k !== 'tongue'; s.receiveShadow = true; s.bind(skel, new THREE.Matrix4()); this.body.add(s); this.meshes[k] = s;
    }
    // finger curl axes: from finger direction x palm normal
    const V = (n) => new THREE.Vector3(...d.bones.find((q) => q.name === n).pos), VT = (n) => new THREE.Vector3(...d.bones.find((q) => q.name === n).tail);
    this.curl = {}; for (const s of ['L', 'R']) { const w = V('wrist_' + s), pn = V('finger2-1_' + s).sub(w).cross(V('finger5-1_' + s).sub(w)).normalize(); if (pn.y > 0) pn.negate(); for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) { const n = `finger${f}-${k}_${s}`; this.curl[n] = VT(n).sub(V(n)).normalize().cross(pn).normalize(); } }
    // eyes: sphere whose pole faces forward
    const eg = new THREE.SphereGeometry(.0158, 28, 20); eg.rotateX(Math.PI / 2);
    const em = fx(new THREE.MeshPhysicalMaterial({ color: 0xc8c8c8, map: eyeTexture(), roughness: .22, clearcoat: 1, clearcoatRoughness: .04, emissive: 0xffffff, emissiveIntensity: 0 })); em.emissiveMap = em.map; this.eyeMat = em;
    for (const s of ['L', 'R']) { const e = new THREE.Mesh(eg, em); this.b['eye_' + s].add(e); }
    this.addLantern();
    this.t = 0; this.phase = 0; this.w = { walk: 0, run: 0, scream: 0, grin: 0, grab: 0, search: 0, listen: 0 }; this.look = { x: 0, y: 0 }; this.blinkT = 2; this.jit = 0; this.onStep = null;
  }
  addLantern() {
    const L = this.lantern = new THREE.Group(), iron = fx(new THREE.MeshStandardMaterial({ color: 0x2a2520, metalness: .8, roughness: .55 }));
    const cyl = (a, b, h, y) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(a, b, h, 16), iron); m.position.y = y; L.add(m); };
    cyl(.05, .065, .05, -.27); cyl(.045, .05, .012, -.24); cyl(.025, .055, .05, -.085); cyl(.02, .025, .025, -.05);
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, .15, 5), iron); m.position.set(Math.cos(i * 1.57 + .7) * .052, -.17, Math.sin(i * 1.57 + .7) * .052); L.add(m); }
    const h = new THREE.Mesh(new THREE.TorusGeometry(.045, .003, 6, 20, Math.PI), iron); h.position.y = -.045; L.add(h);
    this.flame = new THREE.Mesh(new THREE.SphereGeometry(.013, 10, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.6, .7) })); this.flame.scale.y = 2; this.flame.position.y = -.18; L.add(this.flame);
    const gl = new THREE.Mesh(new THREE.CylinderGeometry(.042, .046, .13, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); gl.position.y = -.17; L.add(gl);
    this.lightPos = new THREE.Vector3(); this.body.add(L);
  }
  setMorph(n, v) { for (const k of ['body', 'teeth', 'tongue']) { const m = this.meshes[k], i = this.data.morphs.indexOf(n); m.morphTargetInfluences[i] = v; } }
  // mode: idle|walk|run|search|scream|grab ; headWorld: point to look at or null
  update(dt, speed, mode, headWorld) {
    const b = this.b, w = this.w; this.t += dt; const t = this.t;
    const T = { walk: speed > .05 && mode !== 'run' ? 1 : 0, run: mode === 'run' ? 1 : 0, scream: mode === 'scream' || mode === 'grab' ? 1 : 0, grab: mode === 'grab' ? 1 : 0, search: mode === 'search' ? 1 : 0, listen: mode === 'listen' ? 1 : 0 };
    for (const k in T) w[k] = damp(w[k], T[k], k === 'scream' || k === 'grab' ? 14 : 6, dt);
    const run = w.run, stride = lerp(.62, 1.2, run), mv = clamp(speed / .6, 0, 1);
    const pp = this.phase; this.phase += speed / stride * Math.PI * dt;
    if (Math.floor(pp / Math.PI) !== Math.floor(this.phase / Math.PI) && speed > .05) this.onStep?.();
    const p = this.phase, s = Math.sin(p), c = Math.cos(p), br = Math.sin(t * 1.5), a = mv;
    const set = (n, x, y = 0, z = 0) => { b[n].rotation.set(x, y, z); };
    // twitch: sudden small head snaps
    if (Math.random() < dt * (.35 + w.search)) this.jit = (Math.random() - .5) * .5; this.jit *= Math.exp(-dt * 7);
    const limp = a * (1 - run) * .05 * Math.max(0, s);
    const lean = lerp(.10, .2, run) + w.search * .05 + w.grab * .04;
    set('root', .05 + run * .12, s * .06 * a, c * .035 * a);
    b.root.position.set(this.rest.x + c * .018 * a, this.rest.y - .035 - run * .05 - limp + Math.abs(c) * .022 * a - w.grab * .02, this.rest.z);
    set('spine05', lean, -s * .05 * a, -c * .02 * a); set('spine04', lean, -s * .05 * a); set('spine03', lean + br * .008, -s * .04 * a); set('spine02', lean * .9 + br * .012, 0, Math.sin(t * .6) * .015); set('spine01', lean * .8);
    // head counters the hunch and tracks
    let lx = 0, ly = 0;
    if (headWorld) { const v = this.root.worldToLocal(headWorld.clone()); ly = clamp(Math.atan2(v.x, v.z), -1.15, 1.15); lx = clamp(-Math.atan2(v.y - 1.5, Math.hypot(v.x, v.z)), -.7, .7); }
    else if (mode === 'sleep') { lx = .75; ly = .1; } else if (mode === 'search') ly = Math.sin(t * 1.35) * .95; else if (mode === 'listen') { ly = Math.sin(t * .8) * .5; } else ly = Math.sin(t * .47) * .22;
    this.look.x = damp(this.look.x, lx, 7, dt); this.look.y = damp(this.look.y, ly, mode === 'search' ? 4 : 7, dt);
    const nk = -(lean * 4.7 + .05 + run * .12) * .235, tilt = .1 + w.listen * .38 + this.jit * .5 + Math.sin(t * .37) * .05 - w.grab * .2;
    set('neck01', .34 + nk * .6 + this.look.x * .2, this.look.y * .22); set('neck02', nk + this.look.x * .2, this.look.y * .2); set('neck03', nk + this.look.x * .2, this.look.y * .2);
    set('head', nk * 1.25 - .08 - w.grab * .34 + this.look.x * .4 + this.jit * .3 + (w.scream ? Math.sin(t * 47) * .018 * w.scream : 0), this.look.y * .38 + this.jit, tilt);
    set('jaw', w.scream * .16 + w.search * .02);
    // legs
    const kick = lerp(.42, .72, run) * a, kn = lerp(.45, .75, run) * a;
    for (const [S, q] of [['L', s], ['R', -s]]) { const qc = S === 'L' ? c : -c; const crouch = .1 + run * .2;
      set('upperleg01_' + S, -q * kick * .75 - crouch - .1, 0, 0); set('lowerleg01_' + S, crouch * 1.7 + Math.max(0, qc) * kn, 0, 0); set('foot_' + S, -crouch * .6 + q * .16 * a - .03, 0, 0); }
    // arms. left carries the lantern, right hangs like a claw / reaches when hunting
    const g = Math.max(w.grab, run * .92), sw = s * .22 * a * (1 - run);
    const aL = clamp(w.grab, 0, 1), R = g;
    set('clavicle_L', 0, 0, .06); set('clavicle_R', 0, -.1 * R, -.06 - .1 * R);
    set('shoulder01_L', 0); set('shoulder01_R', 0);
    set('upperarm01_L', lerp(-.55 + sw * .3, -1.45, aL), lerp(.1, -.35, aL), lerp(-.62, -.45, aL)); set('lowerarm01_L', lerp(-.8, -.35, aL), lerp(-.25, -.1, aL), lerp(-.1, .2, aL)); set('wrist_L', lerp(.25, .1, aL), 0, lerp(-.15,0,aL));
    set('upperarm01_R', lerp(-.12 + sw, -1.42 + s * .1 * run, R), lerp(0, .3, R), lerp(.70, .42, R)); set('lowerarm01_R', lerp(-.5, -.32, R), lerp(.1, .1, R), lerp(-.05, -.2, R)); set('wrist_R', lerp(.25, -.45, R), 0, lerp(.1, 0, R));
    for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) {
      const tw = Math.sin(t * (2.2 + f * .7) + f * 2) * .07 + (w.search + w.scream) * Math.sin(t * 9 + f) * .08;
      const th = f === 1, cl = th ? .1 : [.18, .5, .42][k - 1];
      const hold = th ? .3 : [.95, 1.15, .8][k - 1];
b[`finger${f}-${k}_R`].quaternion.setFromAxisAngle(this.curl[`finger${f}-${k}_R`], (cl + tw) * lerp(1, .9, R)); b[`finger${f}-${k}_L`].quaternion.setFromAxisAngle(this.curl[`finger${f}-${k}_L`], hold); }
    // eyes + face
    const ex = clamp(this.look.x * .3, -.25, .25), ey = clamp(this.look.y * .35 + this.jit * .4, -.4, .4); set('eye_L', ex, ey); set('eye_R', ex, ey - .05);
    this.blinkT -= dt; if (this.blinkT < -.16) this.blinkT = 2 + Math.random() * 5; const bl = this.blinkT < 0 ? 1 - Math.abs(this.blinkT / .08 + 1) : 0;
    w.grin = damp(w.grin, mode === 'search' || mode === 'listen' ? .8 : run > .5 ? .2 : .25 + Math.max(0, Math.sin(t * .23)) * .3, 2, dt);
    this.setMorph('scream', w.scream * (.93 + Math.sin(t * 38) * .06) + run * .5 * (1 - w.scream)); this.setMorph('grin', w.grin * (1 - w.scream)); this.setMorph('mouth', (1 - w.scream) * (1 - run) * (.12 + br * .06)); w.sleep = damp(w.sleep || 0, mode === 'sleep' ? 1 : 0, 3, dt); this.setMorph('blink', Math.max(bl, w.sleep) * (1 - w.scream)); this.setMorph('brow', .35 * (1 - w.scream));
    // lantern hangs straight down from the left fist
    this.root.updateMatrixWorld(true);
    const v = new THREE.Vector3(); b['finger3-2_L'].getWorldPosition(v); this.body.worldToLocal(v); this.lantern.position.copy(v); this.lantern.position.y -= .01; this.lantern.rotation.set(Math.sin(p) * .14 * a, 0, Math.cos(p) * .1 * a + Math.sin(t * 1.1) * .03);
    this.flame.getWorldPosition(this.lightPos); this.flame.scale.set(1, 1.8 + Math.sin(t * 17) * .3 + Math.sin(t * 29) * .2, 1);
  }
  headPos(v) { return this.b.head.getWorldPosition(v); }
}

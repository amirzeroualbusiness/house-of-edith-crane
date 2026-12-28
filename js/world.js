// The house: rooms, walls, stairs, furniture, doors, containers, colliders and pathfinding.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fx, tex } from './gfx.js';
export const BASE = [-3, 0, 3], W = 14, D = 10, SX0 = 5.5, SX1 = 6.6, SZ0 = 3, SZ1 = 7;
const PI = Math.PI;
export const ROOMS = [
  // id, name, level, rects, wall, floor, ceiling
  { id: 'guest', name: 'Guest room', l: 2, r: [0, 5, 5.5, 10], wall: 'wall_ochre', floor: 'floor' },
  { id: 'nursery', name: 'Nursery', l: 2, r: [0, 0, 5.5, 5], wall: 'wall_blue', floor: 'floor' },
  { id: 'edith', name: "Edith's room", l: 2, r: [8.5, 5, 14, 10], wall: 'wall_red', floor: 'floor' },
  { id: 'bath', name: 'Bathroom', l: 2, r: [8.5, 0, 14, 5], wall: 'walltile', floor: 'tile' },
  { id: 'landing', name: 'Upstairs landing', l: 2, r: [5.5, 0, 8.5, 10], wall: 'wall_green', floor: 'floor', stairs: 1 },
  { id: 'kitchen', name: 'Kitchen', l: 1, r: [0, 0, 5.5, 5], wall: 'plaster', floor: 'tile' },
  { id: 'living', name: 'Sitting room', l: 1, r: [0, 5, 5.5, 10], wall: 'wall_red', floor: 'floor' },
  { id: 'dining', name: 'Dining room', l: 1, r: [8.5, 5, 14, 10], wall: 'wall_ochre', floor: 'floor' },
  { id: 'study', name: 'Study', l: 1, r: [8.5, 0, 14, 5], wall: 'wall_green', floor: 'floor' },
  { id: 'hall', name: 'Hall', l: 1, r: [5.5, 0, 8.5, 10], wall: 'wall_green', floor: 'floor', stairs: 1 },
  { id: 'boiler', name: 'Boiler cellar', l: 0, r: [0, 0, 5.5, 10], wall: 'brick', floor: 'concrete' },
  { id: 'shop', name: 'Cellar workshop', l: 0, r: [6.6, 0, 14, 7], wall: 'brick', floor: 'concrete' },
  { id: 'cellar', name: 'Cellar', l: 0, r: [5.5, 7, 14, 10], wall: 'brick', floor: 'concrete' },
  { id: 'cstair', name: 'Cellar stairs', l: 0, r: [5.5, 3, 6.6, 7], wall: 'brick', floor: null },
];
export const roomAt = (l, x, z) => ROOMS.find((r) => r.l === l && x >= r.r[0] && x <= r.r[2] && z >= r.r[1] && z <= r.r[3]);
export const inWell = (x, z) => x > SX0 && x < SX1 && z > SZ0 && z < SZ1;
export function heightAt(l, x, z) {
  if (inWell(x, z)) { if (l === 1) return (SZ1 - z) * .75; if (l === 0) return -(z - SZ0) * .75; }
  return BASE[l];
}
// moving from z0 to z1 inside the stair column can change level
export function crossLevel(l, x, z0, z1) {
  if (x <= SX0 || x >= SX1) return l;
  if (z0 < SZ0 && z1 >= SZ0) { if (l === 1) return 0; if (l === 2) return 1; }
  if (z0 >= SZ0 && z1 < SZ0) { if (l === 1) return 2; if (l === 0) return 1; }
  return l;
}
const std = (o, f) => fx(new THREE.MeshStandardMaterial(o), f);
const N2 = (a, b = a) => new THREE.Vector2(a, b);
function makeMats(q) {
  const M = {};
  const pair = (n, rep, o = {}) => ({ map: tex(n + '.jpg', { rep }), normalMap: tex(n + '_n.jpg', { srgb: false, rep }), ...o });
  for (const [n, r, ro, ns, gr] of [['wall_green', .72, .88, .38, 1], ['wall_red', .72, .88, .38, 1], ['wall_blue', .72, .88, .38, 1.1], ['wall_ochre', .72, .88, .38, 1.1], ['plaster', .45, .9, 1, 1.2], ['walltile', .55, .32, .8, 1.3], ['brick', .42, .92, 1.4, 1], ['floor', .4, .5, .9, .9], ['tile', .5, .4, .8, 1.1], ['concrete', .4, .85, 1, 1.1]])
    M[n] = std({ ...pair(n, [r, r]), roughness: ro, normalScale: N2(ns) }, { arch: 1, grime: gr });
  M.ceil = std({ ...pair('plaster', [.4, .4]), color: 0x8d8678, roughness: .95 }, { arch: 1, grime: 1.4 });
  M.trim = std({ ...pair('wood', [.9, .9]), color: 0xa89a88, roughness: .6 }, { arch: 1, grime: .6 });
  const wood = pair('wood', [1.1, 1.1]);
  M.wood = std({ ...wood, roughness: .48, color: 0xd8c8b8 }); M.woodDark = std({ ...wood, roughness: .42, color: 0x7a6858 }); M.woodPale = std({ ...wood, roughness: .8, color: 0xf0dcc0 }); M.woodPaint = std({ ...wood, map: M.plaster.map, roughness: .6, color: 0x9aa396 });
  M.iron = std({ color: 0x35322f, metalness: .85, roughness: .55 }); M.rust = std({ color: 0x6b3a20, map: M.concrete.map, metalness: .4, roughness: .85 }); M.brass = std({ color: 0x9a7434, metalness: .95, roughness: .35 }); M.steel = std({ color: 0x8d9296, metalness: .9, roughness: .35 });
  M.enamel = std({ color: 0xb9b5a6, map: M.plaster.map, roughness: .28 }); M.black = std({ color: 0x0b0a0a, roughness: .7 });
  M.sheet = std({ ...pair('cloth', [1.2, 1.2]), color: 0x8a8272, roughness: .95, side: THREE.DoubleSide }); M.quilt = std({ ...pair('quilt', [.55, .55]), roughness: .95 }); M.rug = std({ ...pair('rug', [1, 1]), roughness: 1 });
  M.curtain = std({ ...pair('cloth', [1.2, 1.2]), color: 0x5a2a26, roughness: 1, side: THREE.DoubleSide }); M.velvet = std({ ...pair('cloth', [2, 2]), color: 0x4e5a3a, roughness: 1 }); M.leather = std({ ...pair('concrete', [1.5, 1.5]), color: 0x6a3a24, roughness: .5 });
  M.porcelain = std({ color: 0xd8cdb8, roughness: .25 }); M.paper = std({ color: 0xcbb98e, map: M.plaster.map, roughness: 1 }); M.wax = std({ color: 0xd8c8a0, roughness: .6, emissive: 0x4a2408, emissiveIntensity: .7 });
  M.blood = std({ color: 0x2c0504, roughness: .3, map: M.plaster.map, polygonOffset: true, polygonOffsetFactor: -3 }, { frag: `vec2 bq=(vMapUv/.45-.5)*2.; vec3 bw=(uCamW*vec4(-vViewPosition,1.)).xyz; float bn=length(bq)+(fbm(bw*2.6)-.45)*1.3; if(bn>.72) discard; diffuseColor.rgb*=mix(1.,.35,smoothstep(.45,.72,bn));` }); M.water = std({ color: 0x1a0a07, roughness: .05 }); M.mirror = std({ color: 0x5c6260, metalness: 1, roughness: .16 }); M.glass = std({ color: 0x2f4a38, roughness: .08, transparent: true, opacity: .72 });
  M.ember = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, .8, .12) }); M.flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 2.8, .8) }); M.bulb = new THREE.MeshBasicMaterial({ color: 0x1a1712 });
  M.books = []; for (const c of [0x4a1c18, 0x23301f, 0x1e2838, 0x5a4424, 0x2c2320, 0x6b5a3c]) M.books.push(std({ ...pair('cloth', [3, 3]), color: c, roughness: .85 }));
  return M;
}
export class World {
  constructor(scene) {
    this.scene = scene; this.M = makeMats(); this.arch = new Map(); this.furn = new Map(); this.col = [[], [], []]; this.doors = []; this.boxes = {}; this.hides = []; this.lamps = []; this.inter = []; this.spots = {}; this.levelG = [0, 1, 2].map(() => { const g = new THREE.Group(); scene.add(g); return g; });
    this.L = 1; this.xf = new THREE.Matrix4(); this.build(); this.bake(); this.buildNav();
  }
  // ---------- geometry helpers
  quad(mat, p, n, uv, room) {
    const k = this.L + '|' + mat; let b = this.arch.get(k); if (!b) this.arch.set(k, b = { p: [], n: [], u: [], r: [], i: [] });
    const o = b.p.length / 3; for (let i = 0; i < 4; i++) { b.p.push(...p[i]); b.n.push(...n); b.u.push(...uv[i]); b.r.push(...room); }
    const a = new THREE.Vector3(...p[1]).sub(new THREE.Vector3(...p[0])).cross(new THREE.Vector3(...p[2]).sub(new THREE.Vector3(...p[0])));
    if (a.dot(new THREE.Vector3(...n)) > 0) b.i.push(o, o + 1, o + 2, o, o + 2, o + 3); else b.i.push(o, o + 2, o + 1, o, o + 3, o + 2);
  }
  wallBox(x0, y0, z0, x1, y1, z1, mats, rects, trim = 'trim') { // mats {px,nx,pz,nz}
    const R = [x0 - 9, z0 - 9, x1 + 9, z1 + 9];
    const f = (m, r, a, b, c, d, n, U) => this.quad(m || trim, [a, b, c, d], n, U, r || R);
    f(mats.px, rects.px, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0], [[z0, y0], [z0, y1], [z1, y1], [z1, y0]]);
    f(mats.nx, rects.nx, [x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [-1, 0, 0], [[-z0, y0], [-z0, y1], [-z1, y1], [-z1, y0]]);
    f(mats.pz, rects.pz, [x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [0, 0, 1], [[x0, y0], [x0, y1], [x1, y1], [x1, y0]]);
    f(mats.nz, rects.nz, [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [0, 0, -1], [[-x0, y0], [-x0, y1], [-x1, y1], [-x1, y0]]);
    if (mats.top !== 0) f(null, null, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    f(null, null, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
  }
  collide(x0, z0, x1, z1, y0 = 0, y1 = 3, o = {}) { const c = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0: BASE[this.L] + y0, y1: BASE[this.L] + y1, sight: y1 > 1.55, ...o }; this.col[this.L].push(c); return c; }
  wall(axis, c, a, b, ops = []) {
    const T = .07, B = BASE[this.L], H = 3, L = this.L;
    const seg = (s, e, y0, y1, solid = true) => {
      if (e - s < .005) return; const m = (s + e) / 2;
      const side = (d) => axis === 'x' ? roomAt(L, c + d * .3, m) : roomAt(L, m, c + d * .3);
      const p = side(1), n = side(-1), pm = p?.wall || (L ? 'plaster' : 'brick'), nm = n?.wall || (L ? 'plaster' : 'brick');
      if (axis === 'x') this.wallBox(c - T, B + y0, s, c + T, B + y1, e, { px: pm, nx: nm }, { px: p?.r, nx: n?.r }); else this.wallBox(s, B + y0, c - T, e, B + y1, c + T, { pz: pm, nz: nm }, { pz: p?.r, nz: n?.r });
      if (solid) axis === 'x' ? this.collide(c - T, s, c + T, e, y0, y1) : this.collide(s, c - T, e, c + T, y0, y1);
      // skirting board and picture rail
      if (y0 === 0 && L) for (const [d, r] of [[1, p], [-1, n]]) if (r && r.floor) { const g = (h0, h1, t) => axis === 'x' ? this.wallBox(d > 0 ? c + T : c - T - t, B + h0, s, d > 0 ? c + T + t : c - T, B + h1, e, {}, {}) : this.wallBox(s, B + h0, d > 0 ? c + T : c - T - t, e, B + h1, d > 0 ? c + T + t : c - T, {}, {}); g(0, .16, .018); if (y1 > 2.4 && r.id !== 'kitchen' && r.id !== 'bath') g(2.25, 2.29, .02); }
    };
    let p = a; ops.sort((q, r) => q.p - r.p);
    for (const o of ops) {
      const s = o.p - o.w / 2, e = o.p + o.w / 2; seg(p, s, 0, H); seg(s, e, o.h, H, true); if (o.sill) seg(s, e, 0, o.sill);
      if (o.type === 'window') { this.window(axis, c, o); axis === 'x' ? this.collide(c - T, s, c + T, e, o.sill, o.h) : this.collide(s, c - T, e, c + T, o.sill, o.h); }
      else if (o.type === 'door') { this.door(axis, c, o); }
      if (o.type !== 'window' && o.type !== 'none') this.frame(axis, c, o);
      p = e;
    }
    seg(p, b, 0, H);
  }
  frame(axis, c, o) {
    const s = o.p - o.w / 2, e = o.p + o.w / 2, w = .08, t = .095; const B = BASE[this.L];
    const g = (a, b, y0, y1) => axis === 'x' ? this.wallBox(c - t, B + y0, a, c + t, B + y1, b, {}, {}) : this.wallBox(a, B + y0, c - t, b, B + y1, c + t, {}, {});
    g(s - w, s + .015, 0, o.h + w); g(e - .015, e + w, 0, o.h + w); g(s, e, o.h - .015, o.h + w);
  }
  // furniture: at() sets a local frame, then parts are added in it
  at(x, z, ry = 0, y = 0) { this.xf.compose(new THREE.Vector3(x, BASE[this.L] + y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1)); return this; }
  add(mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    g = g.index ? g.toNonIndexed() : g; for (const k in g.attributes) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(this.xf);
    const k = this.L + '|' + mat; if (!this.furn.has(k)) this.furn.set(k, []); this.furn.get(k).push(g); return this;
  }
  static boxG(w, h, d) { const g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv, s = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]], o = Math.abs(w * 7.3 + h * 3.1 + d * 5.7) % 1; for (let i = 0; i < 24; i++) { const [a, b] = s[i >> 2]; const X = u.getX(i) * a + o, Y = u.getY(i) * b + o; a > b * 1.6 ? u.setXY(i, Y, X) : u.setXY(i, X, Y); } return g; }
  box(m, w, h, d, x, y, z, rx, ry, rz) { return this.add(m, World.boxG(w, h, d), x, y, z, rx, ry, rz); }
  soft(m, w, h, d, x, y, z, r = .06, rx, ry, rz) { const g = new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * Math.max(w, d), u.getY(i) * Math.max(h, d)); return this.add(m, g, x, y, z, rx, ry, rz); }
  cyl(m, a, b, h, x, y, z, rx, ry, rz, s = 16) { return this.add(m, new THREE.CylinderGeometry(a, b, h, s), x, y, z, rx, ry, rz); }
  lathe(m, pts, x, y, z, sx = 1, sz = 1) { const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 28); g.scale(sx, 1, sz); g.computeVertexNormals(); return this.add(m, g, x, y, z); }
  leg(m, h, x, z, r = .03) { return this.lathe(m, [[r * .6, 0], [r * .8, .03], [r * .5, .06], [r, h * .3], [r * .6, h * .55], [r * 1.1, h * .72], [r * .7, h * .78], [r * 1.1, h * .82], [r * 1.1, h]], x, 0, z); }
  // rectangular collider given in the local frame
  solid(w, d, h, x = 0, z = 0, o) { const v = [[-w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [w / 2, -d / 2]].map(([a, b]) => new THREE.Vector3(x + a, 0, z + b).applyMatrix4(this.xf)); const X = v.map((q) => q.x), Z = v.map((q) => q.z); this.shadowBlob((Math.min(...X) + Math.max(...X)) / 2, (Math.min(...Z) + Math.max(...Z)) / 2, Math.max(...X) - Math.min(...X), Math.max(...Z) - Math.min(...Z)); return this.collide(Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z), 0, h, o); }
  shadowBlob(x, z, w, d) { (this.blobs ??= []).push([this.L, x, z, w + .5, d + .5]); }
  pos(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.xf); }
  dyn(parts) { // separate moving object built from the same primitives
    const save = this.furn; this.furn = new Map(); const xs = this.xf.clone(); this.xf.identity(); parts(); const g = new THREE.Group();
    for (const [k, l] of this.furn) { const m = new THREE.Mesh(mergeGeometries(l), this.M[k.split('|')[1]] || this.M.wood); m.castShadow = m.receiveShadow = true; g.add(m); }
    this.furn = save; this.xf.copy(xs); return g;
  }
  put(g, x, y, z, ry = 0) { const m = this.xf.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); m.decompose(g.position, g.quaternion, g.scale); this.levelG[this.L].add(g); return g; }
  // ---------- interactive parts
  door(axis, c, o) {
    const w = o.w - .03, h = o.h - .02, mat = o.mat || 'woodDark';
    const g = this.dyn(() => { this.xf.identity(); this.box(mat, w, h, .04, w / 2, h / 2, 0); if (!o.crawl) for (const s of [1, -1]) { for (const [y, hh] of [[.5, .62], [1.42, .86]]) for (const x of [.27, .73]) { this.box(mat, w * .36, hh, .012, w * x, y, s * .024); this.box(mat, w * .27, hh - .1, .014, w * x, y, s * .03); } this.cyl('brass', .026, .026, .02, w - .07, 1, s * .03, PI / 2); this.add('brass', new THREE.SphereGeometry(.03, 14, 10), w - .07, 1, s * .07); this.box('brass', .035, .12, .006, w - .07, .95, s * .024); } });
    const pv = new THREE.Group(); pv.add(g); const B = BASE[this.L], s = o.p - o.w / 2 + .015;
    if (axis === 'x') { pv.position.set(c, B, s); pv.rotation.y = -PI / 2; } else pv.position.set(s, B, c);
    this.levelG[this.L].add(pv); const T = .05;
    const col = axis === 'x' ? this.collide(c - T, s, c + T, s + w, 0, h, { door: true }) : this.collide(s, c - T, s + w, c + T, 0, h, { door: true });
    const d = { id: o.id, name: o.name || 'door', level: this.L, axis, c, p: o.p, w: o.w, pv, base: pv.rotation.y, open: 0, target: 0, dir: 1, col, locked: !!o.locked, key: o.key, gate: o.gate, pos: new THREE.Vector3(axis === 'x' ? c : o.p, B + 1.05, axis === 'x' ? o.p : c) };
    if (o.open) { d.open = d.target = 1; d.dir = o.open; }
    col.d = d; this.doors.push(d); this.applyDoor(d); return d;
  }
  applyDoor(d) { const e = d.open * d.open * (3 - 2 * d.open); d.pv.rotation.y = d.base + d.dir * e * 1.75; d.col.off = d.open > .35; }
  container(id, name, g, move, itemPos, ref) { const c = { id, name, g, open: 0, target: 0, move, item: null, level: this.L, pos: this.pos(...ref), itemPos }; this.boxes[id] = c; this.inter.push({ kind: 'box', c, level: this.L, pos: c.pos, r: 1.7 }); return c; }
  drawer(id, name, w, h, d, x, y, z, mat = 'wood') { // front face at local +z
    const g = this.dyn(() => { this.box(mat, w, h, .025, 0, 0, 0); this.box('woodPale', w - .06, .012, d, 0, -h / 2 + .02, -d / 2); for (const s of [-1, 1]) this.box('woodPale', .012, h * .7, d, s * (w / 2 - .035), -.01, -d / 2); this.box('woodPale', w - .06, h * .7, .012, 0, -.01, -d + .01); for (const s of w > .5 ? [-1, 1] : [0]) this.add('brass', new THREE.SphereGeometry(.017, 12, 8), s * w * .28, 0, .028); });
    this.put(g, x, y, z); const p0 = g.position.clone(), dir = new THREE.Vector3(0, 0, 1).applyQuaternion(g.quaternion);
    return this.container(id, name, g, (k) => g.position.copy(p0).addScaledVector(dir, k * d * .72), [0, -h / 2 + .045, -d * .36], [x, y, z]);
  }
  hinged(id, name, w, h, x, y, z, mat, itemPos, build) { // door plate hinged on its left edge
    const g = this.dyn(() => { this.box(mat, w, h, .03, w / 2, h / 2, 0); build?.(w, h); }); const pv = new THREE.Group(); pv.add(g); this.put(pv, x, y, z); const r0 = pv.quaternion.clone();
    const it = new THREE.Group(); this.put(it, ...itemPos); const c = this.container(id, name, it, (k) => pv.quaternion.copy(r0).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -k * 1.9)), [0, 0, 0], [x + w / 2, y + h / 2, z]); return c;
  }
  hollow(m, w, h, d, t, y = 0, inner = m) { this.box(m, w, t, d, 0, y + t / 2, 0).box(m, w, t, d, 0, y + h - t / 2, 0).box(m, t, h, d, -w / 2 + t / 2, y + h / 2, 0).box(m, t, h, d, w / 2 - t / 2, y + h / 2, 0).box(inner, w, h, t, 0, y + h / 2, -d / 2 + t / 2); return this; }
  hide(name, x, y, z, ry, ex, ez) { const p = this.pos(x, y, z), e = this.pos(ex, 0, ez), f = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)).transformDirection(this.xf); const h = { name, level: this.L, pos: p, exit: e, yaw: Math.atan2(-f.x, -f.z), low: y < .8, room: roomAt(this.L, e.x, e.z) }; this.hides.push(h); this.inter.push({ kind: 'hide', h, level: this.L, pos: new THREE.Vector3(p.x, BASE[this.L] + (y < .8 ? .45 : 1.2), p.z), r: 1.9 }); }
  note(id, x, y, z, ry = 0) { const g = this.dyn(() => { this.box('paper', .15, .003, .2, 0, 0, 0); }); this.put(g, x, y, z, ry); this.inter.push({ kind: 'note', id, level: this.L, pos: this.pos(x, y, z), r: 1.8, g }); }
  spot(name, x, y, z, ry = 0) { const g = new THREE.Group(); this.put(g, x, y, z, ry); this.spots[name] = { g, level: this.L }; }
  lamp(o, x, y, z) { const p = this.pos(x, y, z), r = roomAt(this.L, p.x, p.z) || ROOMS[9]; this.lamps.push({ pos: p, level: this.L, room: r, color: 0xff9a4a, i: 3, dist: 7, flick: .25, seed: Math.random() * 99, ...o }); }
  candle(x, y, z, h = .12, light = null) { this.lathe('brass', [[0, 0], [.05, 0], [.055, .012], [.02, .018], [.018, .035], [0, .035]], x, y, z); this.cyl('wax', .014, .017, h, x, y + .03 + h / 2, z); const g = new THREE.SphereGeometry(.009, 8, 8); g.scale(1, 2.2, 1); this.add('flame', g, x, y + h + .06, z); if (light) this.lamp({ i: 1.6, dist: 5.5, flick: .4, ...light }, x, y + h + .16, z); }
  window(axis, c, o) {
    const inward = c < .1 ? 1 : -1, B = BASE[this.L]; const save = this.xf.clone();
    axis === 'x' ? this.at(c, o.p, inward > 0 ? PI / 2 : -PI / 2) : this.at(o.p, c, inward > 0 ? 0 : PI);
    const w = o.w, h = o.h - o.sill, y = o.sill + h / 2;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.sky ??= new THREE.MeshBasicMaterial({ map: skyTex(), color: 0x8898b8 })); this.put(pane, 0, y, -.03); (this.panes ??= []).push(pane);
    for (const x of [-w / 2, 0, w / 2]) this.box('woodPaint', .045, h, .07, x, y, 0); for (const yy of [0, h / 2, h]) this.box('woodPaint', w, .045, .07, 0, o.sill + yy, 0); this.box('woodPaint', w + .2, .04, .2, 0, o.sill - .02, .1);
    if (o.boards) for (let i = 0; i < 3; i++) this.box('woodPale', w + .35, .15, .025, 0, o.sill + .25 + i * h * .33, .1, 0, 0, (i % 2 ? 1 : -1) * (.06 + i * .04));
    if (this.L === 2 || !o.boards) { for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(.38, h + .45, 26, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 62 + s) * .035); g.computeVertexNormals(); this.add('curtain', g, s * (w / 2 + .05), y - .05, .17); } this.cyl('brass', .012, .012, w + .9, 0, o.h + .17, .17, 0, 0, PI / 2); }
    this.lamp({ color: 0x6f8fd8, i: o.boards ? .7 : 1.5, dist: 6.5, flick: 0, moon: true }, 0, y + .1, .5); this.xf.copy(save);
  }
  // ---------- layout
  build() {
    const door = (p, id, o = {}) => ({ type: 'door', p, w: .92, h: 2.06, id, ...o }), win = (p, o = {}) => ({ type: 'window', p, w: 1.15, h: 2.1, sill: .85, ...o });
    // --- upstairs
    this.L = 2; for (const [x, z] of [[7.6, 5], [2.7, 7.4], [11.2, 2.4]]) this.bulb(x, z); this.floors(['guest', 'nursery', 'edith', 'bath', 'landing']);
    this.wall('x', 0, 0, 10, [win(2.2), win(7.6)]); this.wall('x', 14, 0, 10, [win(2.4, { w: .8, sill: 1.2 }), win(7.9)]); this.wall('z', 0, 0, 14, [win(3.4), win(7.5)]); this.wall('z', 10, 0, 14, [win(11.4)]);
    this.wall('x', 5.5, 0, 10, [door(1.5, 'nursery'), door(8.6, 'guest')]); this.wall('x', 8.5, 0, 10, [door(1.6, 'bath'), door(7.9, 'edith')]);
    this.wall('z', 5, 0, 5.5, [{ type: 'crawl', p: 4.55, w: .8, h: 1.02 }]); this.wall('z', 5, 8.5, 14, [door(10.2, 'bath2')]); this.crawl = { x0: 4.15, x1: 4.95, z: 5, level: 2 };
    this.collide(4.1, 4.9, 5, 5.1, 1.0, 1.1); // low gap: only a crouched player fits
    // balustrade round the stairwell
    this.at(0, 0); for (const [x0, z0, x1, z1] of [[6.6, 3, 6.6, 7], [5.57, 7, 6.6, 7]]) { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / .16); for (let i = 0; i <= n; i++) { const t = i / n; this.lathe('woodDark', [[.016, 0], [.02, .1], [.011, .2], [.022, .45], [.011, .7], [.016, .9]], x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t); } this.box('woodDark', Math.abs(x1 - x0) + .07, .05, Math.abs(z1 - z0) + .07, (x0 + x1) / 2, .92, (z0 + z1) / 2); this.collide(x0 - .03, z0 - .03, x1 + .03, z1 + .03, 0, 1); }
    for (const [x, z] of [[6.6, 3], [6.6, 7]]) { this.box('woodDark', .1, 1.1, .1, x, .55, z); this.add('woodDark', new THREE.SphereGeometry(.07, 14, 10), x, 1.15, z); }
    // guest room
    this.bed(1.15, 6.35, 0, 1.15, 'quilt'); this.nightstand('guestStand', 'nightstand', 2.05, 5.42, 0); this.at(2.05, 5.42).candle(-.1, .62, .02, .1, {}); this.spot('torch', .1, .64, .03, .6);
    this.dresser('guestDresser', 'dresser', 3.1, 9.62, PI); this.wardrobe(.55, 9.35, PI, 1); this.chair(3.9, 5.7, .5); this.rug(2.9, 7.7, 1.9, 1.3); this.painting(5.41, 6.6, -PI / 2, 0); this.note('n1', 0, 0, 0); this.moveLast(3.1, .955, 9.6, .3); this.at(4.6, 9.55).box('leather', .55, .32, .22, 0, .16, 0).box('leather', .14, .04, .04, 0, .35, 0).box('brass', .05, .05, .01, -.15, .24, -.115); this.solid(.55, .22, .35);
    // nursery
    this.crib(3.9, 2.8); this.chest('toyChest', 'toy chest', 1.6, .42, 0); this.rocker(.9, 3.9, 2.2); this.wardrobe(.42, 1.0, PI / 2, 1); this.dresser('nurseryDresser', 'dresser', 3.0, 4.62, PI); this.rug(2.4, 2.4, 1.7, 1.7); this.doll(.92, 3.92, 2.2, .47); this.doll(2.8, 4.62, PI + .3, .95); this.doll(3.25, 4.65, PI - .2, .95); this.horse(2.2, 2.2, .8); this.painting(5.41, 3.6, -PI / 2, 2); this.at(3.35, 4.6).candle(0, .95, 0, .07, { i: 1.1 }); this.spot('bottle1', -.65, .95, 0);
    // Edith's room
    this.bed(12.75, 6.5, 0, 1.7, 'velvet', true); this.nightstand('edithStand', 'bedside drawer', 11.45, 5.42, 0); this.at(11.45, 5.42).candle(0, .62, .05, .13, { i: 2 }); this.vanity('vanity', 'vanity drawer', 9.9, 9.6, PI); this.wardrobe(9.1, 5.45, 0, 1); this.rug(10.9, 7.8, 2.2, 1.6); this.note('n3', 0, 0, 0); this.moveLast(9.55, .80, 9.55, 2.8); this.painting(8.59, 6.6, PI / 2, 1); this.rocker(13.2, 9.2, -2.4);
    // bathroom
    this.bathtub(12.9, 1.0); this.toilet(9.1, 4.45, PI); this.sink(10.6, .42, 0); this.cabinet('bathCab', 'medicine cabinet', 11.62, .16, 0); this.at(10.3, .4).candle(-.02, .87, 0, .09, { i: 1.4 }); this.wardrobe(11.2, 4.6, PI, 0, 'woodPaint'); this.at(12.9, 3.2).box('wood', .4, .03, .3, 0, .42, 0).box('sheet', .3, .06, .24, 0, .47, 0); for (const a of [-.16, .16]) for (const b of [-.11, .11]) this.box('wood', .03, .42, .03, a, .21, b);
    // landing
    this.consoleT('landingTable', 'hall table', 7.9, .32, 0); this.at(7.9, .32).candle(-.3, .8, 0, .13, { i: 2.2, dist: 7 }); this.spot('bottle2', .3, .8, 0); this.painting(8.41, 4.5, -PI / 2, 2); this.painting(8.41, 9.3, -PI / 2, 0); this.sconce(8.43, 5.7, -PI / 2); this.runner(7.55, 5, 1, 8);
    // --- ground floor
    this.L = 1; for (const [x, z] of [[7.6, 5], [2.6, 2.2], [11.2, 2.6]]) this.bulb(x, z); this.floors(['kitchen', 'living', 'dining', 'study', 'hall']);
    this.wall('x', 0, 0, 10, [win(2.4, { boards: 1 }), win(9.2, { w: .8, boards: 1 })]); this.wall('x', 14, 0, 10, [win(2.6, { boards: 1 }), win(7.5, { boards: 1 })]); this.wall('z', 0, 0, 14, [win(3.2, { boards: 1 }), win(11.2, { boards: 1 })]);
    this.wall('z', 10, 0, 14, [win(2.6, { boards: 1 }), { type: 'gap', p: 7.55, w: 1.1, h: 2.15 }, win(11.3, { boards: 1 })]);
    this.wall('x', 5.5, 0, 10, [door(1.5, 'kitchen'), door(8.6, 'living')]); this.wall('x', 8.5, 0, 10, [door(1.6, 'study'), door(7.9, 'dining')]);
    this.wall('z', 5, 0, 5.5, [door(4.6, 'kl', { open: 1 })]); this.wall('z', 5, 8.5, 14, [door(13.1, 'ds')]); this.wall('x', 6.6, 3, 7); this.wall('z', 3, 5.57, 6.53, [door(6.05, 'cellar', { w: .86, name: 'cellar door', locked: true, key: 'cellarKey' })]);
    this.stairs(1); this.frontDoor();
    // hall
    this.clock(8.18, 5.1, -PI / 2); this.consoleT('hallTable', 'hall table', 8.2, 9.2, -PI / 2, .7); this.at(8.2, 9.2).candle(0, .8, .2, .14, { i: 2.4, dist: 7.5 }); this.runner(7.55, 5, 1, 8); this.painting(6.69, 5.6, PI / 2, 1); this.painting(6.69, 4.2, PI / 2, 0); this.at(7.4, .3).box('woodDark', .5, .45, .3, 0, .225, 0); this.solid(.5, .3, .45); this.spot('bottle3', .1, .45, 0); this.at(5.85, 9.7).cyl('woodDark', .02, .02, 1.8, 0, .9, 0); for (let i = 0; i < 5; i++) this.cyl('woodDark', .012, .012, .22, Math.sin(i * 1.26) * .08, 1.7, Math.cos(i * 1.26) * .08, .9 * Math.cos(i * 1.26), 0, -.9 * Math.sin(i * 1.26)); this.lathe('woodDark', [[0, 0], [.2, 0], [.2, .04], [0, .06]], 0, 0, 0); this.coat(0, 1.55, -.02);
    this.sconce(8.43, 3.4, -PI / 2, 2.2);
    // kitchen
    this.kitchen();
    // sitting room
    this.fireplace(.02, 7.0); this.sofa(3.1, 7.2, -PI / 2, 1.75); this.armchair(1.7, 5.75, .5); this.rug(1.75, 7.2, 2.1, 1.5); this.bookcase(3.0, 9.72, PI, 1.1); this.sideboard('livingSide', 'sideboard', 1.8, 9.65, PI); this.wardrobe(5.1, 6.6, -PI / 2, 1); this.radio(1.55, .84, 9.65); this.painting(3.1, 5.09, 0, 1); this.at(1.8, 9.65); this.spot('bottle4', .35, .84, 0); this.note('n2', 0, 0, 0); this.moveLast(2.15, .845, 9.55, 2.9);
    // dining
    this.diningSet(11.1, 7.5); this.sideboard('buffet', 'buffet drawer', 13.62, 9.0, -PI / 2); this.wardrobe(9.1, 9.5, PI, 0); this.painting(11.3, 5.09, 0, 2); this.at(13.6, 8.85).candle(0, .84, .25, .1, { i: 1.4 }); this.spot('bottle5', .02, .84, -.35);
    // study
    this.desk('deskL', 'desk drawer', 'deskR', 11.3, 2.5, 0); this.safe(13.55, .5, 0); this.bookcase(9.6, .28, 0, 1.4); this.bookcase(9.6, 4.72, PI, 1.4); this.bookcase(11.2, 4.72, PI, 1.4); this.mannequin(13.4, 3.9, -2.4); this.rug(11.3, 2.9, 2.2, 1.6); this.painting(12.4, .09, 0, 3); this.wardrobe(13.55, 1.75, -PI / 2, 0);
    // --- cellar
    this.L = 0; for (const [x, z] of [[9.8, 8.4], [8.8, 3], [12.3, 3.5], [3, 5.6]]) this.bulb(x, z); this.floors(['boiler', 'shop', 'cellar']);
    this.wall('x', 0, 0, 10); this.wall('x', 14, 0, 10); this.wall('z', 0, 0, 14); this.wall('z', 10, 0, 14); this.wall('x', 5.5, 0, 10, [door(8.5, 'boiler', { mat: 'woodPale' })]); this.wall('x', 6.6, 0, 7); this.wall('z', 7, 6.6, 14, [door(8.2, 'shop', { mat: 'woodPale' })]); this.wall('z', 3, 5.57, 6.53, [{ type: 'none', p: 6.05, w: .9, h: 3 }]);
    this.stairs(0); this.cellar();
  }
  moveLast(x, y, z, ry) { const n = this.inter[this.inter.length - 1]; n.g.position.set(x, BASE[this.L] + y, z); n.g.rotation.set(0, ry, 0); n.pos = n.g.position.clone(); }
  floors(ids) {
    const B = BASE[this.L];
    for (const id of ids) { const r = ROOMS.find((q) => q.id === id), [a, b, c, d] = r.r; const rects = r.stairs ? [[a, b, c, SZ0], [SX1, SZ0, c, SZ1], [a, SZ1, c, d]] : [[a, b, c, d]];
      const F = (m, y, n, l) => { for (const [x0, z0, x1, z1] of l) this.quad(m, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, n, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], r.r); };
      F(r.floor, B, 1, rects); F(this.L ? 'ceil' : 'floor', B + 2.7, -1, this.L === 1 ? rects : [[a, b, c, d]]); }
    // slab edge at the bottom of each stairwell opening
    if (this.L < 2) this.quad('trim', [[SX0, B + 2.7, SZ1], [SX1, B + 2.7, SZ1], [SX1, B + 3, SZ1], [SX0, B + 3, SZ1]], [0, 0, -1], [[0, 0], [1, 0], [1, .3], [0, .3]], [-9, -9, 30, 30]);
  }
  stairs(l) {
    this.at(0, 0); const n = 16, r = 3 / n, w = SX1 - SX0 - .14, x = (SX0 + SX1) / 2;
    for (let i = 0; i < n; i++) { const z = l === 1 ? SZ1 - (i + .5) * .25 : SZ0 + (i + .5) * .25, top = l === 1 ? (i + 1) * r : 3 - i * r - r * .0, y = l === 1 ? top : 3 - (i) * r; const yy = l === 1 ? y : y - r * .0; const f = l === 1 ? 1 : -1; this.box('wood', w, .035, .29, x, yy - .0175, z + .02 * (l === 1 ? 1 : 1)); this.box('woodDark', w, r, .02, x, yy - r / 2 - .02, z + .115 * (l === 1 ? 1 : 1)); }
    // sloped underside of the upper flight = ceiling of the cellar flight
    if (l === 1) { const g = new THREE.PlaneGeometry(1.1, 5); g.rotateX(PI / 2); this.add('woodDark', g, x, 1.5 - .28, 5, Math.atan(.75)); }
    for (const X of [SX0 + .1, SX1 - .1]) this.cyl('woodDark', .022, .022, 5, X, (l === 1 ? 1.5 : 1.5) + .9, 5, PI / 2 + (l === 1 ? 1 : 1) * Math.atan(.75), 0, 0);
  }
  // ---------- furniture
  bed(x, z, ry, w, cover, posts) { this.at(x, z, ry); const L = 2; this.box('woodDark', w + .1, 1.15, .07, 0, .575, -L / 2 + .1).box('woodDark', w + .1, .62, .07, 0, .31, L / 2 + .02); for (const s of [-1, 1]) this.box('woodDark', .04, .16, L - .1, s * w / 2, .42, .05); this.soft('sheet', w, .2, L - .12, 0, .58, .05, .07); this.soft(cover, w + .1, .16, L * .66, 0, .64, .32, .07); this.soft('sheet', w * .42, .15, .36, w > 1.4 ? -.4 : 0, .73, -.68, .07, .15); if (w > 1.4) this.soft('sheet', w * .42, .15, .36, .4, .73, -.68, .07, .15);
    if (posts) { for (const a of [-1, 1]) for (const b of [-1, 1]) this.lathe('woodDark', [[.045, 0], [.045, .6], [.025, .7], [.04, 1], [.022, 1.4], [.035, 2.1], [0, 2.16]], a * (w / 2 + .05), 0, b * .98); for (const s of [-1, 1]) this.box('woodDark', .05, .05, 2, s * (w / 2 + .05), 2.08, 0); for (const s of [-1, 1]) this.box('woodDark', w, .05, .05, 0, 2.08, s * .98); }
    this.solid(w + .1, L + .1, .72, 0, 0, { under: true }); this.hide('under the bed', 0, .24, .15, x < 7 ? PI / 2 : -PI / 2, (x < 7 ? 1 : -1) * (w / 2 + .42), .35); }
  nightstand(id, n, x, z, ry) { this.at(x, z, ry); this.box('wood', .46, .5, .38, 0, .35, 0).box('wood', .5, .03, .42, 0, .605, 0); for (const a of [-.2, .2]) for (const b of [-.16, .16]) this.box('wood', .035, .12, .035, a, .06, b); this.solid(.46, .38, .62); this.drawer(id, n, .38, .15, .32, 0, .48, .2); this.box('wood', .38, .2, .015, 0, .25, .195); }
  dresser(id, n, x, z, ry) { this.at(x, z, ry); this.box('wood', 1.1, .85, .46, 0, .5, 0).box('wood', 1.16, .035, .5, 0, .94, 0); for (const a of [-.5, .5]) for (const b of [-.18, .18]) this.box('wood', .05, .1, .05, a, .05, b); this.solid(1.1, .46, .95); this.drawer(id, n, 1, .22, .4, 0, .78, .24); for (const y of [.52, .26]) { this.box('wood', 1, .22, .02, 0, y, .238); for (const s of [-.28, .28]) this.add('brass', new THREE.SphereGeometry(.017, 12, 8), s, y, .262); } }
  wardrobe(x, z, ry, tall, m = 'woodDark') { this.at(x, z, ry); const w = .95, h = 2, d = .6; this.hollow(m, w, h, d, .03, .06); this.box(m, w + .08, .06, d + .06, 0, h + .09, 0).box(m, w + .04, .08, d + .02, 0, .04, 0); for (const s of [-1, 1]) { const cx = s * w / 4; this.box(m, .05, h - .06, .03, cx - .195, h / 2 + .06, d / 2).box(m, .05, h - .06, .03, cx + .195, h / 2 + .06, d / 2); for (let i = 0; i < 27; i++) this.box(m, .36, .05, .008, cx, .14 + i * .0705, d / 2, -.3); this.add('brass', new THREE.SphereGeometry(.016, 10, 8), s * .04, 1.05, d / 2 + .03); } this.solid(w, d, 2.05, 0, 0, { sight: true }); this.hide(m === 'iron' ? 'in the locker' : m === 'woodPaint' ? 'in the closet' : 'in the wardrobe', 0, 1.42, .1, 0, 0, .72); }
  chair(x, z, ry, m = 'wood') { this.at(x, z, ry); this.box(m, .42, .035, .42, 0, .45, 0); for (const a of [-.18, .18]) { this.box(m, .035, .45, .035, a, .225, .18); this.box(m, .035, 1, .035, a, .5, -.19, -.06); } for (const y of [.62, .76, .9]) this.box(m, .36, .05, .016, 0, y, -.2 - (y - .5) * .06); for (const a of [-.18, .18]) this.box(m, .02, .02, .36, a, .2, 0); this.solid(.42, .42, .5); }
  sconce(x, z, ry, i = 2.6) { this.at(x, z, ry); this.box('brass', .07, .2, .015, 0, 1.62, .01).cyl('brass', .008, .008, .12, 0, 1.6, .07, Math.PI / 2); this.candle(0, 1.6, .13, .1, { i, dist: 6.5 }); }
  rug(x, z, w, d) { this.at(x, z); const g = new THREE.PlaneGeometry(w, d); g.rotateX(-PI / 2); this.add('rug', g, 0, .008, 0); }
  runner(x, z, w, d) { for (let i = 0; i < 3; i++) { this.at(x, z - d / 2 + (i + .5) * d / 3); const g = new THREE.PlaneGeometry(w, d / 3); g.rotateX(-PI / 2); this.add('rug', g, 0, .008, 0); } }
  painting(x, z, ry, k) { this.at(x, z, ry); const w = .56, h = .74, y = 1.62; for (const s of [-1, 1]) { this.box('brass', .05, h + .1, .04, s * (w / 2 + .02), y, .01); this.box('brass', w + .1, .05, .04, 0, y + s * (h / 2 + .02), .01); } this.mats2 ??= [0, 1, 2, 3].map((i) => std({ map: tex(`portrait${i}.jpg`), roughness: .45 })); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mats2[k]); m.receiveShadow = true; this.put(m, 0, y, .012); }
  crib(x, z) { this.at(x, z); for (const a of [-.35, .35]) { for (let i = 0; i <= 10; i++) this.cyl('woodPaint', .011, .011, .62, a, .62, -.6 + i * .12, 0, 0, 0, 8); this.box('woodPaint', .04, .04, 1.28, a, .94, 0).box('woodPaint', .04, .05, 1.28, a, .32, 0); } for (const b of [-.64, .64]) this.box('woodPaint', .74, .95, .035, 0, .56, b); this.soft('sheet', .66, .1, 1.2, 0, .4, 0, .04); this.soft('sheet', .3, .16, .5, .03, .5, .1, .08); this.solid(.76, 1.3, 1); this.at(x, z); this.cyl('iron', .004, .004, .7, 0, 2.35, 0); for (let i = 0; i < 5; i++) { const a = i * 1.257; this.cyl('iron', .002, .002, .3, Math.cos(a) * .2, 1.86, Math.sin(a) * .2); this.add('porcelain', new THREE.SphereGeometry(.035, 10, 8), Math.cos(a) * .2, 1.7, Math.sin(a) * .2); this.box('iron', .2, .006, .006, Math.cos(a) * .1, 2.01, Math.sin(a) * .1, 0, -a); } }
  chest(id, n, x, z, ry) { this.at(x, z, ry); const w = .9, h = .46, d = .5; this.box('woodPale', w, .03, d, 0, .03, 0); for (const s of [-1, 1]) this.box('woodPale', .03, h, d, s * w / 2, h / 2, 0).box('woodPale', w, h, .03, 0, h / 2, s * d / 2); for (const s of [-.3, .3]) this.box('iron', .05, h, .01, s, h / 2, d / 2 + .02); this.solid(w, d, .52); const g = this.dyn(() => { this.box('woodPale', w + .04, .04, d + .04, 0, .02, d / 2); for (const s of [-.3, .3]) this.box('iron', .05, .01, d + .05, s, .045, d / 2); }); const pv = new THREE.Group(); pv.add(g); this.put(pv, 0, h, -d / 2); const q = pv.quaternion.clone(); const it = new THREE.Group(); this.put(it, .05, .07, .03); this.container(id, n, it, (k) => pv.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -k * 1.35)), [0, 0, 0], [0, h, .2]); }
  rocker(x, z, ry) { this.at(x, z, ry); const m = 'woodDark'; this.box(m, .5, .035, .46, 0, .42, 0); for (const s of [-1, 1]) { this.add(m, new THREE.TorusGeometry(.75, .02, 6, 20, 1), s * .23, .77, 0, 0, PI / 2, 0); const g = null; this.box(m, .035, .42, .035, s * .23, .22, .18).box(m, .035, .42, .035, s * .23, .22, -.18).box(m, .035, .8, .035, s * .23, .8, -.26, -.16).box(m, .05, .025, .46, s * .25, .66, -.02).box(m, .03, .25, .03, s * .25, .54, .18); } for (let i = -3; i <= 3; i++) this.box(m, .02, .7, .015, i * .06, .8, -.265, -.16); this.box(m, .5, .09, .03, 0, 1.18, -.32, -.16); this.solid(.55, .75, .55); }
  doll(x, z, ry, y) { this.at(x, z, ry, y); this.lathe('sheet', [[.0, 0], [.08, 0], [.055, .08], [.035, .15], [.02, .17]], 0, 0, 0); const g = new THREE.SphereGeometry(.045, 18, 14); g.scale(1, 1.12, 1); this.add('porcelain', g, 0, .21, 0, 0, 0, .18); this.add('woodDark', new THREE.SphereGeometry(.049, 16, 10, 0, 6.3, 0, 1.5), 0, .218, -.007, -.35, 0, .18); for (const s of [-1, 1]) { this.add('black', new THREE.SphereGeometry(.0085, 8, 8), s * .017, .215, .042); this.cyl('porcelain', .01, .012, .1, s * .055, .1, .03, -.9, 0, s * .4, 8); this.cyl('porcelain', .014, .014, .1, s * .03, .015, .09, PI / 2, 0, 0, 8); } }
  horse(x, z, ry) { this.at(x, z, ry); const m = 'woodPale'; const g = new THREE.CapsuleGeometry(.11, .34, 6, 14); g.rotateX(PI / 2); this.add(m, g, 0, .5, 0); for (const s of [-1, 1]) { for (const b of [-1, 1]) this.cyl(m, .025, .03, .42, s * .1, .26, b * .2, b * -.25, 0, s * .15); this.add('woodDark', new THREE.TorusGeometry(.9, .018, 6, 20, .85), s * .14, .92, 0, 0, PI / 2, 0); } this.soft(m, .12, .34, .16, 0, .72, .26, .05, .55); this.soft(m, .11, .13, .27, 0, .88, .4, .05, .3); this.box('curtain', .02, .28, .06, 0, .8, .2, .55); this.box('leather', .2, .03, .2, 0, .62, -.02); this.solid(.3, .8, .9); }
  consoleT(id, n, x, z, ry, w = .95) { this.at(x, z, ry); this.box('woodDark', w, .035, .36, 0, .785, 0).box('woodDark', w - .08, .14, .3, 0, .7, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) this.leg('woodDark', .7, a * (w / 2 - .07), b * .13, .028); this.solid(w, .36, .8); this.drawer(id, n, w * .5, .11, .24, 0, .7, .16, 'woodDark'); }
  vanity(id, n, x, z, ry) { this.at(x, z, ry); this.box('wood', 1.1, .035, .48, 0, .78, 0).box('wood', 1, .16, .42, 0, .68, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) this.leg('wood', .6, a * .46, b * .17); this.drawer(id, n, .5, .13, .34, 0, .68, .22); const g = new THREE.CircleGeometry(.3, 40); g.scale(.85, 1.15, 1); this.add('mirror', g, 0, 1.24, -.18); const t = new THREE.TorusGeometry(.3, .022, 8, 40); t.scale(.86, 1.16, 1); this.add('brass', t, 0, 1.24, -.18); this.candle(.42, .8, -.02, .1, { i: 1.5 }); this.lathe('porcelain', [[0, 0], [.04, 0], [.05, .05], [.02, .09], [.03, .11]], -.42, .8, 0); this.box('woodDark', .16, .09, .12, .15, .84, -.05); this.solid(1.1, .48, .8); }
  bathtub(x, z) { this.at(x, z); const o = [[0, .14], [.3, .14], [.38, .2], [.43, .5], [.46, .62], [.48, .635], [.46, .65], [.43, .62], [.39, .5], [.33, .24], [0, .22]]; this.lathe('enamel', o, 0, 0, 0, 1.85, .88); for (const a of [-1, 1]) for (const b of [-1, 1]) this.add('brass', new THREE.SphereGeometry(.05, 10, 8), a * .5, .08, b * .22); const g = new THREE.CircleGeometry(.4, 30); g.rotateX(-PI / 2); g.scale(1.85, 1, .88); this.add('water', g, 0, .5, 0); this.cyl('brass', .018, .018, .5, .75, .85, -.25).cyl('brass', .016, .016, .2, .68, 1.08, -.2, 0, .5, PI / 2); this.solid(1.75, .84, .66); const b = new THREE.CircleGeometry(.6, 30); b.rotateX(-PI / 2); b.scale(1.2, 1, .7); this.add('blood', b, -.2, .005, .75); }
  toilet(x, z, ry) { this.at(x, z, ry); this.lathe('enamel', [[0, 0], [.13, 0], [.1, .15], [.17, .34], [.2, .39], [.17, .4], [.13, .33], [0, .2]], 0, 0, .08, 1, 1.25); this.soft('enamel', .4, .36, .18, 0, .62, -.22, .03).box('enamel', .43, .03, .2, 0, .815, -.22); this.box('woodDark', .38, .42, .025, 0, .62, -.08, -.12); this.solid(.42, .62, .8); }
  sink(x, z, ry) { this.at(x, z, ry); this.cyl('enamel', .07, .11, .72, 0, .36, -.05); this.soft('enamel', .58, .15, .44, 0, .79, 0, .05); const g = new THREE.CircleGeometry(.17, 24); g.rotateX(-PI / 2); g.scale(1.2, 1, .8); this.add('black', g, 0, .868, .04); for (const s of [-.12, .12]) this.cyl('brass', .012, .015, .07, s, .9, -.15); this.cyl('brass', .012, .012, .14, 0, .93, -.12, 1.1); this.box('mirror', .5, .66, .012, 0, 1.55, -.33).box('woodPaint', .56, .72, .01, 0, 1.55, -.338); this.solid(.58, .44, .88); }
  cabinet(id, n, x, z, ry) { this.at(x, z, ry, 1.25); const w = .46, h = .56; this.hollow('woodPaint', w, h, .16, .02); this.box('woodPaint', w - .04, .012, .13, 0, .28, 0); for (const [a, b] of [[-.12, 0], [-.05, 0], [.12, 0]]) this.cyl('glass', .017, .02, .09, a, .34, b); this.hinged(id, n, w, h, -w / 2, 0, .09, 'woodPaint', [.05, .04, .01], (W1, H1) => this.box('mirror', W1 - .09, H1 - .09, .005, W1 / 2, H1 / 2, .017)); }
  clock(x, z, ry) { this.at(x, z, ry); const m = 'woodDark'; this.box(m, .5, .42, .3, 0, .21, 0).box(m, .36, .95, .22, 0, .88, 0).box(m, .48, .5, .28, 0, 1.6, 0).box(m, .54, .05, .32, 0, 1.87, 0); this.lathe(m, [[0, .12], [.03, .09], [.02, .05], [.05, 0]], 0, 1.9, 0); this.box('black', .22, .74, .01, 0, .9, .112); this.cyl('brass', .006, .006, .55, 0, .98, .12).cyl('brass', .06, .06, .012, 0, .68, .125, PI / 2); for (const s of [-.07, .07]) this.cyl('brass', .02, .02, .16, s, .95, .12); this.solid(.5, .3, 1.95); this.clockFace = new THREE.Mesh(new THREE.CircleGeometry(.2, 48), std({ roughness: .5 })); this.put(this.clockFace, 0, 1.6, .145); this.add('brass', new THREE.TorusGeometry(.205, .014, 8, 48), 0, 1.6, .145); this.inter.push({ kind: 'clock', level: this.L, pos: this.pos(0, 1.6, .15), r: 1.9 }); }
  setClock(h, m) { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#c9bb95'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(80,55,25,${Math.random() * .09})`; g.beginPath(); g.arc(Math.random() * 512, Math.random() * 512, Math.random() * 26, 0, 7); g.fill(); } g.translate(256, 256); g.fillStyle = g.strokeStyle = '#1c1510'; for (let i = 0; i < 60; i++) { g.save(); g.rotate(i * PI / 30); g.fillRect(i % 5 ? -1.5 : -4, -238, i % 5 ? 3 : 8, 18); g.restore(); } g.font = 'bold 48px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((s, i) => { g.save(); g.rotate(i * PI / 6); g.fillText(s, 0, -186); g.restore(); }); const hand = (a, l, w) => { g.save(); g.rotate(a); g.beginPath(); g.moveTo(-w, 34); g.lineTo(-w * .7, 0); g.lineTo(0, -l); g.lineTo(w * .7, 0); g.lineTo(w, 34); g.fill(); g.restore(); }; hand((h % 12 + m / 60) * PI / 6, 118, 13); hand(m * PI / 30, 192, 8); g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.clockFace.material.map?.dispose(); this.clockFace.material.map = t; this.clockFace.material.needsUpdate = true; this.clockCanvas = c; }
  coat(x, y, z) { this.lathe('leather', [[.02, .1], [.12, .04], [.17, -.2], [.2, -.7], [.24, -1.05]], x, y, z, 1, .55); this.lathe('woodDark', [[0, .1], [.09, .09], [.1, .01], [.18, 0], [.18, -.01], [0, 0]], x, y + .22, z); }
  kitchen() {
    this.at(0, 0); const cnt = (x, z, ry, w, id, n) => { this.at(x, z, ry); this.box('woodPaint', w, .82, .56, 0, .43, 0).box('woodPale', w + .02, .04, .62, 0, .87, .01); for (let i = 0; i < Math.round(w / .5); i++) { const c = -w / 2 + .25 + i * .5; this.box('woodPaint', .44, .5, .02, c, .32, .285); this.add('brass', new THREE.SphereGeometry(.014, 8, 8), c + .16, .45, .305); if (i || !id) this.box('woodPaint', .44, .15, .02, c, .71, .285); } this.solid(w, .56, .9); if (id) this.drawer(id, n, .44, .15, .42, -w / 2 + .25, .71, .29, 'woodPaint'); };
    cnt(1.35, .36, 0, 1.5, 'kitA', 'kitchen drawer'); this.box('enamel', .5, .02, .4, .35, .895, 0).box('black', .42, .01, .32, .35, .905, 0).cyl('brass', .012, .012, .26, .35, 1.02, -.2); this.cyl('porcelain', .1, .06, .02, -.3, .905, .05).cyl('porcelain', .1, .06, .02, -.3, .925, .05); this.spot('bottle6', -.55, .89, .05); this.spot('drops', -.05, .89, .12);
    // stove
    this.at(2.6, .4); this.box('iron', .8, .8, .62, 0, .46, 0).box('iron', .86, .04, .68, 0, .88, 0).box('iron', .34, .34, .02, -.18, .5, .32).box('iron', .24, .34, .02, .22, .5, .32).cyl('iron', .07, .07, 1.8, .2, 1.8, -.2); this.box('ember', .26, .035, .012, -.18, .36, .33); this.lathe('iron', [[0, 0], [.13, 0], [.14, .16], [.135, .16], [.12, .02], [0, .02]], -.2, .9, 0); this.solid(.86, .66, .9); this.lamp({ i: 1, color: 0xff6a20, dist: 4, flick: .5 }, -.18, .4, .6);
    // fridge
    this.at(4.75, .42); this.hollow('enamel', .72, 1.6, .62, .05, .05); for (const y of [.55, .95, 1.3]) this.box('steel', .62, .01, .5, 0, y, 0); this.solid(.72, .62, 1.66); this.hinged('fridge', 'icebox', .72, 1.6, -.36, .05, .33, 'enamel', [.1, .97, .1], (w, h) => this.box('steel', .03, .3, .05, w - .07, h * .55, .04)); this.at(4.75, .42); this.lathe('porcelain', [[0, 0], [.06, 0], [.14, .05], [.13, .055], [0, .012]], 0, .565, .02); this.soft('leather', .16, .08, .12, 0, .62, .02, .04);
    // table
    this.at(2.5, 2.9); this.box('woodPale', 1.5, .05, .85, 0, .75, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) this.leg('woodPale', .73, a * .66, b * .34, .04); this.solid(1.5, .85, .78); this.box('steel', .25, .004, .05, .1, .78, .1, 0, .4).box('woodDark', .12, .02, .03, .25, .785, .035, 0, .4); const g = new THREE.CircleGeometry(.2, 24); g.rotateX(-PI / 2); this.add('blood', g, .05, .777, .05); this.soft('leather', .22, .09, .14, -.12, .82, .1, .045); this.candle(-.5, .775, -.1, .12, { i: 2, dist: 6.5 }); this.chair(2.1, 3.65, PI - .2, 'woodPale'); this.chair(3.9, 2.8, -PI / 2 + .5, 'woodPale');
    // hanging rail, hooks
    this.at(1.35, .12); this.box('iron', 1.4, .02, .02, 0, 1.75, .05); for (let i = 0; i < 6; i++) { this.box('steel', .05, .2, .004, -.55 + i * .22, 1.6, .06, 0, 0, .03 * i).box('woodDark', .022, .1, .015, -.55 + i * .22, 1.72, .06); }
    this.wardrobe(.42, 4.3, PI / 2, 0, 'woodPaint');
  }
  fireplace(x, z) { this.at(x, z, PI / 2); this.box('brickF', .3, 1.1, .34, -.6, .55, .17).box('brickF', .3, 1.1, .34, .6, .55, .17).box('brickF', 1.5, .3, .34, 0, 1.2, .17).box('brickF', .95, 2.7, .2, 0, 1.35, .05).box('woodDark', 1.7, .07, .44, 0, 1.38, .2); this.box('black', .9, 1.05, .02, 0, .52, .16); this.box('brickF', 1.5, .05, .6, 0, .025, .3); for (let i = 0; i < 4; i++) this.cyl('woodDark', .05, .055, .5, 0, .13 + (i > 2 ? .1 : 0), .2 + (i % 3) * .08, 0, .2 * i, PI / 2 + .05 * i); this.box('ember', .5, .03, .2, 0, .085, .26); this.solid(1.5, .5, 1.4, 0, .22); this.lamp({ i: 4.5, color: 0xff7a2c, dist: 8, flick: .55 }, 0, .45, .75); this.fire = this.pos(0, .3, .25); this.candle(-.6, 1.42, .2, .13); this.candle(.62, 1.42, .2, .08); this.lathe('porcelain', [[0, 0], [.05, 0], [.09, .1], [.04, .2], [.05, .24]], 0, 1.42, .2); }
  sofa(x, z, ry, w) { this.at(x, z, ry); const m = 'velvet'; this.soft(m, w, .24, .8, 0, .28, 0, .06); for (const s of [-1, 1]) { this.soft(m, w / 2 - .14, .16, .62, s * (w / 4 - .06), .46, .06, .06); this.soft(m, .2, .5, .82, s * (w / 2 - .02), .4, 0, .09); this.soft(m, w / 2 - .1, .5, .2, s * (w / 4 - .05), .72, -.3, .08, -.15); } for (const a of [-1, 1]) for (const b of [-1, 1]) this.box('woodDark', .06, .16, .06, a * (w / 2 - .08), .08, b * .32); this.solid(w + .15, .85, .95); }
  armchair(x, z, ry) { this.sofa(x, z, ry, .85); }
  bookcase(x, z, ry, w) { this.at(x, z, ry); this.hollow('woodDark', w, 2.05, .34, .03); let k = Math.floor(x * 7 + z * 3); for (let s = 0; s < 5; s++) { const y = .03 + s * .4; this.box('woodDark', w - .06, .025, .3, 0, y, 0); let X = -w / 2 + .05; while (X < w / 2 - .1) { k++; const r = (Math.sin(k * 127.1) * 43758.5) % 1, q = Math.abs(r), t = .02 + q * .035, h = .2 + q * .13; if (q > .9) { X += .1; continue; } this.box('book' + (k % 6), t, h, .19 + q * .05, X + t / 2, y + .015 + h / 2, .02, 0, 0, q > .8 ? .15 : 0); X += t + .003 + (q > .8 ? .04 : 0); } } this.solid(w, .34, 2.1); }
  sideboard(id, n, x, z, ry) { this.at(x, z, ry); this.box('wood', 1.3, .7, .44, 0, .43, 0).box('wood', 1.36, .035, .48, 0, .82, 0); for (const a of [-.58, .58]) for (const b of [-.17, .17]) this.box('wood', .05, .1, .05, a, .05, b); for (const s of [-1, 1]) { this.box('wood', .58, .42, .02, s * .31, .32, .225).box('woodDark', .46, .3, .012, s * .31, .32, .235); this.add('brass', new THREE.SphereGeometry(.016, 8, 8), s * .07, .35, .245); } this.box('wood', .58, .15, .02, .31, .68, .225); this.drawer(id, n, .58, .15, .36, -.31, .68, .23); this.solid(1.3, .44, .84); }
  radio(x, y, z) { this.at(x, z, PI, y); this.soft('wood', .42, .28, .2, 0, .14, 0, .04); this.box('sheet', .22, .18, .01, -.06, .15, .1); for (const q of [.07, .18]) this.cyl('brass', .018, .018, .02, .13, q, .105, PI / 2); this.inter.push({ kind: 'radio', level: this.L, pos: this.pos(0, .15, .1), r: 1.8 }); }
  diningSet(x, z) { this.at(x, z); this.box('sheet', 1.5, .015, 2.5, 0, .775, 0).box('woodDark', 1.4, .05, 2.4, 0, .74, 0); for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(2.5, .34, 40, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 16) * .025 * (1 - (p.getY(i) + .17) / .34)); g.computeVertexNormals(); this.add('sheet', g, s * .755, .61, 0, 0, s * PI / 2, 0); const e = new THREE.PlaneGeometry(1.5, .34); this.add('sheet', e, 0, .61, s * 1.255, 0, s > 0 ? 0 : PI, 0); } for (const a of [-1, 1]) for (const b of [-1, 1]) this.leg('woodDark', .72, a * .6, b * 1.1, .045); this.solid(1.5, 2.5, .8);
    for (const [a, b] of [[0, 0], [0, .75], [0, -.75]]) for (const s of [-1, 1]) { this.lathe('porcelain', [[0, 0], [.07, .004], [.12, .018], [.115, .02], [0, .01]], s * .5, .783, b); this.box('steel', .012, .003, .17, s * .5 - .15, .786, b); }
    this.lathe('porcelain', [[0, 0], [.035, 0], [.05, .05], [.046, .05], [.03, .008], [0, .008]], .45, .786, 1.0); this.inter.push({ kind: 'tea', level: 1, pos: this.pos(.45, .84, 1.0), r: 1.9 }); this.tea = this.pos(1.35, 0, 1.0); this.candle(0, .783, .35, .18, { i: 2.4, dist: 7 }); this.candle(.05, .783, -.4, .13); this.candle(-.12, .783, .05, .22);
    // three guests who never left, under dust sheets
    for (const [a, b, r] of [[-1.05, -.75, PI / 2], [-1.05, .25, PI / 2 + .15], [0, -1.62, 0]]) { this.chair(x + a, z + b, r, 'woodDark'); this.at(x + a, z + b, r); this.ghost(); }
    this.chair(x + 1.05, z - .4, -PI / 2, 'woodDark'); this.at(x, z); this.hide('under the table', 0, .42, -.2, PI / 2, 1.15, -1.0); }
  ghost() { const g = new THREE.SphereGeometry(1, 48, 40), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); const a = Math.atan2(X, Z), t = (1 - Y) / 2; let r, y, zz = 0; if (t < .22) { const k = t / .22; r = .115 * Math.sqrt(Math.max(0, 1 - (1 - k) ** 2)) + .005; y = 1.34 - .2 * k; zz = .05; } else if (t < .4) { const k = (t - .22) / .18; r = .12 + .11 * k; y = 1.14 - .12 * k; zz = .05 - .05 * k; } else { const k = (t - .4) / .6; r = .23 + .13 * k + Math.sin(a * 9) * .028 * k + Math.sin(a * 5 + 1) * .02 * k; y = 1.02 - .95 * k; } const L = Math.hypot(X, Z) || 1; const bk = Z < 0 && y < 1.08 ? 1 + .42 * Math.min(1, (1.08 - y) * 8) * (-Z / L) : 1; p.setXYZ(i, X / L * r * (y < 1.06 && y > .4 ? 1.22 : 1.15), y, Z / L * r * bk * (t > .5 ? 1.12 : 1) + zz + (t > .4 ? Math.max(0, Math.cos(a)) * .13 * Math.min(1, (t - .4) * 5) : 0)); } g.computeVertexNormals(); this.add('sheet', g, 0, 0, 0); }
  desk(idA, n, idB, x, z, ry) { this.at(x, z, ry); this.box('woodDark', 1.5, .045, .75, 0, .77, 0); for (const s of [-1, 1]) this.box('woodDark', .4, .74, .66, s * .53, .38, 0); this.box('leather', 1.1, .004, .5, 0, .795, 0); this.solid(1.5, .75, .8); this.drawer(idA, n, .34, .16, .45, -.53, .62, .34, 'woodDark'); this.drawer(idB, n, .34, .16, .45, .53, .62, .34, 'woodDark'); for (const s of [-1, 1]) this.box('woodDark', .34, .36, .02, s * .53, .3, .335); this.candle(.6, .793, -.2, .15, { i: 2.2, dist: 6.5 });
    this.soft('iron', .34, .1, .3, -.3, .84, -.1, .03); for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) this.cyl('porcelain', .011, .011, .02, -.42 + i * .034, .87 + r * .014, .03 - r * .04, 0, 0, 0, 8); this.cyl('iron', .025, .025, .36, -.3, .92, -.17, 0, 0, PI / 2); this.box('paper', .2, .16, .002, -.3, 1.0, -.19, -.2); this.note('n4', .12, .797, .08, .3); this.chair(x - .05, z + .85, PI, 'woodDark'); }
  safe(x, z, ry) { this.at(x, z, ry); this.hollow('iron', .6, .7, .5, .05, .02, 'black'); this.solid(.6, .5, .74); const g = this.dyn(() => { this.box('iron', .58, .68, .06, .29, .34, 0); this.cyl('brass', .07, .075, .035, .3, .38, .045, PI / 2); this.cyl('steel', .012, .012, .16, .3, .2, .05, 0, 0, PI / 2); this.box('brass', .16, .05, .005, .3, .56, .033); }); const pv = new THREE.Group(); pv.add(g); this.put(pv, -.29, .03, .27); const q = pv.quaternion.clone(); const it = new THREE.Group(); this.put(it, 0, .1, .05); this.safeBox = { id: 'safe', name: 'safe', g: it, open: 0, target: 0, locked: true, item: null, level: 1, itemPos: [0, 0, 0], move: (k) => pv.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -k * 1.9)) }; this.safeBox.pos = this.pos(0, .4, .3); this.boxes.safe = this.safeBox; this.inter.push({ kind: 'safe', c: this.safeBox, level: 1, pos: this.safeBox.pos, r: 1.8 }); }
  mannequin(x, z, ry) { this.at(x, z, ry); this.cyl('woodDark', .02, .02, .8, 0, .4, 0); this.lathe('woodDark', [[0, 0], [.2, 0], [.18, .04], [0, .05]], 0, 0, 0); this.lathe('sheet', [[.0, .72], [.14, .73], [.17, .85], [.115, 1.08], [.16, 1.28], [.17, 1.36], [.06, 1.45], [.045, 1.53], [0, 1.54]], 0, 0, 0, 1, .75); this.add('woodDark', new THREE.SphereGeometry(.03, 10, 8), 0, 1.56, 0); this.solid(.35, .35, 1.5); }
  frontDoor() {
    const x = 7.55, z = 10, w = 1.06; this.at(x, z, PI);
    const g = this.dyn(() => { this.box('woodDark', w, 2.12, .06, w / 2, 1.06, 0); for (const s of [1, -1]) for (const [y, h] of [[.45, .6], [1.1, .5], [1.7, .5]]) for (const q of [.27, .73]) this.box('woodDark', w * .36, h, .02, w * q, y, s * .035).box('woodDark', w * .28, h - .1, .03, w * q, y, s * .035); this.add('brass', new THREE.SphereGeometry(.035, 14, 10), w - .09, 1.0, .08); this.box('brass', .07, .16, .012, w - .09, 1.16, .036); this.box('black', .012, .04, .014, w - .09, 1.15, .037); });
    const pv = new THREE.Group(); pv.add(g); this.put(pv, -w / 2, 0, 0); this.front = { pv, q: pv.quaternion.clone(), planks: [], open: 0 };
    this.collide(x - .55, 9.95, x + .55, 10.05, 0, 2.2);
    for (const [y, r] of [[.72, .05], [1.2, -.07], [1.68, .04]]) { const p = this.dyn(() => { this.box('woodPale', 1.5, .17, .035, 0, 0, 0); for (const s of [-.66, .66]) for (const q of [-.04, .04]) this.cyl('iron', .009, .009, .01, s, q, .02, PI / 2, 0, 0, 8); }); this.put(p, 0, y, .12); p.rotateZ(r); this.front.planks.push(p); }
    const ch = this.dyn(() => { for (let i = 0; i < 17; i++) this.add('steel', new THREE.TorusGeometry(.027, .007, 6, 14), .52 - i * .045, 1 - Math.sin(i / 16 * PI) * .12, .1, i % 2 ? PI / 2 : 0, 0, .25 * Math.cos(i / 16 * PI)); this.soft('brass', .09, .08, .035, .16, .79, .12, .01); this.add('steel', new THREE.TorusGeometry(.03, .008, 8, 16, PI), .16, .83, .12); }); this.put(ch, 0, 0, 0); this.front.chain = ch;
    this.inter.push({ kind: 'front', level: 1, pos: new THREE.Vector3(x, 1.15, 9.9), r: 2 }); this.painting(6.55, 9.91, PI, 3);
  }
  cellar() {
    const beams = () => { for (let x = 1; x < 14; x += 1.5) if (Math.abs(x - 6) > .8) this.at(x, 5).box('woodDark', .14, .2, 9.9, 0, 2.62, 0); }; beams();
    // landing zone: fuse box, shelves
    this.at(10.4, 9.8, PI, 1.1); this.hollow('iron', .5, .66, .16, .02, 0, 'black'); for (let i = 0; i < 3; i++) this.cyl('porcelain', .03, .03, .1, -.13 + i * .13, .42, .0, PI / 2); this.spot('fuseSlot', .13, .2, .03); this.box('iron', .08, .16, .05, -.12, .2, .02); this.cyl('iron', .015, .015, .9, 0, 1.1, 0); this.inter.push({ kind: 'fusebox', level: 0, pos: this.pos(0, .3, .1), r: 1.9 }); this.shelf(12.6, 9.7, PI); this.barrel(6.1, 9.5); this.barrel(6.75, 9.62); this.at(7.3, 9.5).candle(0, 0, 0, .1, { i: 2, dist: 7 }); this.note('n5', 0, 0, 0); this.moveLast(9.4, .905, 9.5, .3); this.at(9.4, 9.6).box('woodPale', .7, .05, .5, 0, .875, 0).box('woodPale', .6, .85, .4, 0, .425, 0); this.solid(.7, .5, .9);
    // boiler
    this.at(2.2, .95); this.cyl('rust', .55, .55, 1.3, 0, .95, 0, 0, 0, 0, 28); this.lathe('rust', [[.55, 0], [.5, .14], [.3, .24], [0, .28]], 0, 1.6, 0); for (const y of [.4, .95, 1.5]) this.add('iron', new THREE.TorusGeometry(.56, .025, 8, 32), 0, y, 0, PI / 2); this.box('iron', .44, .34, .06, 0, .7, .55).box('ember', .28, .04, .02, 0, .64, .585).box('ember', .28, .025, .02, 0, .72, .585); this.cyl('rust', .11, .11, 1.1, 0, 2.3, 0).cyl('rust', .06, .06, 5.6, 1.2, 2.35, .2, 0, 0, PI / 2).cyl('rust', .05, .05, 8, -1.8, 2.3, 4, PI / 2); this.solid(1.15, 1.15, 2); this.lamp({ i: 3, color: 0xff6420, dist: 7, flick: .5 }, 0, .75, 1.1); this.boilerPos = this.pos(0, 1, 0);
    this.at(.7, 2.8); for (let i = 0; i < 60; i++) { const a = i * 2.4, r = .06 * Math.sqrt(i); this.add('black', new THREE.IcosahedronGeometry(.07 + (i % 5) * .012, 0), Math.cos(a) * r, .35 - r * .55 + .02, Math.sin(a) * r, i, i * 2); } this.solid(.9, .9, .4); this.shelf(5.2, 3.6, -PI / 2); this.shelf(5.2, 5.4, -PI / 2); this.barrel(.45, 9.5); this.barrel(1.1, 9.55); this.wardrobe(.42, 5.6, PI / 2, 0, 'iron'); this.at(2.2, 9.55); this.box('woodPale', .9, .5, .5, 0, .25, 0).box('woodPale', .6, .4, .45, .1, .7, 0); this.solid(.9, .5, .9); this.spot('crow1', -.15, .92, .16, .4); this.at(3.4, 6.2); const ch = new THREE.CircleGeometry(.75, 40); ch.rotateX(-PI / 2); this.add('blood', ch, 0, .006, 0);
    // workshop + cage
    this.at(8.3, .45); this.box('woodPale', 2.2, .07, .75, 0, .86, 0); for (const a of [-1, 1]) for (const b of [-.3, .3]) this.box('woodPale', .09, .84, .09, a * 1, .42, b); this.box('woodPale', 2.1, .05, .65, 0, .25, 0); this.solid(2.2, .75, .9); this.box('iron', .24, .16, .13, .75, .98, .2).cyl('iron', .012, .012, .2, .75, 1, .33, 0, 0, PI / 2); this.drawer('benchDrawer', 'workbench drawer', .5, .13, .42, -.4, .74, .38, 'woodPale'); this.box('woodPale', 2.1, .9, .02, 0, 1.6, -.36); for (let i = 0; i < 7; i++) this.box(i % 2 ? 'steel' : 'rust', .05 + i % 3 * .03, .35, .012, -.85 + i * .28, 1.6, -.33, 0, 0, .06 * (i % 3 - 1)).box('woodDark', .035, .14, .03, -.85 + i * .28, 1.84, -.33); this.candle(-.9, .9, 0, .11, { i: 2, dist: 7 }); this.spot('crow2', .15, .92, .1, 1.3);
    this.wardrobe(7.15, 6.1, PI / 2, 0, 'iron');
    this.at(0, 0); const cx = 10.6; for (let z = .1; z < 6.95; z += .13) if (z < 3.05 || z > 4.0) this.cyl('iron', .011, .011, 2.7, cx, 1.35, z, 0, 0, 0, 6); for (const y of [.05, 1.35, 2.65]) { this.box('iron', .04, .04, 3, cx, y, 1.5).box('iron', .04, .04, 2.95, cx, y, 5.5); } this.box('iron', .05, .05, 1, cx, 2.2, 3.5);
    this.collide(cx - .03, 0, cx + .03, 3.03, 0, 2.7, { sight: false }); this.collide(cx - .03, 4.0, cx + .03, 7, 0, 2.7, { sight: false });
    this.M.gateX = this.M.iron; const gg = this.dyn(() => { for (let i = 0; i < 8; i++) this.cyl('iron', .012, .012, 2.12, .04 + i * .125, 1.08, 0, 0, 0, 0, 6); for (const y of [.05, 1.05, 2.12]) this.box('iron', .94, .045, .03, .47, y, 0); this.box('iron', .13, .22, .09, .85, 1.05, 0); }); const pv = new THREE.Group(); pv.add(gg); pv.position.set(cx, BASE[0], 3.05); pv.rotation.y = -PI / 2; this.levelG[0].add(pv);
    const col = this.collide(cx - .04, 3.05, cx + .04, 4.0, 0, 2.1, { door: true, sight: false }); const d = { id: 'cage', name: 'cage gate', level: 0, axis: 'x', c: cx, p: 3.52, w: .95, pv, base: pv.rotation.y, open: 0, target: 0, dir: 1, col, locked: true, power: true, pos: new THREE.Vector3(cx, BASE[0] + 1.05, 3.52) }; col.d = d; this.doors.push(d);
    this.at(12.9, 1.2); this.box('iron', .8, .04, 1.9, 0, .4, 0).soft('sheet', .78, .12, 1.85, 0, .48, 0, .05); for (const a of [-.36, .36]) for (const b of [-.9, .9]) this.box('iron', .04, .7, .04, a, .35, b); this.solid(.85, 1.95, .6); this.at(12.7, 5.2, -2); this.box('woodDark', .5, .06, .5, 0, .48, 0).box('woodDark', .5, .8, .05, 0, .95, -.24); for (const a of [-1, 1]) { this.box('woodDark', .06, .48, .06, a * .21, .24, .2).box('woodDark', .06, .48, .06, a * .21, .24, -.2).box('woodDark', .07, .04, .45, a * .25, .74, 0).box('leather', .09, .09, .04, a * .25, .75, .12); } this.solid(.6, .6, 1.3); const b = new THREE.CircleGeometry(.7, 30); b.rotateX(-PI / 2); this.add('blood', b, .1, .006, .4); this.at(11.6, 6.6); this.box('woodPale', 1, .4, .5, 0, .2, 0); this.solid(1, .5, .42); this.spot('cutters', 0, .43, 0, .5); this.note('n6', 0, 0, 0); this.moveLast(12.7, .56, 1.0, .5);
  }
  shelf(x, z, ry) { this.at(x, z, ry); for (const a of [-.55, .55]) for (const b of [-.15, .15]) this.box('woodPale', .045, 1.8, .045, a, .9, b); for (let s = 0; s < 4; s++) { this.box('woodPale', 1.15, .03, .36, 0, .2 + s * .5, 0); for (let i = 0; i < 7; i++) { const q = Math.abs(Math.sin(i * 12.9 + s * 78.2 + x * 3) * 437.5) % 1; if (q > .25) { this.cyl('glass', .045, .045, .13 + q * .05, -.47 + i * .155, .28 + s * .5 + q * .025, (q - .5) * .1); if (q > .5) this.add('leather', new THREE.SphereGeometry(.033, 8, 6), -.47 + i * .155, .26 + s * .5, (q - .5) * .1); this.cyl('rust', .047, .047, .015, -.47 + i * .155, .355 + s * .5 + q * .05, (q - .5) * .1); } } } this.solid(1.2, .4, 1.8, 0, 0, { sight: false }); }
  barrel(x, z) { this.at(x, z); this.lathe('wood', [[0, 0], [.22, 0], [.28, .4], [.22, .82], [.2, .8], [0, .8]], 0, 0, 0); for (const y of [.14, .68]) this.add('iron', new THREE.TorusGeometry(.247, .012, 6, 28), 0, y, 0, PI / 2); this.solid(.5, .5, .85); }
  bulb(x, z) { this.at(x, z); this.cyl('black', .006, .006, .5, 0, 2.45, 0).cyl('brass', .02, .025, .06, 0, 2.18, 0); this.add('bulb', new THREE.SphereGeometry(.04, 14, 12), 0, 2.12, 0); this.lamp({ i: 5, color: 0xffc890, dist: 8, flick: .12, power: true }, 0, 1.95, 0); }
  // ---------- merge static geometry
  bake() {
    this.M.brickF = this.M.brickF || std({ map: this.M.brick.map, normalMap: this.M.brick.normalMap, roughness: .92 }); this.M.books.forEach((m, i) => this.M['book' + i] = m);
    for (const [k, b] of this.arch) { const [l, m] = k.split('|'), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('aRoom', new THREE.Float32BufferAttribute(b.r, 4)); g.setIndex(b.i); const q = new THREE.Mesh(g, this.M[m]); q.receiveShadow = q.castShadow = true; this.levelG[l].add(q); }
    for (const [k, l] of this.furn) { const [lv, m] = k.split('|'); if (!this.M[m]) throw new Error('material ' + m); const q = new THREE.Mesh(mergeGeometries(l), this.M[m]); q.castShadow = q.receiveShadow = !this.M[m].isMeshBasicMaterial; this.levelG[lv].add(q); }
    // soft contact shadows under furniture
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), im = x.createImageData(128, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const u = Math.min(i, 127 - i) / 34, v = Math.min(j, 127 - j) / 34, s = (t) => { t = Math.min(1, t); return t * t * (3 - 2 * t); }; im.data[(j * 128 + i) * 4 + 3] = 215 * s(u) * s(v); } x.putImageData(im, 0, 0);
    const bm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (const l of [0, 1, 2]) { const gs = this.blobs.filter((b) => b[0] === l).map(([, X, Z, w, d]) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-PI / 2); g.translate(X, BASE[l] + .012, Z); return g; }); this.levelG[l].add(new THREE.Mesh(mergeGeometries(gs), bm)); }
    this.arch = this.furn = null;
  }
  // ---------- navigation: 0.25 m grid on three levels joined by the stairs
  buildNav() {
    this.nw = W * 4; this.nd = D * 4; this.nav = [0, 1, 2].map((l) => { const a = new Uint8Array(this.nw * this.nd); const R = .235;
      for (let j = 0; j < this.nd; j++) for (let i = 0; i < this.nw; i++) { const x = (i + .5) / 4, z = (j + .5) / 4, y = heightAt(l, x, z), w = inWell(x, z); let ok = !!roomAt(l, x, z); if (l === 2 && w) ok = false; if (l === 0 && !w && x > SX0 && x < SX1 && z < SZ0) ok = false;
        if (ok) for (const c of this.col[l]) { if (c.door) continue; if (x > c.x0 - R && x < c.x1 + R && z > c.z0 - R && z < c.z1 + R && y + .35 < c.y1 && y + 1.6 > c.y0) { if (w && z > 3 && z < 7) { if (x > 5.8 && x < 6.3) continue; } ok = false; break; } } a[j * this.nw + i] = ok ? 1 : 0; } return a; });
  }
  cell(l, x, z) { const i = Math.min(this.nw - 1, Math.max(0, Math.floor(x * 4))), j = Math.min(this.nd - 1, Math.max(0, Math.floor(z * 4))); return l * 10000 + j * this.nw + i; }
  walk(n) { return this.nav[Math.floor(n / 10000)][n % 10000]; }
  center(n) { const l = Math.floor(n / 10000), k = n % 10000, i = k % this.nw, j = (k - i) / this.nw; return { l, x: (i + .5) / 4, z: (j + .5) / 4 }; }
  nearestCell(l, x, z) { const c = this.cell(l, x, z); if (this.walk(c)) return c; let b = -1, bd = 1e9; for (let j = 0; j < this.nd; j++) for (let i = 0; i < this.nw; i++) if (this.nav[l][j * this.nw + i]) { const d = ((i + .5) / 4 - x) ** 2 + ((j + .5) / 4 - z) ** 2; const r = roomAt(l, x, z), r2 = roomAt(l, (i + .5) / 4, (j + .5) / 4); const q = d + (r && r !== r2 ? 9 : 0); if (q < bd) { bd = q; b = l * 10000 + j * this.nw + i; } } return b; }
  lockedAt(l, x, z) { for (const d of this.doors) if (d.locked && d.id !== 'cellar' && d.level === l && (d.axis === 'x' ? Math.abs(x - d.c) < .2 && Math.abs(z - d.p) < d.w / 2 + .1 : Math.abs(z - d.c) < .2 && Math.abs(x - d.p) < d.w / 2 + .1)) return true; return false; }
  path(l0, x0, z0, l1, x1, z1) {
    const s = this.nearestCell(l0, x0, z0), e = this.nearestCell(l1, x1, z1), E = this.center(e); if (s < 0 || e < 0) return null;
    const g = new Map([[s, 0]]), from = new Map(), heap = [[0, s]], done = new Set();
    const push = (a) => { heap.push(a); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], x = heap.pop(); if (heap.length) { heap[0] = x; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    const H = (c) => { const p = this.center(c); return Math.hypot(p.x - E.x, p.z - E.z) + Math.abs(p.l - E.l) * 3; };
    while (heap.length) { const [, n] = pop(); if (n === e) break; if (done.has(n)) continue; done.add(n); const p = this.center(n);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const x = p.x + di / 4, z = p.z + dj / 4; if (x < 0 || z < 0 || x > W || z > D) continue;
        const nl = crossLevel(p.l, p.x > SX0 && p.x < SX1 && x > SX0 && x < SX1 ? p.x : -1, p.z, z); if (nl !== p.l && di) continue; const m = this.cell(nl, x, z); if (!this.walk(m) || done.has(m)) continue; if (nl === p.l && (p.z < SZ0) !== (z < SZ0) && x > SX0 && x < SX1 && p.x > SX0 && p.x < SX1) continue;
        if (di && dj && (!this.walk(this.cell(p.l, x, p.z)) || !this.walk(this.cell(p.l, p.x, z)))) continue; if (this.lockedAt(p.l, x, z) || this.lockedAt(nl, x, z) || (nl !== p.l && nl + p.l === 1 && this.doors.find((q) => q.id === 'cellar').locked)) continue;
        const c = g.get(n) + (di && dj ? .354 : .25); if (c < (g.get(m) ?? 1e9)) { g.set(m, c); from.set(m, n); push([c + H(m), m]); } } }
    if (s !== e && !from.has(e)) return null; const P = [this.center(e)]; let c = e; while (c !== s) { c = from.get(c); P.push(this.center(c)); } P.reverse();
    // straighten
    const out = [P[0]]; let a = 0; while (a < P.length - 1) { let b = a + 1; for (let k = Math.min(P.length - 1, a + 26); k > a + 1; k--) if (P[k].l === P[a].l && this.clear(P[a], P[k])) { b = k; break; } out.push(P[b]); a = b; } out.shift(); out.len = g.get(e); return out;
  }
  clear(a, b) { const n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / .1); for (let i = 0; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n; if (!this.walk(this.cell(a.l, x, z)) || (inWell(x, z) !== inWell(a.x, a.z))) return false; } return true; }
  // can point a see point b
  sees(la, a, lb, b) {
    if (la !== lb && !(Math.abs(a.y - b.y) < 2.4 && a.x > SX0 && a.x < SX1 && b.x > SX0 && b.x < SX1)) return false;
    for (const l of la === lb ? [la] : [la, lb]) for (const c of this.col[l]) { if (!c.sight || c.off) continue; let t0 = 0, t1 = 1, ok = true; for (const [p, q, m, n] of [[a.x, b.x, c.x0, c.x1], [a.z, b.z, c.z0, c.z1], [a.y, b.y, c.y0, c.y1]]) { const d = q - p; if (Math.abs(d) < 1e-6) { if (p < m || p > n) { ok = false; break; } } else { let u = (m - p) / d, v = (n - p) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) { ok = false; break; } } } if (ok && t1 > .001 && t0 < .999) return false; } return true;
  }
  // circle vs colliders; returns corrected x,z
  resolve(l, x, z, r, y, h) { let L = this.col[l]; if (x > SX0 && x < SX1 && z > SZ0 - 1 && z < SZ0 + 1) L = this.col.flat(); for (let k = 0; k < 3; k++) for (const c of L) { if (c.off || y + .32 > c.y1 || y + h < c.y0) continue; const nx = Math.max(c.x0, Math.min(x, c.x1)), nz = Math.max(c.z0, Math.min(z, c.z1)), dx = x - nx, dz = z - nz, d = dx * dx + dz * dz; if (d >= r * r) continue; if (d > 1e-9) { const q = Math.sqrt(d); x = nx + dx / q * r; z = nz + dz / q * r; } else { const m = [x - c.x0, c.x1 - x, z - c.z0, c.z1 - z], i = m.indexOf(Math.min(...m)); if (i === 0) x = c.x0 - r; else if (i === 1) x = c.x1 + r; else if (i === 2) z = c.z0 - r; else z = c.z1 + r; } } return [x, z]; }
}
function skyTex() { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, '#0d1424'); q.addColorStop(.7, '#2b3a55'); q.addColorStop(1, '#1a2334'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#05070c'; const br = (x, y, a, l, w) => { if (w < .5) return; const X = x + Math.cos(a) * l, Y = y + Math.sin(a) * l; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(X, Y); g.stroke(); for (let i = 0; i < 3; i++) br(X, Y, a + (Math.random() - .5) * 1.3, l * .72, w * .6); }; br(70, 256, -1.5, 60, 9); br(210, 256, -1.7, 50, 7); g.fillStyle = '#05070c'; for (let x = 0; x < 256; x += 3) g.fillRect(x, 226 - Math.random() * 22, 3, 60); g.strokeStyle = 'rgba(170,190,225,.16)'; g.lineWidth = 1; for (let i = 0; i < 90; i++) { const x = Math.random() * 256, y = Math.random() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y + 12 + Math.random() * 24); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

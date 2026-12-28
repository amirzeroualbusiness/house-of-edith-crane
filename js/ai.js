// Edith's mind: she patrols, listens, searches hiding places and hunts.
import * as THREE from 'three';
import { BASE, ROOMS, roomAt, heightAt, crossLevel, inWell } from './world.js';
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export class Brain {
  constructor(game, body, world) { this.g = game; this.e = body; this.w = world; this.reset(1, 1.2, 3.9, 20); body.onStep = () => { const c = this.state === 'chase'; game.snd.edithStep(this.feet(), c, this.level === 0 || this.room()?.floor === 'tile'); }; }
  reset(level, x, z, sleepFor) { this.level = level; this.x = x; this.z = z; this.yaw = 0; this.state = 'wait'; this.t = sleepFor; this.path = null; this.speed = 0; this.detect = 0; this.lost = 0; this.mode = 'idle'; this.last = null; this.queue = []; this.doorT = 0; this.knowsHide = false; this.repath = 0; this.place(); }
  feet() { return new THREE.Vector3(this.x, heightAt(this.level, this.x, this.z), this.z); }
  room() { return roomAt(this.level, this.x, this.z); }
  place() { const y = heightAt(this.level, this.x, this.z); this.e.root.position.set(this.x, y, this.z); this.e.root.rotation.y = this.yaw; }
  go(l, x, z) { this.path = this.w.path(this.level, this.x, this.z, l, x, z); return !!this.path; }
  set(s, o = {}) { this.state = s; this.t = 0; Object.assign(this, o); }
  // ---- hearing
  hear(l, x, z, r, exact) {
    if (this.state === 'wait' || this.state === 'kill' || this.state === 'chase') return;
    const d = Math.hypot(x - this.x, z - this.z) + Math.abs(l - this.level) * 3.6; const R = r * this.g.diff.hear;
    if (this.state === 'sleep') { if (d < R * .35) { this.set('look'); this.look = 2; this.g.snd.gasp(this.feet()); } return; }
    if (d > R) return; const err = exact ? 0 : Math.min(2, d * .16); const tx = x + (Math.random() - .5) * err, tz = z + (Math.random() - .5) * err;
    if (this.state === 'investigate' && this.t < .6) return; const first = this.state !== 'investigate';
    this.set('investigate', { goal: { l, x: tx, z: tz } }); this.stall = first ? .7 : 0; this.path = null; if (first) this.g.snd.gasp(this.feet());
  }
  // ---- sight
  sight(dt) {
    const p = this.g.pl; this.seeing = false; if (p.hidden || this.state === 'sleep' || this.state === 'wait') { this.detect = Math.max(0, this.detect - dt * .5); return; }
    const eye = this.e.headPos(this.tmp ??= new THREE.Vector3()); const d = Math.hypot(p.x - this.x, p.z - this.z); const tgt = new THREE.Vector3(p.x, p.y + (p.crouch ? .75 : 1.35), p.z);
    const range = 11 * this.g.diff.see; let ok = d < range && Math.abs(p.y - this.feet().y) < 2.6; if (ok) { let a = Math.atan2(p.x - this.x, p.z - this.z) - this.yaw - this.e.look.y * .8; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); ok = a < (this.state === 'chase' ? 1.7 : 1.0) || d < 1.1; }
    if (ok) ok = this.w.sees(this.level, eye, p.level, tgt);
    if (ok) { this.seeing = true; const lit = .75 + (p.light ? .7 : 0) + this.g.roomLight * .35; const k = (p.crouch ? (p.light ? .6 : .26) : 1) * lit * (p.moving ? 1.15 : .8); this.detect += dt * this.g.diff.spot * k * Math.pow(1.12 - d / range, 1.5) * 1.9; if (d < 1.9) this.detect += dt * 4; } else this.detect -= dt * (this.state === 'chase' ? 0 : .35);
    this.detect = Math.min(1, Math.max(0, this.detect));
  }
  update(dt) {
    const g = this.g, p = g.pl; this.t += dt; this.sight(dt); let speed = 0, mode = 'idle', look = null; const D = g.diff;
    if (this.detect >= 1 && !['chase', 'spot', 'kill', 'sleep'].includes(this.state)) { this.set('spot'); this.path = null; g.snd.scream(this.feet()); g.snd.stinger(); g.spotted(); }
    switch (this.state) {
      case 'wait': this.t -= dt * 2; if (this.t <= 0) this.newPatrol(); break; // t counts down here
      case 'patrol': speed = .95 * D.speed; g.snd.hum(dt); if (!this.path || !this.follow(dt, speed)) { if (this.drink) { this.drink = false; if (g.teaDosed) { g.teaDosed = false; this.set('sleep'); g.say('A cup clatters. Upstairs or down, the footsteps have stopped.', 5); g.snd.clank(this.feet(), .3); break; } } this.set('look'); this.look = 2 + Math.random() * 3; } break;
      case 'look': mode = 'search'; if (this.t > this.look) this.newPatrol(); break;
      case 'investigate': if (this.stall > 0) { this.stall -= dt; mode = 'listen'; this.face(this.goal.x, this.goal.z, dt, 3); break; } speed = 1.75 * D.speed; if (!this.path && !this.go(this.goal.l, this.goal.x, this.goal.z)) { this.newPatrol(); break; } if (!this.follow(dt, speed)) { g.radioOn && this.offRadio(); this.beginSearch(1); } break;
      case 'spot': mode = 'scream'; look = this.pHead(); this.face(p.x, p.z, dt, 9); if (this.t > .85) this.set('chase', { lost: 0 }); break;
      case 'chase': {
        mode = 'run'; speed = 3.35 * D.speed; look = this.seeing ? this.pHead() : null; this.repath -= dt;
        if (this.seeing) { this.lost = 0; } else this.lost += dt; if (!p.hidden && this.lost < .9) this.last = { l: p.level, x: p.x, z: p.z };
        if (p.hidden && this.knowsHide) this.last = { l: p.hidden.level, x: p.hidden.exit.x, z: p.hidden.exit.z };
        if (this.repath <= 0 && this.last) { this.repath = .22; this.go(this.last.l, this.last.x, this.last.z); }
        const mv = this.path && this.follow(dt, speed); if (!mv) { if (p.hidden && this.knowsHide) { g.caught(true); return; } if (!this.seeing) { this.detect = .3; this.beginSearch(D.checks); } else this.face(p.x, p.z, dt, 8); } break; }
      case 'search': {
        if (this.checking) { mode = 'search'; this.face(this.checking.pos.x, this.checking.pos.z, dt, 5); if (this.t > 1.7) { if (p.hidden === this.checking) { g.caught(true); return; } this.checking = null; this.path = null; } break; }
        speed = 1.45 * D.speed; if (!this.path) { const n = this.queue.shift(); if (!n) { this.newPatrol(); break; } this.cur = n; if (!this.go(n.l, n.x, n.z)) break; } if (!this.follow(dt, speed)) { if (this.cur.h) { this.checking = this.cur.h; this.t = 0; g.snd.creak(this.feet(), .35); } else if ((this.cur.w -= dt) < 0) this.path = null; else mode = 'search'; } break; }
      case 'sleep': mode = 'sleep'; if (this.t > 75) this.newPatrol(); break;
      case 'kill': mode = 'grab'; look = this.pHead(); break;
    }
    if (this.doorT > 0) { this.doorT -= dt; }
    this.speed += ((this.moved ? speed : 0) - this.speed) * Math.min(1, dt * 10); this.moved = false; if (this.state !== 'kill') this.place();
    this.mode = mode; this.e.update(dt, this.speed, mode, look);
    const dd = Math.hypot(p.x - this.x, p.z - this.z), same = Math.abs(p.y - this.feet().y) < 1.1;
    if (!p.hidden && same && dd < .92 && !['kill', 'sleep', 'wait'].includes(this.state) && this.w.sees(this.level, new THREE.Vector3(this.x, this.feet().y + 1, this.z), p.level, new THREE.Vector3(p.x, p.y + .9, p.z))) g.caught(false);
  }
  pHead() { const c = this.g.cam.position; return c.clone(); }
  offRadio() { const r = this.w.inter.find((i) => i.kind === 'radio'); if (r.level === this.level && Math.hypot(r.pos.x - this.x, r.pos.z - this.z) < 2.2) this.g.setRadio(false); }
  beginSearch(n) { // look into hiding places around where she lost you
    const l = this.level, here = this.room(); let H = this.w.hides.filter((h) => h.level === l).map((h) => ({ h, d: Math.hypot(h.exit.x - this.x, h.exit.z - this.z) + (h.room === here ? 0 : 4) })).filter((q) => q.d < 7).sort((a, b) => a.d - b.d).map((q) => q.h);
    const Q = []; for (const h of H) if (Q.length < n && Math.random() < this.g.diff.checkP) Q.push({ l, x: h.exit.x, z: h.exit.z, h }); for (let i = 0; i < 2; i++) { const a = Math.random() * 6.3; Q.push({ l, x: this.x + Math.cos(a) * 2.2, z: this.z + Math.sin(a) * 2.2, w: 1.6 }); }
    if (Math.random() < .5) Q.unshift(Q.splice(n ? Q.length - 1 : 0, 1)[0]); this.set('search', { queue: Q, checking: null, path: null, knowsHide: false }); this.detect = Math.min(this.detect, .3);
  }
  newPatrol() {
    this.knowsHide = false; const p = this.g.pl, tea = this.w.tea; if (this.g.teaDosed && Math.random() < .65) { this.set('patrol'); this.drink = this.go(1, tea.x + .75, tea.z); if (this.drink) return; }
    for (let k = 0; k < 8; k++) {
      let r; if (Math.random() < this.g.diff.sense) { const n = ROOMS.filter((q) => q.floor && q.l === p.level); r = pick(n); } else r = pick(ROOMS.filter((q) => q.floor)); if (r === this.room()) continue;
      const x = r.r[0] + 1 + Math.random() * (r.r[2] - r.r[0] - 2), z = r.r[1] + 1 + Math.random() * (r.r[3] - r.r[1] - 2); if (this.go(r.l, x, z)) { this.set('patrol'); return; }
    } this.set('look'); this.look = 2;
  }
  face(x, z, dt, k) { let a = Math.atan2(x - this.x, z - this.z) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); this.yaw += a * Math.min(1, k * dt); }
  // walk along the path, opening doors. false once arrived
  follow(dt, speed) {
    if (!this.path.length) return false; const n = this.path[0]; let dx = n.x - this.x, dz = n.z - this.z, d = Math.hypot(dx, dz);
    if (this.doorT > 0) return true;
    for (const o of this.w.doors) { if (o.target > .5 || o.locked) continue; if (o.level !== this.level && o.level !== n.l) continue; const f = this.feet(); if (Math.abs(o.pos.y - 1.05 - f.y) > 1 || Math.hypot(o.pos.x - this.x, o.pos.z - this.z) > 1.0) continue; const a = o.axis === 'x' ? this.x - o.c : this.z - o.c; let cross = false, q = { x: this.x, z: this.z }; for (const m of this.path.slice(0, 4)) { const b = o.axis === 'x' ? m.x - o.c : m.z - o.c, s = o.axis === 'x' ? q.z + (m.z - q.z) * .5 : q.x + (m.x - q.x) * .5; if (a * b < 0 && Math.abs(s - o.p) < 2) { cross = true; break; } q = m; } if (cross) { this.g.moveDoor(o, true, this.x, this.z, true); this.doorT = this.state === 'chase' ? .38 : .7; return true; } }
    let st = speed * dt; this.moved = true; while (st > 0 && this.path.length) { const m = this.path[0]; dx = m.x - this.x; dz = m.z - this.z; d = Math.hypot(dx, dz); const s = Math.min(st, d); const ox = this.x, oz = this.z; if (d > 1e-5) { this.x += dx / d * s; this.z += dz / d * s; } this.level = inWell(ox, oz) || inWell(this.x, this.z) ? crossLevel(this.level, this.x, oz, this.z) : this.level; st -= s; if (d - s < .02) { this.level = m.l; this.path.shift(); } else break; }
    const a = this.path[0]; if (a) this.face(a.x, a.z, dt, speed > 2 ? 10 : 5.5); return true;
  }
}

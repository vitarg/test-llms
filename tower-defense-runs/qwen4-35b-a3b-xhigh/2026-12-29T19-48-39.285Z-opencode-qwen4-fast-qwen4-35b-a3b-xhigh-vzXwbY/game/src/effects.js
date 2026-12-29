// Эффекты: всплывающие цифры урона, частицы (пыль, дым, искры), трассеры,
// вспышки выстрелов, взрывы камней, подпалины, тряска камеры.
import * as THREE from 'three';
import { makeSoftTexture } from './models.js';
import { clamp } from './util.js';

const _v = new THREE.Vector3();

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.soft = makeSoftTexture();
    this.texts = [];
    this.particles = [];
    this.tracers = [];
    this.scorches = [];
    this.flashes = [];
    this.shakeT = 0;
    this.shakeAmp = 0;
    this._initPools();
  }

  _initPools() {
    // всплывающий текст
    for (let i = 0; i < 36; i++) {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 64;
      const tex = new THREE.CanvasTexture(c);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex, transparent: true, depthWrite: false, depthTest: false,
      }));
      spr.visible = false;
      spr.renderOrder = 20;
      this.scene.add(spr);
      this.texts.push({ spr, canvas: c, tex, active: false, t: 0, pos: new THREE.Vector3() });
    }
    // частицы
    for (let i = 0; i < 260; i++) {
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.soft, transparent: true, depthWrite: false,
      }));
      spr.visible = false;
      this.scene.add(spr);
      this.particles.push({ spr, active: false, vel: new THREE.Vector3(), t: 0, life: 1, grav: 0, size: 1, spin: 0 });
    }
    // трассеры
    for (let i = 0; i < 24; i++) {
      const geo = new THREE.CylinderGeometry(0.035, 0.035, 1, 4, 1, true);
      geo.translate(0, 0.5, 0);
      geo.rotateX(Math.PI / 2); // вдоль +Z
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        color: '#ffe9a8', transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      m.visible = false;
      this.scene.add(m);
      this.tracers.push({ mesh: m, active: false, t: 0 });
    }
    // подпалины
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 12), new THREE.MeshBasicMaterial({
        color: '#241c12', transparent: true, opacity: 0.5, depthWrite: false,
      }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.scene.add(m);
      this.scorches.push({ mesh: m, active: false, t: 0 });
    }
    // вспышки
    for (let i = 0; i < 10; i++) {
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.soft, color: '#ffdf9e', transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      spr.visible = false;
      this.scene.add(spr);
      this.flashes.push({ spr, active: false, t: 0, size: 1 });
    }
  }

  floatText(pos, text, color = '#fff2cc', scale = 1) {
    const slot = this.texts.find(t => !t.active) || this.texts[0];
    const g = slot.canvas.getContext('2d');
    g.clearRect(0, 0, 128, 64);
    g.font = 'bold 34px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(20,14,8,0.9)';
    g.strokeText(text, 64, 32);
    g.fillStyle = color;
    g.fillText(text, 64, 32);
    slot.tex.needsUpdate = true;
    slot.active = true;
    slot.t = 0;
    slot.pos.copy(pos);
    slot.pos.y += 1.6;
    slot.spr.visible = true;
    slot.spr.scale.set(2.2 * scale, 1.1 * scale, 1);
    slot.spr.position.copy(slot.pos);
    slot.spr.material.opacity = 1;
  }

  particle(pos, vel, { life = 0.7, size = 0.5, color = '#ffffff', grav = 0, opacity = 0.8, grow = 0 } = {}) {
    const p = this.particles.find(q => !q.active) || this.particles[0];
    p.active = true;
    p.t = 0;
    p.life = life;
    p.grav = grav;
    p.size = size;
    p.grow = grow;
    p.spr.visible = true;
    p.spr.position.copy(pos);
    p.vel.copy(vel);
    p.spr.material.color.set(color);
    p.spr.material.opacity = opacity;
    p.spr.scale.setScalar(size);
    return p;
  }

  burst(pos, n, opts = {}) {
    const {
      speed = 2, life = 0.6, size = 0.4, color = '#b0a08a', grav = -3,
      up = 1, opacity = 0.75, grow = 0.6,
    } = opts;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * speed;
      _v.set(Math.cos(a) * r, Math.random() * speed * up, Math.sin(a) * r);
      this.particle(pos, _v, { life: life * (0.7 + Math.random() * 0.6), size: size * (0.7 + Math.random() * 0.7), color, grav, opacity, grow });
    }
  }

  dust(pos, n = 8) { this.burst(pos, n, { color: '#a89878', speed: 1.6, size: 0.5, life: 0.7, grav: -1.5 }); }

  smoke(pos, n = 4) {
    this.burst(pos, n, { color: '#8a8578', speed: 0.7, size: 0.7, life: 1.4, grav: 0.8, up: 1.4, opacity: 0.4, grow: 1.2 });
  }

  sparks(pos, n = 6) {
    this.burst(pos, n, { color: '#ffd76a', speed: 3.2, size: 0.16, life: 0.35, grav: -6, up: 1.2, opacity: 1 });
  }

  hitPuff(pos) {
    this.burst(pos, 4, { color: '#7a2a22', speed: 1.2, size: 0.22, life: 0.4, grav: -4, up: 0.8, opacity: 0.7 });
    this.sparks(pos, 3);
  }

  tracer(from, to) {
    const tr = this.tracers.find(t => !t.active) || this.tracers[0];
    tr.active = true;
    tr.t = 0;
    const m = tr.mesh;
    m.visible = true;
    m.position.copy(from);
    _v.copy(to).sub(from);
    const len = _v.length();
    m.scale.set(1, 1, len);
    m.lookAt(to);
    m.material.opacity = 0.95;
  }

  muzzleFlash(pos, size = 0.9) {
    const f = this.flashes.find(q => !q.active) || this.flashes[0];
    f.active = true;
    f.t = 0;
    f.size = size;
    f.spr.visible = true;
    f.spr.position.copy(pos);
    f.spr.scale.setScalar(size);
    f.spr.material.opacity = 1;
    this.smoke(pos, 2);
  }

  explosion(pos, radius = 3) {
    const f = this.flashes.find(q => !q.active) || this.flashes[0];
    f.active = true; f.t = 0; f.size = radius * 1.4;
    f.spr.visible = true;
    f.spr.position.copy(pos);
    f.spr.position.y += 0.4;
    f.spr.scale.setScalar(radius);
    f.spr.material.opacity = 1;
    this.burst(pos, 14, { color: '#9a8a6a', speed: radius * 1.4, size: 0.6, life: 0.8, grav: -2.5, up: 1.3, opacity: 0.8, grow: 1 });
    this.burst(pos, 6, { color: '#ff9a3a', speed: radius * 0.8, size: 0.4, life: 0.4, grav: -1, up: 1.5, opacity: 0.9 });
    // подпалина
    const sc = this.scorches.find(s => !s.active) || this.scorches[0];
    sc.active = true; sc.t = 0;
    sc.mesh.visible = true;
    sc.mesh.position.set(pos.x, pos.y + 0.06, pos.z);
    sc.mesh.scale.setScalar(radius * 0.75);
    sc.mesh.material.opacity = 0.45;
    sc.mesh.rotation.z = Math.random() * 3;
  }

  shake(amp = 0.35, t = 0.3) {
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeT = Math.max(this.shakeT, t);
  }

  update(dt) {
    for (const t of this.texts) {
      if (!t.active) continue;
      t.t += dt;
      t.pos.y += dt * 1.1;
      t.spr.position.copy(t.pos);
      t.spr.material.opacity = clamp(1 - (t.t - 0.5) / 0.4, 0, 1);
      if (t.t > 0.95) { t.active = false; t.spr.visible = false; }
    }
    for (const p of this.particles) {
      if (!p.active) continue;
      p.t += dt;
      if (p.t >= p.life) { p.active = false; p.spr.visible = false; continue; }
      p.vel.y += p.grav * dt;
      p.spr.position.addScaledVector(p.vel, dt);
      const k = p.t / p.life;
      p.spr.material.opacity = (1 - k) * 0.8;
      p.spr.scale.setScalar(p.size * (1 + p.grow * k));
    }
    for (const tr of this.tracers) {
      if (!tr.active) continue;
      tr.t += dt;
      tr.mesh.material.opacity = clamp(0.95 - tr.t / 0.09, 0, 1);
      if (tr.t > 0.1) { tr.active = false; tr.mesh.visible = false; }
    }
    for (const f of this.flashes) {
      if (!f.active) continue;
      f.t += dt;
      const k = f.t / 0.12;
      f.spr.material.opacity = clamp(1 - k, 0, 1);
      f.spr.scale.setScalar(f.size * (1 + k * 0.6));
      if (k >= 1) { f.active = false; f.spr.visible = false; }
    }
    for (const s of this.scorches) {
      if (!s.active) continue;
      s.t += dt;
      s.mesh.material.opacity = clamp(0.45 * (1 - s.t / 7), 0, 1);
      if (s.t > 7) { s.active = false; s.mesh.visible = false; }
    }
    if (this.shakeT > 0) this.shakeT -= dt;
    else this.shakeAmp = 0;
  }

  get shakeOffset() {
    if (this.shakeT <= 0) return null;
    const a = this.shakeAmp * (this.shakeT / 0.3);
    return _v.set((Math.random() - 0.5) * a, (Math.random() - 0.5) * a * 0.6, (Math.random() - 0.5) * a);
  }

  clear() {
    for (const t of this.texts) { t.active = false; t.spr.visible = false; }
    for (const p of this.particles) { p.active = false; p.spr.visible = false; }
    for (const tr of this.tracers) { tr.active = false; tr.mesh.visible = false; }
    for (const f of this.flashes) { f.active = false; f.spr.visible = false; }
    for (const s of this.scorches) { s.active = false; s.mesh.visible = false; }
    this.shakeT = 0; this.shakeAmp = 0;
  }
}

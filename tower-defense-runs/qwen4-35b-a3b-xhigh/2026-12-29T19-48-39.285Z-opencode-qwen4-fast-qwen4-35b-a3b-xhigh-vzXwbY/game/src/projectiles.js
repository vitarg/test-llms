// Снаряды: стрелы и камни летят по баллистической дуге; мушкет —
// мгновенный hit с трассером и вспышкой (обрабатывается в game.musketFire).
import * as THREE from 'three';
import { mat } from './models.js';
import { audio } from './audio.js';

const GRAV_ARROW = -13;
const GRAV_STONE = -11;

export class Projectiles {
  constructor(scene, game) {
    this.scene = scene;
    this.game = game;
    this.arrows = [];
    this.stones = [];
    this._initPools();
  }

  _initPools() {
    for (let i = 0; i < 48; i++) {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 4), mat('#6a4a28'));
      shaft.rotation.x = Math.PI / 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 4), mat('#9aa0a8', { metalness: 0.4 }));
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.32;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.01, 0.12), mat('#c8c0a8'));
      fin.position.z = -0.24;
      g.add(shaft, tip, fin);
      g.visible = false;
      this.scene.add(g);
      this.arrows.push({ mesh: g, active: false, t: 0, T: 1, from: new THREE.Vector3(), vel: new THREE.Vector3(), target: null, dmg: 0 });
    }
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), mat('#7d7568'));
      m.visible = false;
      m.castShadow = true;
      this.scene.add(m);
      this.stones.push({ mesh: m, active: false, t: 0, T: 1, from: new THREE.Vector3(), vel: new THREE.Vector3(), to: new THREE.Vector3(), dmg: 0, aoe: 3 });
    }
  }

  spawnArrow(from, target, dmg) {
    const a = this.arrows.find(q => !q.active) || this.arrows[0];
    a.active = true;
    a.t = 0;
    a.target = target;
    a.dmg = dmg;
    a.from.copy(from);
    const to = this._aimPoint(target);
    const dist = from.distanceTo(to);
    a.T = Math.max(0.12, dist / 30);
    a.vel.copy(to).sub(from).divideScalar(a.T);
    a.vel.y += 0.5 * -GRAV_ARROW * a.T;
    a.mesh.visible = true;
    a.mesh.position.copy(from);
  }

  spawnStone(from, to, dmg, aoe) {
    const s = this.stones.find(q => !q.active) || this.stones[0];
    s.active = true;
    s.t = 0;
    s.dmg = dmg;
    s.aoe = aoe;
    s.from.copy(from);
    s.to.copy(to);
    const dist = from.distanceTo(to);
    s.T = Math.max(0.3, dist / 17);
    s.vel.copy(to).sub(from).divideScalar(s.T);
    s.vel.y += 0.5 * -GRAV_STONE * s.T;
    s.mesh.visible = true;
    s.mesh.position.copy(from);
  }

  _aimPoint(e) {
    // стрела быстрая —aiming по текущей позиции
    return new THREE.Vector3(e.x, e.y + (e.def.mounted ? 1.5 : 1.05), e.z);
  }

  update(dt) {
    for (const a of this.arrows) {
      if (!a.active) continue;
      a.t += dt;
      a.vel.y += GRAV_ARROW * dt;
      a.mesh.position.addScaledVector(a.vel, dt);
      // ориентация по скорости
      _look.copy(a.mesh.position).add(a.vel);
      a.mesh.lookAt(_look);
      if (a.t >= a.T) {
        a.active = false;
        a.mesh.visible = false;
        const t = a.target;
        if (t && t.alive && t.state !== 'dead') {
          const dx = t.x - a.mesh.position.x, dz = t.z - a.mesh.position.z;
          if (dx * dx + dz * dz < 2.2) {
            const dealt = t.takeDamage(a.dmg, 'arrow');
            this.game.effects.hitPuff(new THREE.Vector3(t.x, t.y + 1.1, t.z));
            this.game.effects.floatText(new THREE.Vector3(t.x, t.y, t.z), String(Math.round(dealt)), '#ffe9a8', 0.8);
            audio.hit();
            continue;
          }
        }
        this.game.effects.dust(a.mesh.position, 3);
      }
    }
    for (const s of this.stones) {
      if (!s.active) continue;
      s.t += dt;
      s.vel.y += GRAV_STONE * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += dt * 6;
      s.mesh.rotation.z += dt * 4;
      if (s.t >= s.T) {
        s.active = false;
        s.mesh.visible = false;
        const pos = s.mesh.position.clone();
        pos.y = Math.max(pos.y, this.game.world.heightAt(pos.x, pos.z));
        this.game.effects.explosion(pos, s.aoe * 0.55);
        audio.stoneImpact();
        // урон по площади
        for (const e of this.game.enemies) {
          if (!e.alive || e.state === 'dead') continue;
          const dx = e.x - pos.x, dz = e.z - pos.z;
          const d2 = dx * dx + dz * dz;
          if (d2 <= s.aoe * s.aoe) {
            const falloff = 1 - Math.sqrt(d2) / s.aoe * 0.5;
            const dealt = e.takeDamage(s.dmg * falloff, 'stone');
            this.game.effects.floatText(new THREE.Vector3(e.x, e.y, e.z), String(Math.round(dealt)), '#ffb35a', 0.8);
          }
        }
        this.game.effects.shake(0.12, 0.15);
      }
    }
  }

  clear() {
    for (const a of this.arrows) { a.active = false; a.mesh.visible = false; }
    for (const s of this.stones) { s.active = false; s.mesh.visible = false; }
  }
}

const _look = new THREE.Vector3();

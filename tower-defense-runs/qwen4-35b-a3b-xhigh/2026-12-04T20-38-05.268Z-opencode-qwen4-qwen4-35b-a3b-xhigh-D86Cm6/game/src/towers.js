import * as THREE from 'three';
import { buildTower } from './models.js';

// Башни защитников аула. Только оружие эпохи: мушкеты, пушки и метательные камни.
// Никакой фантастики. Улучшения меняют и бой, и облик башни.

export const TOWER_TYPES = {
  musket: {
    name: 'Мушкетная башня', icon: '🔫', cost: 70,
    desc: 'Дальний выстрел по одной цели. Хороша против пехоты.',
    hotkey: '1',
    levels: [
      { range: 16, dmg: 14, rate: 0.95 },
      { range: 18, dmg: 24, rate: 0.75, upCost: 60, upName: 'Двустволка', upDesc: 'Урон +70%, темп +25%, дальность +2. Видна вторая ствольная башенка.' },
      { range: 20, dmg: 38, rate: 0.6, upCost: 95, upName: 'Меткие стрелки', upDesc: 'Урон ещё +60%, ещё один стрелец, знамя и галерея.' }
    ]
  },
  cannon: {
    name: 'Пушечный навес', icon: '💥', cost: 110,
    desc: 'Ядро с взрывом: задевает всех вокруг цели. Медленная перезарядка.',
    hotkey: '2',
    levels: [
      { range: 13, dmg: 30, splash: 3.2, rate: 2.6 },
      { range: 14, dmg: 48, splash: 3.8, rate: 2.3, upCost: 85, upName: 'Закалинный ствол', upDesc: 'Урон +60%, радиус взрыва больше, второй фитильщик.' },
      { range: 15, dmg: 74, splash: 4.6, rate: 2.0, upCost: 130, upName: 'Единорог', upDesc: 'Тяжёлое ядро: урон ещё +55%, мешки с песнем у основания.' }
    ]
  },
  stone: {
    name: 'Каменная круша', icon: '🪨', cost: 55,
    desc: 'Частые броски камней. Сбивают с ног конницу — хороша против кавалерии.',
    hotkey: '3',
    levels: [
      { range: 11, dmg: 8, rate: 0.4, cavMult: 1.6, slow: 0.8 },
      { range: 12, dmg: 13, rate: 0.32, cavMult: 1.7, slow: 1.0, upCost: 50, upName: 'Тройной залп', upDesc: 'Третий камнелом, урон и темп выше, конника сбивает сильнее.' },
      { range: 13, dmg: 20, rate: 0.26, cavMult: 1.9, slow: 1.2, upCost: 80, upName: 'Гранитные глыбы', upDesc: 'Урон вдвое выше, камни крупнее, конница почти не уходит.' }
    ]
  }
};

export const SELL_RATIO = 0.7;

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();

export class Tower {
  constructor(typeKey, x, y, z, game) {
    this.typeKey = typeKey;
    this.def = TOWER_TYPES[typeKey];
    this.level = 0; // 0..2
    this.x = x; this.y = y; this.z = z;
    this.game = game;
    this.invested = this.def.cost;
    this.cool = 0.3;
    this.target = null;
    this.group = buildTower(typeKey, 1);
    this.group.position.set(x, y, z);
    // Поворот башни к дороге — ориентация на ближайшую точку пути. 
    const n = game.nearestPathPoint(x, z);
    if (n) this.group.rotation.y = Math.atan2(n.x - x, n.z - z);
    game.scene.add(this.group);
    this.t = Math.random() * 10;
  }

  get stats() { return this.def.levels[this.level]; }
  get canUpgrade() { return this.level < 2; }
  get upgradeCost() { return this.canUpgrade ? this.def.levels[this.level + 1].upCost : 0; }
  get sellValue() { return Math.round(this.invested * SELL_RATIO); }

  setLevel(lvl) {
    this.level = lvl;
    const pos = this.group.position.clone();
    const rot = this.group.rotation.y;
    this.game.scene.remove(this.group);
    this._disposeGroup(this.group);
    this.group = buildTower(this.typeKey, lvl + 1);
    this.group.position.copy(pos);
    this.group.rotation.y = rot;
    this.game.scene.add(this.group);
  }

  upgrade() {
    if (!this.canUpgrade) return false;
    this.invested += this.upgradeCost;
    this.setLevel(this.level + 1);
    return true;
  }

  _disposeGroup(g) {
    g.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => m.dispose());
      }
    });
  }

  update(dt) {
    this.t += dt;
    this.group.userData.tower.update(dt, this.t);
    this.cool -= dt;

    const s = this.stats;
    // Цель: враг с наибольшим прогрессом по дороге в радиусе.
    if (this.target && (this.target.dying || this.target.removed ||
        this._distTo(this.target) > s.range + 1.5)) {
      this.target = null;
    }
    if (!this.target) {
      let best = null, bestD = -1;
      for (const e of this.game.enemies) {
        if (e.dying || e.removed) continue;
        if (this._distTo(e) <= s.range && e.d > bestD) { best = e; bestD = e.d; }
      }
      this.target = best;
    }

    if (this.target) {
      // Пушка доворачивается на цель.
      if (this.typeKey === 'cannon') {
        const turret = this.group.userData.tower.parts.turret;
        const desired = Math.atan2(this.target.pos.x - this.x, this.target.pos.z - this.z) - this.group.rotation.y;
        let dy = desired - turret.rotation.y;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        turret.rotation.y += dy * Math.min(1, dt * 5);
        if (Math.abs(dy) > 0.35) return; // ждём наводки
      }
      if (this.cool <= 0) {
        this._fire();
        this.cool = s.rate;
      }
    }
  }

  _distTo(e) {
    const dx = e.pos.x - this.x, dz = e.pos.z - this.z;
    return Math.hypot(dx, dz);
  }

  _muzzleWorld() {
    const parts = this.group.userData.tower.parts;
    if (parts.muzzles.length) return parts.muzzles[0].getWorldPosition(_v1).clone();
    return _v1.set(this.x, this.y + 6, this.z).clone();
  }

  _fire() {
    const s = this.stats;
    const game = this.game;
    const target = this.target;
    const from = this._muzzleWorld();

    if (this.typeKey === 'musket') {
      const muzzle = this.group.userData.tower.fireMusket() || from;
      muzzle.getWorldPosition(from);
      game.effects.muzzleFlash(from, 0.8);
      game.effects.tracer(from, _v2.copy(target.pos).setY(target.pos.y + 1.1));
      game.audio.musket();
      target.damage(s.dmg);
      game.effects.hitSpark(_v2.copy(target.pos).setY(target.pos.y + 1.0));
      return;
    }

    if (this.typeKey === 'cannon') {
      this.group.userData.tower.fireCannon();
      game.effects.muzzleFlash(from, 1.6);
      game.audio.cannon();
      // Упреждение: цель через время полёта ядра.
      const dist = this._distTo(target);
      const dur = THREE.MathUtils.clamp(dist / 24, 0.35, 1.1);
      const lead = target.path.posAt(target.d + target.baseSpeed * dur, _v2).clone();
      lead.y += 0.4;
      game.spawnProjectile({
        from, to: lead, dur, arc: Math.max(2.5, dist * 0.28), kind: 'shell',
        onArrive: (p) => {
          game.effects.explosion(p, s.splash);
          game.audio.explosion();
          for (const e of game.enemies) {
            if (e.dying || e.removed) continue;
            const dd = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
            if (dd <= s.splash) e.damage(s.dmg * (1 - 0.4 * (dd / s.splash)));
          }
        }
      });
      return;
    }

    if (this.typeKey === 'stone') {
      if (!this.group.userData.tower.throwStone()) return;
      game.audio.stoneThrow();
      const dist = this._distTo(target);
      const dur = THREE.MathUtils.clamp(dist / 30, 0.2, 0.5);
      const lead = target.path.posAt(target.d + target.baseSpeed * dur * 0.7, _v2).clone();
      lead.y += 0.6;
      game.spawnProjectile({
        from, to: lead, dur, arc: Math.max(1.5, dist * 0.18), kind: 'stone',
        onArrive: (p) => {
          game.effects.stoneImpact(p);
          game.audio.stoneHit();
          // Камень догоняет цель, даже если та чуть ушла.
          let best = null, bd = 2.2;
          for (const e of game.enemies) {
            if (e.dying || e.removed) continue;
            const dd = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
            if (dd < bd) { best = e; bd = dd; }
          }
          if (best) {
            const mult = best.cavalry ? s.cavMult : 1;
            best.damage(s.dmg * mult, { slow: best.cavalry ? s.slow : 0 });
          }
        }
      });
    }
  }

  dispose() {
    this.game.scene.remove(this.group);
    this._disposeGroup(this.group);
  }
}

// Снаряды (ядра и камни) летят по дуге.
export class Projectile {
  constructor(spec, game) {
    this.game = game;
    this.spec = spec;
    this.t = 0;
    this.from = spec.from.clone();
    this.to = spec.to.clone();
    const geo = spec.kind === 'shell'
      ? new THREE.SphereGeometry(0.16, 8, 6)
      : new THREE.DodecahedronGeometry(0.17, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: spec.kind === 'shell' ? 0x2a2a30 : 0x8a8276, roughness: 0.8
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.position.copy(this.from);
    game.scene.add(this.mesh);
    this.done = false;
  }

  update(dt) {
    this.t += dt;
    const k = Math.min(1, this.t / this.spec.dur);
    const p = _v1.lerpVectors(this.from, this.to, k);
    p.y += Math.sin(k * Math.PI) * this.spec.arc;
    this.mesh.position.copy(p);
    this.mesh.rotation.x += dt * 8;
    this.mesh.rotation.z += dt * 5;
    if (k >= 1) {
      this.done = true;
      this.spec.onArrive(this.to);
    }
  }

  dispose() {
    this.game.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
import * as THREE from 'three';
import { buildInfantry, buildCavalry } from './models.js';

// Отряды Российской империи, наступавшей на горные поселения.
// hp/speed подобраны под кампанию: уровень 1 прощает ошибки, 3 требует резерва.

export const ENEMY_TYPES = {
  line: {
    name: 'Пехотинцы', icon: '🪖', hp: 55, speed: 3.0, bounty: 8, aulDmg: 2,
    desc: 'Линейная пехота: идут строем, бьют в ответ редко.'
  },
  skirmisher: {
    name: 'Стрелки', icon: '🎯', hp: 36, speed: 4.6, bounty: 9, aulDmg: 2,
    desc: 'Лёгкая пехота: быстрые, но хрупкие.'
  },
  cossack: {
    name: 'Казаки', icon: '🐎', hp: 85, speed: 6.0, bounty: 14, aulDmg: 3, cavalry: true,
    desc: 'Конница: быстра, быстро доходит до аула.'
  },
  dragoon: {
    name: 'Драгуны', icon: '🐎', hp: 230, speed: 5.2, bounty: 28, aulDmg: 5, cavalry: true,
    desc: 'Тяжёлая конница: крепкая и быстрая.'
  },
  ataman: {
    name: 'Атаман', icon: '🚩', hp: 520, speed: 4.8, bounty: 80, aulDmg: 10, cavalry: true, boss: true,
    desc: 'Голова отряда под своим знаменем. Много здоровья.'
  }
};

const _v = new THREE.Vector3();

function makeHpBar() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 10;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.3, 0.2, 1);
  return { sprite, canvas: c, tex };
}

function drawHpBar(bar, frac, boss) {
  const g = bar.canvas.getContext('2d');
  g.clearRect(0, 0, 64, 10);
  g.fillStyle = 'rgba(10,8,6,0.85)';
  g.fillRect(0, 0, 64, 10);
  g.fillStyle = boss ? '#c33bd6' : frac > 0.5 ? '#5fbf4a' : frac > 0.25 ? '#d9a53c' : '#d64533';
  g.fillRect(1, 1, 62 * Math.max(0, frac), 8);
  bar.tex.needsUpdate = true;
}

let nextId = 1;

export class Enemy {
  constructor(typeKey, path, game, pathIndex = 0) {
    this.id = nextId++;
    this.typeKey = typeKey;
    this.def = ENEMY_TYPES[typeKey];
    this.path = path;
    this.pathIndex = pathIndex;
    this.game = game;

    this.maxHp = Math.round(this.def.hp * (game.hpMult || 1));
    this.hp = this.maxHp;
    this.baseSpeed = this.def.speed * (0.94 + Math.random() * 0.12);
    this.speed = this.baseSpeed;
    this.d = 0;
    this.slowT = 0;
    this.animT = Math.random() * 10;
    this.flashT = 0;
    this.dying = false;
    this.dieT = 0;
    this.reached = false;
    this.removed = false;

    this.group = this.def.cavalry ? buildCavalry(typeKey === 'dragoon' ? 'dragoon' : typeKey === 'ataman' ? 'ataman' : 'cossack') : buildInfantry(typeKey === 'line' ? 'line' : 'skirmisher');
    if (this.def.boss) this.group.scale.setScalar(1.25);
    this.anim = this.group.userData.enemyAnim;

    this.bar = makeHpBar();
    this.barHeight = this.def.cavalry ? 2.6 : 2.1;
    if (this.def.boss) this.barHeight = 3.1;
    this.group.add(this.bar.sprite);
    this.bar.sprite.position.y = this.barHeight;
    drawHpBar(this.bar, 1, this.def.boss);

    this.pos = new THREE.Vector3();
    this.prev = new THREE.Vector3();
    path.posAt(0, this.pos);
    this.prev.copy(this.pos);
    this.group.position.copy(this.pos);

    // Материалы для вспышки урона.
    this.meshes = [];
    this.group.traverse((o) => { if (o.isMesh && o.material && o.material.emissive) this.meshes.push(o); });

    game.scene.add(this.group);
  }

  get cavalry() { return !!this.def.cavalry; }

  update(dt) {
    if (this.removed) return;
    if (this.dying) {
      this.dieT += dt;
      this.anim.die(dt);
      if (this.dieT > 1.4) this._remove();
      return;
    }

    if (this.slowT > 0) this.slowT -= dt;
    const speed = this.baseSpeed * (this.slowT > 0 ? 0.55 : 1);
    this.d += speed * dt;
    this.animT += dt;

    this.path.posAt(this.d, _v);
    this.prev.copy(this.pos);
    this.pos.copy(_v);

    // Разворот по направлению движения.
    const dx = this.pos.x - this.prev.x, dz = this.pos.z - this.prev.z;
    if (dx * dx + dz * dz > 0.000001) {
      const targetYaw = Math.atan2(dx, dz);
      let dy = targetYaw - this.group.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.group.rotation.y += dy * Math.min(1, dt * 10);
    }
    this.group.position.copy(this.pos);
    this.anim.walk(dt, speed, this.animT);

    // Вспышка урона.
    if (this.flashT > 0) {
      this.flashT -= dt;
      const k = Math.max(0, this.flashT / 0.12);
      for (const m of this.meshes) m.material.emissive.setRGB(k * 0.9, k * 0.1, k * 0.05);
      if (this.flashT <= 0) for (const m of this.meshes) m.material.emissive.setRGB(0, 0, 0);
    }

    if (this.d >= this.path.total) {
      this.reached = true;
      this.game.enemyReachedAul(this);
      this._remove();
    }
  }

  damage(n, { slow = 0 } = {}) {
    if (this.dying || this.reached) return false;
    this.hp -= n;
    this.flashT = 0.12;
    drawHpBar(this.bar, this.hp / this.maxHp, this.def.boss);
    if (slow > 0 && this.cavalry) this.slowT = Math.max(this.slowT, slow);
    if (this.hp <= 0) {
      this.dying = true;
      this.game.onEnemyKilled(this);
      return true;
    }
    return false;
  }

  _remove() {
    if (this.removed) return;
    this.removed = true;
    this.game.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => m.dispose());
      }
    });
    this.bar.tex.dispose();
  }
}
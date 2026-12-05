import * as THREE from 'three';
import { createTowerMesh, createInfantry, createCavalry, flashTexture, smokeTexture } from './models.js';
import { enemyStats, towerStats } from './levels.js';

// ───────── полоска HP над головой ─────────
function makeHpSprite(color = '#7fc46a') {
  const c = document.createElement('canvas'); c.width = 64; c.height = 9;
  const texture = new THREE.CanvasTexture(c);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(0.66, 0.1, 1);
  const ctx = c.getContext('2d');
  const update = (ratio) => {
    ctx.clearRect(0, 0, 64, 9);
    ctx.fillStyle = 'rgba(12,14,12,0.85)';
    ctx.fillRect(0, 0, 64, 9);
    ctx.fillStyle = color;
    ctx.fillRect(1.5, 1.5, 61 * Math.max(0, Math.min(1, ratio)), 6);
    texture.needsUpdate = true;
  };
  update(1);
  return { sprite, update };
}

const FLOOR_EPS = 0.02;

// ───────── враг ─────────
export class Enemy {
  constructor({ type, path, levelDef, waveIndex, terrain, scene }) {
    const stats = enemyStats(levelDef, waveIndex, type);
    this.type = type;
    this.path = path;
    this.terrain = terrain;
    this.hp = stats.hp;
    this.hpMax = stats.hp;
    this.speed = stats.speed;
    this.reward = stats.reward;
    this.attackDmg = stats.attackDmg;
    this.attackRate = stats.attackRate;
    this.progress = 0;
    this.pos = new THREE.Vector3();
    this.animT = Math.random() * 6;
    this.attackTimer = 0;
    this.dead = false;
    this.deathT = 0;
    this.inVillage = false;
    this.attackAnim = 0;

    if (type === 'cavalry') {
      this.mesh = createCavalry(Math.random() * 1000);
      this.hpBar = makeHpSprite('#e0914a');
      this.hpBar.sprite.position.y = 1.95;
    } else {
      this.mesh = createInfantry(Math.random() * 1000);
      this.hpBar = makeHpSprite('#8fd07e');
      this.hpBar.sprite.position.y = 1.42;
    }
    this.mesh.add(this.hpBar.sprite);
    this.mesh.visible = true;
    scene.add(this.mesh);
    this.flashSprite = this.mesh.userData.flash;
    this.flashT = 0;
    this.shake = 0;
    this.moveAlong(0);
  }

  get active() { return !this.dead; }

  moveAlong(ds) {
    this.progress += ds;
    const total = this.path.total;
    this.progress = Math.min(this.progress, total - 0.35);
    const [x, z] = this.path.pointAt(this.progress);
    const [nx, nz] = this.path.pointAt(Math.min(this.progress + 0.35, total));
    this.pos.set(x, 0, z);
    this.pos.y = this.terrain.heightAt(x, z);
    this.mesh.position.copy(this.pos);
    const dx = nx - x, dz = nz - z;
    if (Math.hypot(dx, dz) > 0.01) this.mesh.rotation.y = Math.atan2(dx, dz);
    return this.progress >= total - 0.45;
  }

  setProgressByGame(dt) {
    if (this.inVillage) return;
    if (this.progress >= this.path.total - 0.4) {
      this.inVillage = true;
      return;
    }
    const arrived = this.moveAlong(this.speed * dt);
    this.animT += dt * this.speed * (this.type === 'cavalry' ? 2.7 : 3.1);
    this.animate(dt);
  }

  animate(dt) {
    const u = this.mesh.userData;
    const t = this.animT;
    const gallop = this.type === 'cavalry';
    if (gallop) {
      // ноги: пара-диагональ
      const legs = u.legs;
      const ph = t * 1.9;
      legs[0].rotation.x = Math.sin(ph) * 0.75;
      legs[3].rotation.x = Math.sin(ph) * 0.75;
      legs[1].rotation.x = Math.sin(ph + Math.PI) * 0.75;
      legs[2].rotation.x = Math.sin(ph + Math.PI) * 0.75;
      this.mesh.position.y = this.pos.y + Math.abs(Math.sin(ph * 0.5)) * 0.09;
      u.neck.rotation.x = -0.62 + Math.sin(ph * 0.6) * 0.08;
      u.rider.position.y = 1.06 + Math.sin(ph * 0.5) * 0.04;
      u.rider.rotation.z = Math.sin(ph * 0.5) * 0.05;
    } else {
      const s = Math.sin(t) * 0.7;
      u.legs[0].rotation.x = s;
      u.legs[1].rotation.x = -s;
      // лёгкое покачивание
      u.aim.rotation.x = Math.sin(t * 0.5) * 0.06 + (this.attackAnim > 0 ? -0.35 : 0.12);
      this.mesh.position.y = this.pos.y + Math.abs(Math.sin(t)) * 0.045;
    }
    if (this.attackAnim > 0) {
      this.attackAnim = Math.max(0, this.attackAnim - dt);
    }
    // вспышка выстрела
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0 && this.flashSprite) {
        this.flashSprite.visible = false;
        this.flashSprite.scale.set(0.001, 0.001, 1);
      }
    }
    if (this.shake > 0) {
      this.shake -= dt;
      this.mesh.position.y = this.pos.y + Math.abs(Math.sin(this.shake * 40)) * 0.12 * this.shake * 3;
    }
  }

  attack(dt) {
    if (!this.inVillage) return false;
    this.attackTimer -= dt;
    if (this.attackTimer <= 0) {
      this.attackTimer = this.attackRate;
      this.attackAnim = 0.32;
      this.flashT = 0.09;
      if (this.flashSprite) {
        this.flashSprite.visible = true;
        this.flashSprite.scale.set(0.7, 0.7, 1);
      }
      return true; // выстрелил
    }
    return false;
  }

  takeDamage(amount) {
    if (this.dead) return;
    this.hp -= amount;
    this.shake = 0.27;
    if (this.hpBar) this.hpBar.update(this.hp / this.hpMax);
    if (this.hp <= 0) this.die();
  }

  die() {
    this.dead = true;
    this.deathT = 0;
    this.inVillage = false;
    if (this.hpBar) this.hpBar.sprite.visible = false;
    if (this.flashSprite) this.flashSprite.visible = false;
    // падение: повернуть по горизонтали
    this.mesh.rotation.x = Math.PI / 2 - 0.12;
  }

  update(dt) {
    if (this.dead) {
      this.deathT += dt;
      if (this.deathT > 1.35) return 'remove';
      return 'alive';
    }
    if (this.inVillage) {
      const fired = this.attack(dt);
      return { fired };
    }
    this.setProgressByGame(dt);
    return 'alive';
  }

  removeFrom(scene) {
    scene.remove(this.mesh);
  }
}

// ───────── башня ─────────
export class Tower {
  constructor({ game, type, x, z, terrain, scene, level = 0 }) {
    this.game = game;
    this.type = type;
    this.x = x; this.z = z;
    this.level = level;
    this.terrain = terrain;
    this.scene = scene;
    this.mesh = createTowerMesh(type, level);
    this.mesh.position.set(x, terrain.heightAt(x, z), z);
    this.baseY = terrain.heightAt(x, z);
    scene.add(this.mesh);
    this.cooldown = Math.random() * 0.3;
    this.flashT = 0;
    this.aimDeg = 0;
    this.muzzle = new THREE.Vector3();
    this.damageDealt = 0;
    this.shots = 0;
    this.applyLevel();
  }

  applyLevel() {
    const s = towerStats(this.type, this.level);
    this.range = s.range;
    this.damage = s.damage;
    this.rate = s.rate;
    this.splash = s.splash ?? 0;
    this.cavMul = s.cavMul;
  }

  replaceMesh(level) {
    const pos = { x: this.mesh.position.x, y: this.mesh.position.y, z: this.mesh.position.z };
    this.scene.remove(this.mesh);
    this.mesh = createTowerMesh(this.type, level);
    this.mesh.position.set(pos.x, pos.y, pos.z);
    this.scene.add(this.mesh);
  }

  canTarget(enemy) {
    if (enemy.dead) return false;
    const dx = enemy.pos.x - this.x, dz = enemy.pos.z - this.z;
    return Math.hypot(dx, dz) <= this.range;
  }

  pickTarget() {
    // ближайший к поселению (максимум прогресса)
    let best = null;
    for (const e of this.game.enemies) {
      if (!this.canTarget(e)) continue;
      if (!best || e.progress > best.progress) best = e;
    }
    return best;
  }

  faceTarget(target) {
    const aim = this.mesh.userData.aim;
    const dx = target.pos.x - this.x, dz = target.pos.z - this.z;
    const desired = Math.atan2(dx, dz);
    // плавный поворот
    let diff = desired - this.aimDeg;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.aimDeg += diff * 0.18;
    aim.rotation.y = this.aimDeg;
  }

  update(dt) {
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) {
        const flash = this.mesh.userData.flash;
        if (flash) { flash.visible = false; flash.scale.set(0.001, 0.001, 1); }
      }
    }
    const target = this.pickTarget();
    if (!target) { this.faceIdle(dt); return; }
    this.faceTarget(target);
    if (this.cooldown <= 0) {
      this.cooldown = 1 / this.rate;
      this.fire(target);
    }
  }

  faceIdle(dt) {
    const aim = this.mesh.userData.aim;
    if (aim) aim.rotation.y += Math.sin(performance.now() * 0.0004 + this.x) * 0.002;
  }

  muzzleWorld() {
    const flash = this.mesh.userData.flash;
    if (!flash) return this.mesh.position.clone();
    return flash.getWorldPosition(this.muzzle.set(0, 0, 0));
  }

  fire(target) {
    this.shots++;
    const flash = this.mesh.userData.flash;
    const isCannon = this.type === 'artillery';
    if (flash) {
      flash.visible = true;
      const s = isCannon ? 1.35 : 0.48;
      flash.scale.set(s, s, 1);
      this.flashT = isCannon ? 0.13 : 0.07;
    }
    const muzzlePos = this.muzzleWorld().clone();

    if (isCannon) {
      this.game.onCannonFire(muzzlePos, target.pos.clone(), this.damage, this.splash, this.cavMul);
      return;
    }
    // точная стрельба за мгновение
    const enemyType = target.type;
    const dmg = enemyType === 'cavalry' ? this.damage * this.cavMul : this.damage;
    this.game.onHit({ target, damage: dmg, muzzlePos, type: this.type });
  }
}

// ───────── снаряд артиллерии ─────────
export class Projectile {
  constructor({ from, to, duration, damage, splash, cavMul, ownerType, scene, game }) {
    this.from = from.clone();
    this.to = to.clone();
    this.duration = duration;
    this.t = 0;
    this.damage = damage;
    this.splash = splash;
    this.cavMul = cavMul;
    this.ownerType = ownerType;
    this.scene = scene;
    this.game = game;
    this.dead = false;
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshStandardMaterial({ color: 0x24201c, roughness: 0.6, metalness: 0.3 }));
    this.mesh.castShadow = true;
    scene.add(this.mesh);
  }
  update(dt) {
    this.t += dt;
    const k = Math.min(1, this.t / this.duration);
    const x = this.from.x + (this.to.x - this.from.x) * k;
    const z = this.from.z + (this.to.z - this.from.z) * k;
    const peak = 4.5 + this.from.distanceTo(this.to) * 0.22;
    const y = this.from.y + (this.to.y + 0.6 - this.from.y) * k + Math.sin(k * Math.PI) * peak;
    this.mesh.position.set(x, y, z);
    if (k >= 1) {
      this.dead = true;
      this.scene.remove(this.mesh);
      this.game.onCannonLand(this.to.clone(), this.damage, this.splash, this.cavMul);
      return false;
    }
    return true;
  }
}

// ───────── частицы и тексты ─────────
const SPRITE_POOL = [];
export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
  }
  spawnSprite(tex, color, pos, scale, fadeTime, grow = 0.8, opacity0 = 0.9) {
    const m = new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity: opacity0, depthWrite: false });
    const s = new THREE.Sprite(m);
    s.position.copy(pos);
    s.scale.set(scale, scale, 1);
    this.scene.add(s);
    const item = { s, life: 0, fade: fadeTime, grow, opacity0 };
    this.items.push(item);
    return item;
  }
  puff(pos, scale = 0.8, opacity0 = 0.75) {
    return this.spawnSprite(smokeTexture(), 0xb8b4ac, pos, scale, 0.7, 1.1, opacity0);
  }
  flash(pos, scale = 1.0) {
    const it = this.spawnSprite(flashTexture(), 0xffdd99, pos, scale, 0.12, 0.1, 0.95);
    it.s.material.blending = THREE.AdditiveBlending;
    return it;
  }
  text(pos, text, color = '#e8d391') {
    const c = document.createElement('canvas'); c.width = 128; c.height = 40;
    const ctx = c.getContext('2d');
    ctx.font = 'bold 24px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,10,10,0.85)';
    ctx.strokeText(text, 64, 28);
    ctx.fillStyle = color;
    ctx.fillText(text, 64, 28);
    const texture = new THREE.CanvasTexture(c);
    const m = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
    const s = new THREE.Sprite(m);
    s.position.copy(pos).add(new THREE.Vector3(0, 0.2, 0));
    s.scale.set(1.1, 0.34, 1);
    this.scene.add(s);
    const item = { s, life: 0, fade: 1.15, grow: 0.55, opacity0: 1, isText: true };
    this.items.push(item);
    return item;
  }
  clear() {
    for (const it of this.items) {
      this.scene.remove(it.s);
      it.s.material.map?.dispose();
      it.s.material.dispose();
    }
    this.items = [];
  }
  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life += dt;
      const k = Math.min(1, it.life / it.fade);
      const sc = it.s.scale.x + it.grow * dt;
      it.s.scale.set(sc, sc, 1);
      it.s.material.opacity = it.opacity0 * (1 - k);
      it.s.position.y += dt * (it.isText ? 0.85 : 0.55);
      if (k >= 1) {
        this.scene.remove(it.s);
        it.s.material.map?.dispose();
        it.s.material.dispose();
        this.items.splice(i, 1);
      }
    }
  }
}

// ───────── усечение текста ─────────
export function pointsColorFor(type) {
  return type === 'cavalry' ? '#e0914a' : '#8fd07e';
}

// Враги: пехота и конница Российской империи (вымышленный эпизод).
// Анимации ходьбы и галопа, полосы здоровья, вспышки попаданий, смерти,
// штурм селения.
import * as THREE from 'three';
import { makeHuman, makeHorse } from './models.js';
import { clamp } from './util.js';

export const ENEMY_TYPES = {
  yeger: {
    id: 'yeger', name: 'Егерь', hp: 34, speed: 3.3, dmg: 1, bounty: 6,
    desc: 'Лёгкая пехота: быстрая и хрупкая, идёт вразброс.',
    chip: '#5a7a4a',
    human: { coat: '#41573c', pants: '#333d2e', hat: 'cap', weapon: 'musket' },
  },
  pehot: {
    id: 'pehot', name: 'Пехотинец', hp: 72, speed: 2.2, dmg: 1, bounty: 9,
    desc: 'Линейная пехота: держит строй, бьёт залпами.',
    chip: '#4a5a72',
    human: { coat: '#3f4a5c', pants: '#343b46', hat: 'shako', weapon: 'musket', crossBelt: true },
  },
  gren: {
    id: 'gren', name: 'Гренадёр', hp: 215, speed: 1.5, dmg: 2, bounty: 18,
    armorArrow: 0.5,
    desc: 'Тяжёлая пехота в высоких шапках. Стрелы рикошетят: урон лучников вдвое ниже.',
    chip: '#6a4a5a',
    human: { coat: '#3f4a5c', pants: '#343b46', hat: 'fur', weapon: 'pique', crossBelt: true },
  },
  kazak: {
    id: 'kazak', name: 'Казак', hp: 95, speed: 3.9, dmg: 2, bounty: 12, mounted: true,
    desc: 'Конница: очень быстрая, проскакивает огонь медленных башен.',
    chip: '#8a6a3a', horse: '#5a4632',
    human: { coat: '#3a3a3e', pants: '#2c2c30', hat: 'papaha', weapon: 'saber', longCoat: true, gazyr: true },
  },
  dragun: {
    id: 'dragun', name: 'Драгун', hp: 175, speed: 3.0, dmg: 2, bounty: 16, mounted: true,
    desc: 'Тяжёлая конница: крепче казаков, но тоже боится огня по площади.',
    chip: '#3a5a8a', horse: '#3a3228',
    human: { coat: '#2e3e5c', pants: '#343b46', hat: 'shako', weapon: 'saber', crossBelt: true },
  },
  ofit: {
    id: 'ofit', name: 'Полковник', hp: 980, speed: 2.0, dmg: 6, bounty: 120, mounted: true, boss: true,
    desc: 'Командир отряда. Если пустит к селению — потеряешь почти треть прочности.',
    chip: '#aa2222', horse: '#1f1a16',
    human: { coat: '#31456b', pants: '#d8d2c0', hat: 'shako', weapon: 'saber', epaulets: true, crossBelt: true },
  },
};

let seq = 1;
const _qTmp = new THREE.Quaternion();

export class Enemy {
  constructor(typeId, pathObj, offset, game) {
    this.uid = seq++;
    this.typeId = typeId;
    this.def = ENEMY_TYPES[typeId];
    this.path = pathObj;
    this.offset = offset;
    this.game = game;
    this.d = 0;
    this.progress = 0;
    this.maxHp = this.def.hp;
    this.hp = this.def.hp;
    this.speed = this.def.speed * (0.92 + Math.random() * 0.16);
    this.alive = true;
    this.state = 'walk'; // walk | attack | dead
    this.attackT = 0;
    this.deathT = 0;
    this.flashT = 0;
    this.phase = Math.random() * 10;
    this.x = 0; this.z = 0; this.y = 0;
    this._build();
    this._placeOnPath();
  }

  _build() {
    const d = this.def;
    const g = new THREE.Group();
    this.parts = {};
    if (d.mounted) {
      const horse = makeHorse(d.horse, { saddle: true });
      g.add(horse.group);
      this.horse = horse;
      const rider = makeHuman({ ...d.human });
      rider.group.position.set(0, 1.32, -0.05);
      rider.group.scale.setScalar(d.boss ? 1.05 : 0.95);
      g.add(rider.group);
      this.rider = rider;
      this.parts = rider.parts;
      this.height = d.boss ? 3.1 : 2.7;
      if (d.boss) {
        // знамя полка за всадником
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.2, 5),
          new THREE.MeshStandardMaterial({ color: '#5a3d22', roughness: 1 }));
        pole.position.set(0.25, 1.9, -0.5);
        pole.rotation.x = -0.25;
        g.add(pole);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.36),
          new THREE.MeshStandardMaterial({ color: '#8a1f1f', side: THREE.DoubleSide, roughness: 1 }));
        flag.position.set(0.52, 2.75, -0.62);
        g.add(flag);
        this.parts.flag = flag;
      }
    } else {
      const hum = makeHuman(d.human);
      g.add(hum.group);
      this.human = hum;
      this.parts = hum.parts;
      this.height = d.boss ? 2.4 : 2.0;
      if (d.id === 'gren') hum.group.scale.setScalar(1.08);
    }
    // уникальные материалы для вспышек и затухания
    this.mats = [];
    g.traverse(o => {
      if (o.isMesh) {
        o.material = o.material.clone();
        o.material.transparent = true;
        this.mats.push(o.material);
      }
    });
    // полоса здоровья
    const barW = d.boss ? 1.7 : 0.95;
    const barG = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(barW, 0.14),
      new THREE.MeshBasicMaterial({ color: '#1a1512', transparent: true, opacity: 0.75, depthWrite: false }));
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(barW - 0.06, 0.09),
      new THREE.MeshBasicMaterial({ color: '#7ac74f', depthWrite: false }));
    fill.position.z = 0.001;
    barG.add(bg, fill);
    barG.position.y = this.height;
    barG.renderOrder = 10;
    g.add(barG);
    this.hpBar = barG;
    this.hpFill = fill;
    this.hpBarW = barW - 0.06;
    this.group = g;
  }

  _placeOnPath() {
    const p = this.path.pointAt(0);
    const px = -p.dz, pz = p.dx;
    this.x = p.x + px * this.offset;
    this.z = p.z + pz * this.offset;
    this.y = p.y;
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = Math.atan2(p.dx, p.dz);
  }

  update(dt, camera) {
    if (this.state === 'dead') {
      this.deathT += dt;
      const t = Math.min(1, this.deathT / 0.55);
      const e = 1 - (1 - t) * (1 - t);
      this.group.rotation.x = -e * Math.PI * 0.5;
      if (this.deathT > 0.55) {
        this.group.position.y -= dt * 0.5;
        const fade = clamp(1 - (this.deathT - 0.55) / 0.7, 0, 1);
        for (const m of this.mats) m.opacity = fade;
        this.hpBar.visible = false;
      }
      return this.deathT < 1.3;
    }

    if (this.state === 'attack') {
      this.attackT += dt;
      // анимация удара по селению
      const p = this.parts;
      if (p.rArm) p.rArm.rotation.x = -0.6 - Math.abs(Math.sin(this.attackT * 9)) * 1.2;
      if (this.attackT > 0.95) {
        this.game.villageHit(this);
        this.die(false);
      }
      return true;
    }

    // движение
    this.d += this.speed * dt;
    this.progress = this.d / this.path.length;
    if (this.d >= this.path.length) {
      this.state = 'attack';
      this.attackT = 0;
      const v = this.game.villageCenter;
      this.group.rotation.y = Math.atan2(v.x - this.x, v.z - this.z);
      return true;
    }
    const p = this.path.pointAt(this.d);
    const px = -p.dz, pz = p.dx;
    this.x = p.x + px * this.offset;
    this.z = p.z + pz * this.offset;
    this.y = p.y;
    this.group.position.set(this.x, this.y, this.z);
    const wantYaw = Math.atan2(p.dx, p.dz);
    let diff = wantYaw - this.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.group.rotation.y += diff * Math.min(1, dt * 6);

    // анимации
    this.phase += dt * this.speed * 2.6;
    const sw = Math.sin(this.phase);
    if (this.def.mounted) {
      const hs = this.horse;
      // галоп: диагональные пары
      hs.legs[0].rotation.x = sw * 0.7;
      hs.legs[3].rotation.x = sw * 0.7;
      hs.legs[1].rotation.x = -sw * 0.7;
      hs.legs[2].rotation.x = -sw * 0.7;
      hs.group.position.y = Math.abs(Math.sin(this.phase * 0.5)) * 0.09;
      hs.neck.rotation.x = Math.sin(this.phase * 0.5) * 0.08;
      if (this.rider) {
        this.rider.group.position.y = 1.32 + Math.abs(Math.sin(this.phase * 0.5)) * 0.05;
        const rp = this.rider.parts;
        if (rp.lLeg) rp.lLeg.rotation.x = 0.5;
        if (rp.rLeg) rp.rLeg.rotation.x = 0.5;
        if (rp.lArm) rp.lArm.rotation.x = -0.35;
        if (rp.rArm) rp.rArm.rotation.x = -0.55;
      }
      if (this.parts.flag) this.parts.flag.rotation.y = Math.sin(this.phase * 0.7) * 0.3;
    } else {
      const hp = this.human.parts;
      hp.lLeg.rotation.x = sw * 0.55;
      hp.rLeg.rotation.x = -sw * 0.55;
      hp.lArm.rotation.x = -sw * 0.4;
      hp.rArm.rotation.x = sw * 0.4 - 0.15;
      this.group.position.y = this.y + Math.abs(Math.sin(this.phase)) * 0.045;
    }

    // вспышка урона
    if (this.flashT > 0) {
      this.flashT -= dt;
      const k = clamp(this.flashT / 0.12, 0, 1);
      for (const m of this.mats) m.emissive.setRGB(k * 0.7, k * 0.25, k * 0.15);
    }

    // полоса здоровья — билборд (с учётом поворота родителя)
    this.group.getWorldQuaternion(_qTmp).invert();
    this.hpBar.quaternion.copy(_qTmp).multiply(camera.quaternion);
    const frac = clamp(this.hp / this.maxHp, 0, 1);
    this.hpFill.scale.x = Math.max(0.001, frac);
    this.hpFill.position.x = -this.hpBarW * (1 - frac) / 2;
    this.hpFill.material.color.setHex(frac > 0.5 ? 0x7ac74f : (frac > 0.25 ? 0xe0a83c : 0xc0392b));
    return true;
  }

  takeDamage(dmg, kind) {
    if (!this.alive || this.state === 'dead') return 0;
    let d = dmg;
    if (kind === 'arrow' && this.def.armorArrow) d *= this.def.armorArrow;
    this.hp -= d;
    this.flashT = 0.12;
    if (this.hp <= 0) {
      this.die(true);
      return d;
    }
    return d;
  }

  die(byPlayer) {
    if (this.state === 'dead') return;
    this.alive = false;
    this.state = 'dead';
    this.deathT = 0;
    this.game.onEnemyDeath(this, byPlayer);
  }
}

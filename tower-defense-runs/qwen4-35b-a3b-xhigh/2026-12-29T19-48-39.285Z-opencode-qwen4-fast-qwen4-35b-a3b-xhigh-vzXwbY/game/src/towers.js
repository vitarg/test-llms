// Башни: три типа с улучшениями, процедурные модели вайнахских башен,
// наведение и огонь. Силуэты различимы: лучники — деревянный верх с крышей,
// аркебузиры — высокая каменная с зубцами и бойницами, камнеметы —
// приземистые с жаровнями.
import * as THREE from 'three';
import { makeStoneTexture, makeWoodTexture, makeThatchTexture } from './textures.js';
import { makeHuman, makeFlag, makeSoftTexture, mat } from './models.js';
import { clamp } from './util.js';

export const TOWER_TYPES = {
  archer: {
    id: 'archer', name: 'Лучники', cost: 70, range: 11, dmg: 9, rate: 1.15, kind: 'arrow',
    desc: 'Дешёвые и скорострельные. Хороши против одиночек и в первой половине волны.',
    color: '#8aa84e',
    upgrades: [
      { cost: 55, name: 'Крепчий лук', desc: '+5 урона, +2 дальности, +0.15 скорострельности', dmg: 5, range: 2, rate: 0.15 },
      { cost: 95, name: 'Боевые лучники', desc: '+6 урона, +0.5 скорострельности', dmg: 6, rate: 0.5 },
    ],
  },
  musket: {
    id: 'musket', name: 'Аркебузиры', cost: 130, range: 16.5, dmg: 36, rate: 0.4, kind: 'musket',
    desc: 'Дальнобойные и пробивные. Медленная перезарядка — бьёт толстых и на дистанции.',
    color: '#5a7a9a',
    upgrades: [
      { cost: 85, name: 'Быстрая перезарядка', desc: '+0.22 скорострельности', rate: 0.22 },
      { cost: 130, name: 'Точное прицеливание', desc: '+22 урона, +2.5 дальности', dmg: 22, range: 2.5 },
    ],
  },
  stone: {
    id: 'stone', name: 'Камнеметы', cost: 105, range: 10.5, dmg: 24, rate: 0.5, kind: 'stone', aoe: 3.4,
    desc: 'Камень падает по площади. Лучший ответ на стройную конницу и толпу.',
    color: '#a8763e',
    upgrades: [
      { cost: 75, name: 'Большее пятно', desc: '+1.2 радиуса, +8 урона', aoe: 1.2, dmg: 8 },
      { cost: 115, name: 'Горючая смола', desc: '+14 урона, +0.6 радиуса, +0.1 скорострельности', dmg: 14, aoe: 0.6, rate: 0.1 },
    ],
  },
};

export function computeStats(typeId, level) {
  const t = TOWER_TYPES[typeId];
  const s = { dmg: t.dmg, range: t.range, rate: t.rate, aoe: t.aoe || 0, kind: t.kind };
  for (let i = 0; i < level; i++) {
    const u = t.upgrades[i];
    if (u.dmg) s.dmg += u.dmg;
    if (u.range) s.range += u.range;
    if (u.rate) s.rate += u.rate;
    if (u.aoe) s.aoe += u.aoe;
  }
  return s;
}

const stoneTexCache = {};
function stoneTex(seed, color) {
  const k = seed + color.join();
  if (!stoneTexCache[k]) stoneTexCache[k] = makeStoneTexture(seed, color);
  return stoneTexCache[k];
}

function taperedShaft(rBottom, rTop, h, tex, repeatY) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, h, 4, 1);
  geo.rotateY(Math.PI / 4);
  const t2 = tex.clone();
  t2.needsUpdate = true;
  t2.repeat.set(2, repeatY);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t2, roughness: 1, flatShading: true }));
  m.position.y = h / 2;
  m.castShadow = m.receiveShadow = true;
  return m;
}

function crenellationRing(radius, y, count, size, material) {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(size, size * 1.2, size * 0.6);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const m = new THREE.Mesh(geo, material);
    m.position.set(Math.sin(a) * radius, y, Math.cos(a) * radius);
    m.rotation.y = a;
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

// Защитник на верху башни
function makeDefender(typeId, level) {
  const opts = { hat: 'papaha', skin: '#c99a72' };
  if (typeId === 'archer') {
    Object.assign(opts, {
      coat: level >= 2 ? '#33302b' : '#3d3a35',
      pants: '#2b2824', weapon: 'bow', longCoat: true, gazyr: level >= 1,
    });
  } else if (typeId === 'musket') {
    Object.assign(opts, {
      coat: level >= 2 ? '#2c2a26' : '#37332e',
      pants: '#26231f', weapon: 'musket', longCoat: true, gazyr: true,
      epaulets: level >= 2,
    });
  } else {
    Object.assign(opts, {
      coat: level >= 2 ? '#4a3a28' : '#54422e',
      pants: '#33291d', weapon: 'stone', longCoat: false,
    });
  }
  const h = makeHuman(opts);
  h.group.scale.setScalar(0.82);
  return h;
}

// Строит модель башни. Возвращает {group, defenders, topY, flames, flags}
export function buildTowerMesh(typeId, level) {
  const group = new THREE.Group();
  const defenders = [];
  const flames = [];
  const flags = [];
  const woodTex = makeWoodTexture();
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.95 });
  const thatchMat = new THREE.MeshStandardMaterial({ map: makeThatchTexture(), roughness: 1 });

  if (typeId === 'archer') {
    const h = 4.6;
    group.add(taperedShaft(1.45, 1.12, h, stoneTex(31, [172, 154, 122]), 3));
    const band = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.22, 2.5), mat('#8a7a5e'));
    band.position.y = h * 0.55; band.rotation.y = Math.PI / 4;
    group.add(band);
    const platY = h;
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.35, 0.22, 8), woodMat);
    plat.position.y = platY + 0.11; plat.castShadow = true;
    group.add(plat);
    if (level >= 1) {
      const rail = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.05, 4, 8), woodMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.y = platY + 0.75;
      group.add(rail);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), woodMat);
        post.position.set(Math.sin(a) * 1.45, platY + 0.5, Math.cos(a) * 1.45);
        group.add(post);
      }
    }
    const roofY = platY + (level >= 2 ? 1.75 : 1.55);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, roofY - platY, 0.1), woodMat);
      post.position.set(Math.sin(a) * 1.2, (platY + roofY) / 2, Math.cos(a) * 1.2);
      group.add(post);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.85, 0.95, 8), thatchMat);
    roof.position.y = roofY + 0.45;
    roof.castShadow = true;
    group.add(roof);
    if (level >= 2) {
      const f = makeFlag('#7a9a4a');
      f.group.position.set(0, roofY + 0.9, 0);
      f.group.scale.setScalar(0.7);
      group.add(f.group);
      flags.push(f.flag);
    }
    const nDef = level >= 1 ? 2 : 1;
    for (let i = 0; i < nDef; i++) {
      const d = makeDefender('archer', level);
      const a = nDef === 1 ? 0 : (i === 0 ? -0.5 : 0.5);
      d.group.position.set(Math.sin(a) * 0.55, platY + 0.22, Math.cos(a) * 0.55);
      group.add(d.group);
      defenders.push(d);
    }
    return { group, defenders, topY: platY + 0.22, flames, flags };
  }

  if (typeId === 'musket') {
    const h = 6.4;
    group.add(taperedShaft(1.5, 1.02, h, stoneTex(32, [140, 140, 133]), 4));
    const portMat = mat('#1a1a18');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      for (const yy of [h * 0.45, h * 0.68]) {
        const port = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.14), portMat);
        port.position.set(Math.sin(a) * 1.16, yy, Math.cos(a) * 1.16);
        port.rotation.y = a;
        group.add(port);
      }
    }
    const platY = h;
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.2, 0.25, 8),
      new THREE.MeshStandardMaterial({ map: stoneTex(32, [150, 150, 142]), roughness: 1, flatShading: true }));
    plat.position.y = platY + 0.12; plat.castShadow = true;
    group.add(plat);
    group.add(crenellationRing(1.3, platY + 0.5, 8, 0.34,
      new THREE.MeshStandardMaterial({ map: stoneTex(32, [146, 146, 138]), roughness: 1, flatShading: true })));
    if (level >= 2) {
      group.add(crenellationRing(1.05, platY + 0.42, 6, 0.24,
        new THREE.MeshStandardMaterial({ map: stoneTex(32, [156, 156, 148]), roughness: 1, flatShading: true })));
    }
    if (level >= 1) {
      const f = makeFlag('#8a1f1f');
      f.group.position.set(0, platY + 0.25, -0.9);
      group.add(f.group);
      flags.push(f.flag);
    }
    const nDef = level >= 1 ? 2 : 1;
    for (let i = 0; i < nDef; i++) {
      const d = makeDefender('musket', level);
      const a = nDef === 1 ? 0 : (i === 0 ? -0.55 : 0.55);
      d.group.position.set(Math.sin(a) * 0.5, platY + 0.25, Math.cos(a) * 0.5);
      group.add(d.group);
      defenders.push(d);
    }
    return { group, defenders, topY: platY + 0.25, flames, flags };
  }

  // stone — камнеметы
  const h = 4.0;
  group.add(taperedShaft(1.85, 1.45, h, stoneTex(33, [152, 132, 104]), 2.5));
  const platY = h;
  const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.5, 0.25, 8),
    new THREE.MeshStandardMaterial({ map: stoneTex(33, [160, 140, 112]), roughness: 1, flatShading: true }));
  plat.position.y = platY + 0.12; plat.castShadow = true;
  group.add(plat);
  group.add(crenellationRing(1.6, platY + 0.42, 10, 0.28,
    new THREE.MeshStandardMaterial({ map: stoneTex(33, [148, 128, 100]), roughness: 1, flatShading: true })));
  const soft = makeSoftTexture();
  const nBra = level >= 1 ? 2 : 1;
  for (let i = 0; i < nBra; i++) {
    const a = nBra === 1 ? 0.6 : (i === 0 ? -0.9 : 0.9 + Math.PI);
    const bx = Math.sin(a) * 1.15, bz = Math.cos(a) * 1.15;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.16, 0.26, 7), mat('#2e2a26', { metalness: 0.3, roughness: 0.6 }));
    bowl.position.set(bx, platY + 0.55, bz);
    bowl.castShadow = true;
    group.add(bowl);
    const trip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.45, 5), mat('#2e2a26'));
    trip.position.set(bx, platY + 0.3, bz);
    group.add(trip);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({
      map: soft, color: '#ff8c2a', transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    flame.position.set(bx, platY + 0.85, bz);
    flame.scale.setScalar(level >= 2 ? 1.1 : 0.8);
    group.add(flame);
    flames.push(flame);
  }
  if (level >= 2) {
    const f = makeFlag('#a8763e');
    f.group.position.set(0, platY + 0.25, -1.1);
    group.add(f.group);
    flags.push(f.flag);
  }
  const nDef = level >= 1 ? 2 : 1;
  for (let i = 0; i < nDef; i++) {
    const d = makeDefender('stone', level);
    const a = nDef === 1 ? 0 : (i === 0 ? -0.5 : 0.5);
    d.group.position.set(Math.sin(a) * 0.5, platY + 0.25, Math.cos(a) * 0.5);
    group.add(d.group);
    defenders.push(d);
  }
  return { group, defenders, topY: platY + 0.25, flames, flags };
}

let towerIdSeq = 1;

export class Tower {
  constructor(typeId, level, x, z, y) {
    this.id = towerIdSeq++;
    this.typeId = typeId;
    this.level = level;
    this.x = x; this.z = z; this.y = y;
    this.stats = computeStats(typeId, level);
    this.cooldown = 0;
    this.target = null;
    this.fireAnim = 0;
    this.invested = TOWER_TYPES[typeId].cost;
    this.built = buildTowerMesh(typeId, level);
    this.group = this.built.group;
    this.group.position.set(x, y, z);
    this.hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(2.0, 2.0, this.built.topY + 2.2, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hitbox.position.set(x, y + (this.built.topY + 2.2) / 2, z);
    this.hitbox.userData.tower = this;
    this.rangeRing = this._makeRing(this.stats.range);
    this.rangeRing.visible = false;
    this._t = Math.random() * 10;
  }

  _makeRing(range) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(range - 0.18, range, 56),
      new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(range, 48),
      new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide })
    );
    fill.rotation.x = -Math.PI / 2;
    g.add(ring, fill);
    g.position.set(this.x, this.y + 0.15, this.z);
    return g;
  }

  get sellValue() {
    return Math.floor(this.invested * 0.6);
  }

  canUpgrade() {
    return this.level < 3;
  }

  nextUpgrade() {
    return this.level < 3 ? TOWER_TYPES[this.typeId].upgrades[this.level] : null;
  }

  applyUpgrade() {
    const u = this.nextUpgrade();
    if (!u) return null;
    this.invested += u.cost;
    this.level += 1;
    this.group.parent?.remove(this.group);
    const oldRing = this.rangeRing;
    this.built = buildTowerMesh(this.typeId, this.level);
    this.group = this.built.group;
    this.group.position.set(this.x, this.y, this.z);
    this.stats = computeStats(this.typeId, this.level);
    this.rangeRing = this._makeRing(this.stats.range);
    this.rangeRing.visible = oldRing.visible;
    oldRing.parent?.remove(oldRing);
    return u;
  }

  dispose(scene) {
    scene.remove(this.group);
    scene.remove(this.hitbox);
    scene.remove(this.rangeRing);
  }

  update(dt, enemies, api) {
    this._t += dt;
    for (const f of this.built.flames) {
      const s = (this.level >= 2 ? 1.1 : 0.8) * (1 + Math.sin(this._t * 9 + f.id) * 0.15);
      f.scale.set(s, s * (1 + Math.sin(this._t * 13) * 0.1), 1);
    }
    for (const fl of this.built.flags) {
      fl.rotation.y = Math.sin(this._t * 2.2) * 0.25;
    }
    // цель: самый продвинутый в радиусе
    let best = null, bestProg = -1;
    const r2 = this.stats.range * this.stats.range;
    for (const e of enemies) {
      if (!e.alive || e.state === 'dead') continue;
      const dx = e.x - this.x, dz = e.z - this.z;
      if (dx * dx + dz * dz > r2) continue;
      if (e.progress > bestProg) { bestProg = e.progress; best = e; }
    }
    this.target = best;
    if (best) {
      const want = Math.atan2(best.x - this.x, best.z - this.z);
      for (const d of this.built.defenders) {
        let cur = d.group.rotation.y;
        let diff = want - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        d.group.rotation.y = cur + diff * Math.min(1, dt * 8);
      }
    }
    this.cooldown -= dt;
    this.fireAnim = Math.max(0, this.fireAnim - dt);
    if (best && this.cooldown <= 0) {
      this.cooldown = 1 / this.stats.rate;
      this.fireAnim = 0.3;
      this._fire(best, api);
    }
    const fa = this.fireAnim > 0 ? Math.sin((1 - this.fireAnim / 0.3) * Math.PI) : 0;
    for (const d of this.built.defenders) {
      const p = d.parts;
      if (p.rArm) {
        if (d.parts.bow) {
          p.lArm.rotation.x = -1.2 - fa * 0.4;
          p.rArm.rotation.x = -0.9 + fa * 0.5;
        } else {
          p.rArm.rotation.x = -0.5 - fa * 1.1;
        }
      }
    }
  }

  _muzzle() {
    const d = this.built.defenders[0];
    const v = new THREE.Vector3();
    if (d) {
      d.group.getWorldPosition(v);
      v.y += 1.05;
      const fwd = new THREE.Vector3(Math.sin(d.group.rotation.y), 0, Math.cos(d.group.rotation.y));
      v.addScaledVector(fwd, 0.55);
    } else {
      v.set(this.x, this.y + this.built.topY + 1, this.z);
    }
    return v;
  }

  _fire(enemy, api) {
    const from = this._muzzle();
    const kind = this.stats.kind;
    if (kind === 'musket') api.musketFire(this, from, enemy);
    else if (kind === 'arrow') api.arrowFire(this, from, enemy);
    else api.stoneFire(this, from, enemy);
  }
}

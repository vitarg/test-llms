// Процедурные модели: солдат, конь, реквизит. Всё из примитивов three.js,
// low-poly, flatShading — «правдоподобно для эпохи, но читаемо с камеры».
import * as THREE from 'three';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) {
    matCache.set(key, new THREE.MeshStandardMaterial({
      color, roughness: opts.roughness ?? 0.92, metalness: opts.metalness ?? 0,
      flatShading: true, ...opts.extra,
    }));
  }
  return matCache.get(key);
}

function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 6) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// ---------- Солдат ----------
// opts: {coat, pants, skin, hat:'shako'|'papaha'|'fur'|'cap'|'hood',
//        weapon:'musket'|'saber'|'pique'|'bow'|'stone'|'banner'|'none',
//        crossBelt, gazyr, longCoat, epaulets}
export function makeHuman(opts = {}) {
  const o = {
    coat: '#4a5568', pants: '#2f3540', skin: '#c99a72', hat: 'cap',
    weapon: 'none', crossBelt: false, gazyr: false, longCoat: false,
    epaulets: false, ...opts,
  };
  const g = new THREE.Group();
  const parts = {};

  // Ноги (pivot в бедре)
  for (const side of ['l', 'r']) {
    const leg = new THREE.Group();
    leg.position.set(side === 'l' ? -0.1 : 0.1, 0.82, 0);
    const thigh = box(0.15, 0.56, 0.17, o.pants, 0, -0.28, 0);
    const boot = box(0.16, 0.28, 0.2, '#241d16', 0, -0.68, 0.02);
    leg.add(thigh, boot);
    g.add(leg);
    parts[side === 'l' ? 'lLeg' : 'rLeg'] = leg;
  }

  // Корпус
  if (o.longCoat) {
    // черкеска: сужающаяся кверху длинная coat-юбка
    const coatM = cyl(0.2, 0.34, 0.95, o.coat, 0, 0.95, 0, 7);
    g.add(coatM);
    const chest = box(0.4, 0.42, 0.24, o.coat, 0, 1.24, 0);
    g.add(chest);
  } else {
    const torso = box(0.42, 0.58, 0.25, o.coat, 0, 1.11, 0);
    g.add(torso);
    const hem = box(0.44, 0.16, 0.27, o.coat, 0, 0.86, 0);
    g.add(hem);
  }

  // Переbands/газыри
  if (o.crossBelt) {
    const b1 = box(0.07, 0.62, 0.02, '#e8e2d0', 0.06, 1.14, 0.135);
    b1.rotation.z = 0.62;
    const b2 = box(0.07, 0.62, 0.02, '#e8e2d0', -0.06, 1.14, 0.135);
    b2.rotation.z = -0.62;
    g.add(b1, b2);
    const belt = box(0.44, 0.06, 0.27, '#3a2c1c', 0, 0.92, 0);
    g.add(belt);
  }
  if (o.gazyr) {
    for (let r = 0; r < 3; r++) {
      for (let cIdx = 0; cIdx < 3; cIdx++) {
        const gzy = new THREE.Mesh(new THREE.SphereGeometry(0.022, 5, 4), mat('#d8d2c0'));
        gzy.position.set(-0.07 + cIdx * 0.07, 1.3 - r * 0.09, 0.13);
        g.add(gzy);
      }
    }
  }
  if (o.epaulets) {
    g.add(box(0.12, 0.05, 0.16, '#c9a227', -0.24, 1.4, 0));
    g.add(box(0.12, 0.05, 0.16, '#c9a227', 0.24, 1.4, 0));
  }

  // Руки (pivot в плече)
  for (const side of ['l', 'r']) {
    const arm = new THREE.Group();
    arm.position.set(side === 'l' ? -0.27 : 0.27, 1.34, 0);
    const upper = box(0.11, 0.34, 0.12, o.coat, 0, -0.17, 0);
    const fore = box(0.09, 0.3, 0.1, o.coat, 0, -0.46, 0.02);
    const hand = box(0.08, 0.09, 0.09, o.skin, 0, -0.62, 0.03);
    arm.add(upper, fore, hand);
    g.add(arm);
    parts[side === 'l' ? 'lArm' : 'rArm'] = arm;
  }

  // Голова
  const head = new THREE.Group();
  head.position.set(0, 1.52, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 7, 6), mat(o.skin));
  skull.castShadow = true;
  head.add(skull);
  // шапка
  if (o.hat === 'shako') {
    head.add(cyl(0.125, 0.13, 0.24, '#2e3440', 0, 0.16, 0, 8));
    head.add(cyl(0.14, 0.14, 0.03, '#22262e', 0, 0.05, 0, 8));
    head.add(box(0.16, 0.03, 0.09, '#181b21', 0, 0.06, 0.12)); // козырёк
    const plume = box(0.03, 0.12, 0.03, '#b33', 0, 0.32, -0.06);
    head.add(plume);
  } else if (o.hat === 'fur') {
    head.add(cyl(0.12, 0.135, 0.36, '#191512', 0, 0.22, 0, 7));
  } else if (o.hat === 'papaha') {
    head.add(cyl(0.135, 0.145, 0.19, '#4a4440', 0, 0.13, 0, 8));
    head.add(cyl(0.145, 0.135, 0.04, '#3a3532', 0, 0.03, 0, 8));
  } else if (o.hat === 'cap') {
    head.add(cyl(0.12, 0.125, 0.1, o.coat, 0, 0.1, 0, 7));
    head.add(box(0.14, 0.02, 0.1, '#22262e', 0, 0.06, 0.1));
  } else if (o.hat === 'hood') {
    const hoodM = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), mat('#3d3a35'));
    hoodM.position.y = 0.03;
    head.add(hoodM);
  }
  g.add(head);
  parts.head = head;

  // Оружие в правой руке
  const weapon = new THREE.Group();
  weapon.position.set(0, -0.62, 0.05);
  if (o.weapon === 'musket') {
    const stock = box(0.045, 0.06, 0.5, '#5a3d22', 0, 0, 0.18);
    const barrel = cyl(0.018, 0.018, 0.75, '#3a3f45', 0, 0.02, 0.72, 5);
    barrel.rotation.x = Math.PI / 2;
    const lock = box(0.05, 0.07, 0.1, '#6b6f75', 0.03, 0, 0.1);
    weapon.add(stock, barrel, lock);
    weapon.rotation.x = -0.5;
  } else if (o.weapon === 'saber') {
    const blade = box(0.02, 0.05, 0.72, '#b9c0c8', 0, 0, 0.4);
    blade.material = mat('#b9c0c8', { metalness: 0.5, roughness: 0.4 });
    const guard = box(0.1, 0.03, 0.03, '#8a6d2f', 0, 0, 0.05);
    weapon.add(blade, guard);
    weapon.rotation.x = -0.25;
  } else if (o.weapon === 'pique') {
    const shaft = cyl(0.02, 0.025, 1.9, '#6a4a28', 0, 0, 0.55, 5);
    shaft.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.18, 5), mat('#9aa0a8', { metalness: 0.4 }));
    tip.rotation.x = Math.PI / 2;
    tip.position.z = 1.55;
    weapon.add(shaft, tip);
    weapon.rotation.x = -0.35;
  } else if (o.weapon === 'stone') {
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), mat('#7d7568'));
    st.position.set(0, 0.02, 0.08);
    weapon.add(st);
  }
  parts.rArm.add(weapon);
  parts.weapon = weapon;

  // Лук в левой руке
  if (o.weapon === 'bow') {
    const bowG = new THREE.Group();
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.018, 4, 10, Math.PI * 1.25), mat('#6a4a28'));
    arc.rotation.z = Math.PI * 0.375;
    bowG.add(arc);
    const strG = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.33, 0), new THREE.Vector3(0, -0.33, 0),
    ]);
    const str = new THREE.Line(strG, new THREE.LineBasicMaterial({ color: '#d8d2c0' }));
    bowG.add(str);
    bowG.position.set(0, -0.6, 0.12);
    bowG.rotation.y = Math.PI / 2;
    parts.lArm.add(bowG);
    parts.bow = bowG;
  }
  if (o.weapon === 'banner') {
    const pole = cyl(0.02, 0.025, 1.7, '#5a3d22', 0, 0.5, 0.05, 5);
    weapon.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.32), mat('#8a1f1f', { extra: { side: THREE.DoubleSide } }));
    flag.position.set(0.26, 1.15, 0.05);
    weapon.add(flag);
    parts.flag = flag;
  }

  g.traverse(m => { if (m.isMesh) { m.castShadow = true; } });
  return { group: g, parts };
}

// ---------- Конь ----------
export function makeHorse(color = '#4a3628', opts = {}) {
  const g = new THREE.Group();
  const legs = [];
  const bodyC = color;
  const darkC = '#241a12';

  const body = box(0.52, 0.62, 1.25, bodyC, 0, 1.02, 0);
  g.add(body);
  const chest = box(0.46, 0.5, 0.3, bodyC, 0, 1.0, 0.62);
  g.add(chest);
  // шея
  const neck = new THREE.Group();
  neck.position.set(0, 1.22, 0.68);
  const neckM = box(0.2, 0.62, 0.26, bodyC, 0, 0.24, 0.1);
  neckM.rotation.x = 0.5;
  neck.add(neckM);
  const headM = box(0.15, 0.19, 0.44, bodyC, 0, 0.5, 0.32);
  headM.rotation.x = 0.25;
  neck.add(headM);
  const earG = new THREE.BoxGeometry(0.04, 0.09, 0.03);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(earG, mat(bodyC));
    ear.position.set(s * 0.05, 0.62, 0.2);
    neck.add(ear);
  }
  const mane = box(0.05, 0.5, 0.1, darkC, 0, 0.32, -0.02);
  mane.rotation.x = 0.5;
  neck.add(mane);
  g.add(neck);
  // хвост
  const tail = box(0.09, 0.5, 0.12, darkC, 0, 0.95, -0.68);
  tail.rotation.x = -0.35;
  g.add(tail);
  // нога: 4 шт, pivot в плече/бедре
  const legPos = [[-0.17, 0.5], [0.17, 0.5], [-0.19, -0.48], [0.19, -0.48]];
  for (const [lx, lz] of legPos) {
    const leg = new THREE.Group();
    leg.position.set(lx, 0.85, lz);
    const upper = box(0.12, 0.45, 0.14, bodyC, 0, -0.22, 0);
    const lower = box(0.09, 0.42, 0.1, lz > 0 ? bodyC : bodyC, 0, -0.62, 0.01);
    const hoof = box(0.1, 0.1, 0.12, darkC, 0, -0.85, 0.02);
    leg.add(upper, lower, hoof);
    g.add(leg);
    legs.push(leg);
  }
  // седло/подпруга для всадника
  if (opts.saddle) {
    const saddle = box(0.4, 0.1, 0.5, '#3a2c1c', 0, 1.36, 0.05);
    g.add(saddle);
    const blanket = box(0.44, 0.04, 0.56, '#7a1f1f', 0, 1.3, 0.05);
    g.add(blanket);
  }
  g.traverse(m => { if (m.isMesh) m.castShadow = true; });
  return { group: g, legs, neck, head: headM, tail };
}

// ---------- Реквизит ----------
let softTex = null;
export function makeSoftTexture() {
  if (softTex) return softTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  softTex = new THREE.CanvasTexture(c);
  return softTex;
}

export function makeChevron(color = '#ffcf4d') {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.55);
  shape.lineTo(0.5, -0.1);
  shape.lineTo(0.28, -0.1);
  shape.lineTo(0, 0.2);
  shape.lineTo(-0.28, -0.1);
  shape.lineTo(-0.5, -0.1);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide,
  }));
  return m;
}

// Флаг для баннеров
export function makeFlag(color = '#8a1f1f') {
  const pole = cyl(0.03, 0.04, 1.6, '#5a3d22', 0, 0.8, 0, 5);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.4), mat(color, { extra: { side: THREE.DoubleSide } }));
  flag.position.set(0.33, 1.32, 0);
  const g = new THREE.Group();
  g.add(pole, flag);
  return { group: g, flag };
}

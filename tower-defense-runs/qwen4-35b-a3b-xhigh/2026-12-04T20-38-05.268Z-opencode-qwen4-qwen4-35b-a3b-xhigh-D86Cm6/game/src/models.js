import * as THREE from 'three';
import { mulberry32 } from './noise.js';

// Все модели строятся из примитивов + canvas-текстуры. Никаких внешних файлов.

// ---------- Текстуры ----------

let _stoneTex = null;
export function stoneTexture() {
  if (_stoneTex) return _stoneTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8d8578';
  g.fillRect(0, 0, 256, 256);
  const rnd = mulberry32(4242);
  // Кладка: ряды камней разной величины.
  let y = 0;
  while (y < 256) {
    const rowH = 22 + rnd() * 14;
    let x = -rnd() * 30;
    while (x < 256) {
      const w = 30 + rnd() * 42;
      const l = 118 + rnd() * 52;
      const warm = rnd() * 14;
      g.fillStyle = `rgb(${l + warm},${l + warm * 0.6},${l})`;
      g.fillRect(x + 1.5, y + 1.5, w - 3, rowH - 3);
      // Тень снизу камня.
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(x + 1.5, y + rowH - 5, w - 3, 3.5);
      x += w;
    }
    y += rowH;
  }
  // Пятна weathering.
  for (let i = 0; i < 700; i++) {
    const v = rnd();
    g.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
    g.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 5, 2 + rnd() * 5);
  }
  _stoneTex = new THREE.CanvasTexture(c);
  _stoneTex.wrapS = _stoneTex.wrapT = THREE.RepeatWrapping;
  _stoneTex.colorSpace = THREE.SRGBColorSpace;
  return _stoneTex;
}

let _woodTex = null;
export function woodTexture() {
  if (_woodTex) return _woodTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#6b4a2c';
  g.fillRect(0, 0, 128, 128);
  const rnd = mulberry32(99);
  for (let i = 0; i < 60; i++) {
    g.strokeStyle = rnd() > 0.5 ? 'rgba(0,0,0,0.15)' : 'rgba(255,220,170,0.08)';
    g.lineWidth = 1 + rnd() * 2;
    g.beginPath();
    const x = rnd() * 128;
    g.moveTo(x, 0);
    g.bezierCurveTo(x + 6, 40, x - 6, 90, x + 3, 128);
    g.stroke();
  }
  _woodTex = new THREE.CanvasTexture(c);
  _woodTex.wrapS = _woodTex.wrapT = THREE.RepeatWrapping;
  _woodTex.colorSpace = THREE.SRGBColorSpace;
  return _woodTex;
}

const MAT = {
  stone: () => new THREE.MeshStandardMaterial({ map: stoneTexture(), roughness: 0.95 }),
  stoneDark: () => new THREE.MeshStandardMaterial({ map: stoneTexture(), color: 0x9a938a, roughness: 0.95 }),
  wood: () => new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.9 }),
  woodDark: () => new THREE.MeshStandardMaterial({ color: 0x4a3320, roughness: 0.9 }),
  iron: () => new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.5, metalness: 0.6 }),
  skin: () => new THREE.MeshStandardMaterial({ color: 0xc99a72, roughness: 0.9 }),
  chokha: () => new THREE.MeshStandardMaterial({ color: 0x35241c, roughness: 0.95 }),
  gazyr: () => new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.8 }),
  papakha: () => new THREE.MeshStandardMaterial({ color: 0x1c1512, roughness: 1 }),
  cloth: (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 }),
  flag: (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide })
};

function box(w, h, d, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true;
  return m;
}

// Треугольная призма (крыша).
function prismGeometry(w, h, d) {
  const hw = w / 2, hd = d / 2;
  const v = [
    // передний скат
    -hw, 0, hd, hw, 0, hd, 0, h, hd,
    // задний скат
    hw, 0, -hd, -hw, 0, -hd, 0, h, -hd,
    // левый скат
    -hw, 0, -hd, -hw, 0, hd, 0, h, hd,
    -hw, 0, -hd, 0, h, hd, 0, h, -hd,
    // правый скат
    hw, 0, hd, hw, 0, -hd, 0, h, -hd,
    hw, 0, hd, 0, h, -hd, 0, h, hd,
    // низ
    -hw, 0, -hd, hw, 0, -hd, hw, 0, hd,
    -hw, 0, -hd, hw, 0, hd, -hw, 0, hd
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

// ---------- Защитники на башне ----------

function makeDefender(role) {
  // role: 'musket' | 'stone' | 'gunner'
  const g = new THREE.Group();
  const legs = box(0.34, 0.5, 0.24, MAT.cloth(0x2c2c34));
  legs.position.y = 0.25;
  const torso = box(0.46, 0.62, 0.3, MAT.chokha());
  torso.position.y = 0.82;
  // Газыри (патронницы).
  for (let i = -1; i <= 1; i++) {
    const gz = box(0.07, 0.16, 0.05, MAT.gazyr());
    gz.position.set(i * 0.12, 0.86, 0.16);
    g.add(gz);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), MAT.skin());
  head.position.y = 1.28;
  head.castShadow = true;
  const pap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.22, 8), MAT.papakha());
  pap.position.y = 1.44;
  pap.castShadow = true;

  g.add(legs, torso, head, pap);

  const parts = { role };

  if (role === 'musket') {
    // Плечевой сустав с мушкетом.
    const shoulder = new THREE.Group();
    shoulder.position.set(0.1, 1.02, 0);
    const arm = box(0.12, 0.42, 0.12, MAT.chokha());
    arm.position.y = -0.18;
    const musket = new THREE.Group();
    const barrel = box(0.05, 0.05, 1.15, MAT.iron());
    barrel.position.z = 0.45;
    const stock = box(0.07, 0.12, 0.5, MAT.woodDark());
    stock.position.set(0, -0.03, -0.15);
    musket.add(barrel, stock);
    musket.position.set(0, -0.34, 0.1);
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0, 1.05);
    musket.add(muzzle);
    shoulder.add(arm, musket);
    g.add(shoulder);
    parts.shoulder = shoulder;
    parts.musket = musket;
    parts.muzzle = muzzle;
    parts.recoil = 0;
  } else if (role === 'stone') {
    // Плечо с камнем — замах и бросок.
    const shoulder = new THREE.Group();
    shoulder.position.set(0, 1.05, 0);
    const arm = box(0.12, 0.5, 0.12, MAT.chokha());
    arm.position.y = 0.22;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), MAT.stoneDark());
    stone.position.y = 0.52;
    stone.castShadow = true;
    shoulder.add(arm, stone);
    g.add(shoulder);
    parts.shoulder = shoulder;
    parts.stone = stone;
    parts.throwT = -1; // -1 не бросает
  } else {
    //GUNNER: фитильщик у пушки.
    const shoulder = new THREE.Group();
    shoulder.position.set(0.14, 1.0, 0);
    const arm = box(0.12, 0.4, 0.12, MAT.chokha());
    arm.position.y = -0.16;
    shoulder.add(arm);
    g.add(shoulder);
    parts.shoulder = shoulder;
  }
  return { group: g, parts };
}

// ---------- Башни игрока ----------

function crenellation(w, d, y, mat) {
  const g = new THREE.Group();
  const n = 3;
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1) - 0.5);
    const m1 = box(0.34, 0.42, 0.34, mat);
    m1.position.set(t * (w - 0.4), y + 0.21, d / 2 - 0.17);
    const m2 = box(0.34, 0.42, 0.34, mat);
    m2.position.set(t * (w - 0.4), y + 0.21, -d / 2 + 0.17);
    const m3 = box(0.34, 0.42, 0.34, mat);
    m3.position.set(w / 2 - 0.17, y + 0.21, t * (d - 0.4));
    const m4 = box(0.34, 0.42, 0.34, mat);
    m4.position.set(-w / 2 + 0.17, y + 0.21, t * (d - 0.4));
    g.add(m1, m2, m3, m4);
  }
  return g;
}

function makeBanner(color = 0x8a1f1f) {
  const g = new THREE.Group();
  const pole = box(0.06, 1.6, 0.06, MAT.woodDark());
  pole.position.y = 0.8;
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.5), MAT.flag(color));
  cloth.position.set(0.45, 1.25, 0);
  cloth.castShadow = true;
  g.add(pole, cloth);
  g.userData.cloth = cloth;
  return g;
}

// type: 'musket' | 'cannon' | 'stone'; level: 1..3
export function buildTower(type, level) {
  const g = new THREE.Group();
  const stone = MAT.stone();
  const parts = { type, level, defenders: [], muzzles: [], banners: [] };

  const addDefender = (role, x, z, yaw = 0) => {
    const d = makeDefender(role);
    d.group.position.set(x, 0, z);
    d.group.rotation.y = yaw;
    parts.defenders.push(d.parts);
    if (d.parts.muzzle) parts.muzzles.push(d.parts.muzzle);
    return d.group;
  };

  if (type === 'musket') {
    const h = [7.2, 8.2, 9.4][level - 1];
    const bw = [3.4, 3.3, 3.2][level - 1];
    const tw = [2.5, 2.4, 2.3][level - 1];
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(tw * 0.707, bw * 0.707, h, 4, 1),
      stone
    );
    body.rotation.y = Math.PI / 4;
    body.position.y = h / 2;
    body.castShadow = true;
    g.add(body);

    // Верхняя площадка.
    const top = box(tw + 0.5, 0.25, tw + 0.5, MAT.stoneDark());
    top.position.y = h + 0.12;
    g.add(top, crenellation(tw + 0.5, tw + 0.5, h + 0.25, stone));

    // Дверь и бойницы.
    const door = box(0.8, 1.5, 0.1, MAT.woodDark());
    door.position.set(0, 0.75, bw / 2 - 0.05);
    g.add(door);
    for (let i = 0; i < 2 + level; i++) {
      const slit = box(0.12, 0.55, 0.1, MAT.iron());
      const yy = 2.2 + i * (h - 3) / (2 + level);
      slit.position.set(0, yy, bw / 2 - (bw - tw) * 0.35 * (yy / h) - 0.02);
      g.add(slit);
    }

    // защитники наверху
    addDefender('musket', -0.5, 0.4, Math.PI * 0.15);
    if (level >= 2) addDefender('musket', 0.6, -0.3, -Math.PI * 0.4);
    if (level >= 3) addDefender('musket', 0, -0.8, Math.PI);

    if (level >= 2) {
      // Деревянный навес-галерея.
      const gal = box(tw + 1.1, 0.12, tw + 1.1, MAT.wood());
      gal.position.y = h - 1.4;
      g.add(gal);
      const banner = makeBanner();
      banner.position.set(tw / 2 + 0.3, h + 0.3, tw / 2 + 0.3);
      g.add(banner);
      parts.banners.push(banner);
    }
    if (level >= 3) {
      // Контрфорсы у основания.
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const c = box(0.5, 2.2, 0.5, MAT.stoneDark());
        c.position.set(Math.cos(a) * (bw / 2 + 0.1), 1.1, Math.sin(a) * (bw / 2 + 0.1));
        c.rotation.y = -a;
        g.add(c);
      }
    }
    parts.height = h + 1.6;
  }

  if (type === 'cannon') {
    const h = [5.2, 5.8, 6.4][level - 1];
    const bw = [4.4, 4.3, 4.2][level - 1];
    const tw = [3.6, 3.5, 3.4][level - 1];
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(tw * 0.707, bw * 0.707, h, 4, 1),
      stone
    );
    body.rotation.y = Math.PI / 4;
    body.position.y = h / 2;
    body.castShadow = true;
    g.add(body);

    const top = box(tw + 0.6, 0.25, tw + 0.6, MAT.stoneDark());
    top.position.y = h + 0.12;
    g.add(top, crenellation(tw + 0.6, tw + 0.6, h + 0.25, stone));

    // Пушка на поворотной станине.
    const turret = new THREE.Group();
    turret.position.y = h + 0.25;
    const carriage = box(0.9, 0.4, 1.2, MAT.woodDark());
    carriage.position.y = 0.2;
    const barrelPivot = new THREE.Group();
    barrelPivot.position.y = 0.55;
    const cal = [0.16, 0.2, 0.26][level - 1];
    const blen = [1.7, 2.0, 2.4][level - 1];
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(cal * 0.8, cal, blen, 10), MAT.iron());
    barrel.rotation.x = Math.PI / 2 - 0.12;
    barrel.position.z = blen / 2 - 0.2;
    barrel.castShadow = true;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(cal * 0.9, 8, 6), MAT.iron());
    knob.position.z = -0.25;
    const recoilGroup = new THREE.Group();
    recoilGroup.add(barrel, knob);
    barrelPivot.add(recoilGroup);
    turret.add(carriage, barrelPivot);
    g.add(turret);
    parts.turret = turret;
    parts.recoilGroup = recoilGroup;
    parts.recoil = 0;
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.1, blen - 0.15);
    barrelPivot.add(muzzle);
    parts.muzzles.push(muzzle);

    addDefender('gunner', -tw / 2 + 0.3, -tw / 2 + 0.3, Math.PI * 0.75);
    if (level >= 2) addDefender('gunner', tw / 2 - 0.3, -tw / 2 + 0.5, Math.PI * 0.6);
    if (level >= 3) {
      // Мешки с песнем у основания.
      const rnd = mulberry32(5);
      for (let i = 0; i < 6; i++) {
        const a = rnd() * Math.PI * 2;
        const bag = box(0.55, 0.28, 0.38, MAT.cloth(0x8a7a55));
        bag.position.set(Math.cos(a) * (bw / 2 + 0.4), 0.14 + (i > 3 ? 0.28 : 0), Math.sin(a) * (bw / 2 + 0.4));
        bag.rotation.y = rnd() * 3;
        g.add(bag);
      }
    }
    if (level >= 2) {
      const banner = makeBanner(0x27405e);
      banner.position.set(-tw / 2 - 0.3, h + 0.3, tw / 2 + 0.3);
      g.add(banner);
      parts.banners.push(banner);
    }
    parts.height = h + 1.4;
  }

  if (type === 'stone') {
    const h = [6.0, 6.8, 7.6][level - 1];
    const bw = [3.8, 3.7, 3.6][level - 1];
    const tw = [3.1, 3.0, 2.9][level - 1];
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(tw * 0.707, bw * 0.707, h, 4, 1),
      stone
    );
    body.rotation.y = Math.PI / 4;
    body.position.y = h / 2;
    body.castShadow = true;
    g.add(body);

    // Открытая площадка с парапетом.
    const top = box(tw + 0.7, 0.25, tw + 0.7, MAT.stoneDark());
    top.position.y = h + 0.12;
    g.add(top);
    const parapet = box(tw + 0.7, 0.35, 0.18, stone);
    parapet.position.set(0, h + 0.42, tw / 2 + 0.26);
    const parapet2 = parapet.clone();
    parapet2.position.z = -tw / 2 - 0.26;
    const parapet3 = box(0.18, 0.35, tw + 0.7, stone);
    parapet3.position.set(tw / 2 + 0.26, h + 0.42, 0);
    const parapet4 = parapet3.clone();
    parapet4.position.x = -tw / 2 - 0.26;
    g.add(parapet, parapet2, parapet3, parapet4);

    const nThrow = [2, 3, 3][level - 1];
    for (let i = 0; i < nThrow; i++) {
      const a = (i / nThrow) * Math.PI * 2;
      addDefender('stone', Math.cos(a) * 0.7, Math.sin(a) * 0.7, -a + Math.PI / 2);
    }
    // Запас камней.
    const rnd = mulberry32(11);
    for (let i = 0; i < 3 + level; i++) {
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 + rnd() * 0.1, 0), MAT.stoneDark());
      const a = rnd() * Math.PI * 2;
      st.position.set(Math.cos(a) * (tw / 2 - 0.2), h + 0.35, Math.sin(a) * (tw / 2 - 0.2));
      st.castShadow = true;
      g.add(st);
    }
    if (level >= 2) {
      const banner = makeBanner(0x3f6b2a);
      banner.position.set(0, h + 0.3, -tw / 2 - 0.3);
      g.add(banner);
      parts.banners.push(banner);
    }
    if (level >= 3) {
      // Деревянный каркас-распорки.
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const brace = box(0.16, 2.6, 0.16, MAT.wood());
        brace.position.set(Math.cos(a) * (bw / 2 + 0.15), h - 1.6, Math.sin(a) * (bw / 2 + 0.15));
        brace.rotation.z = Math.cos(a) * 0.22;
        brace.rotation.x = -Math.sin(a) * 0.22;
        g.add(brace);
      }
    }
    parts.height = h + 1.5;
  }

  // Анимации башни.
  g.userData.tower = {
    parts,
    update(dt, t) {
      // Отдача мушкетов.
      for (const d of parts.defenders) {
        if (d.role === 'musket' && d.recoil > 0) {
          d.recoil = Math.max(0, d.recoil - dt * 4);
          d.musket.position.z = 0.1 - d.recoil * 0.22;
          d.shoulder.rotation.x = -d.recoil * 0.25;
        }
        if (d.role === 'stone' && d.throwT >= 0) {
          d.throwT += dt * 3.2;
          const p = d.throwT;
          if (p < 0.5) d.shoulder.rotation.x = -p * 2.4;        // замах назад
          else if (p < 0.8) d.shoulder.rotation.x = -1.2 + (p - 0.5) * 10; // бросок
          else { d.shoulder.rotation.x = 0; d.throwT = -1; }
        }
        if (d.role === 'gunner') {
          d.shoulder.rotation.x = Math.sin(t * 2 + d.shoulder.position.x * 7) * 0.08;
        }
      }
      for (const b of parts.banners) {
        b.userData.cloth.rotation.y = Math.sin(t * 3 + b.position.x) * 0.25;
      }
      if (parts.recoil > 0) {
        parts.recoil = Math.max(0, parts.recoil - dt * 2.2);
        parts.recoilGroup.position.z = -parts.recoil * 0.5;
      }
    },
    fireMusket() {
      for (const d of parts.defenders) {
        if (d.role === 'musket' && d.recoil <= 0.2) { d.recoil = 1; return d.muzzle; }
      }
      return parts.muzzles[0];
    },
    fireCannon() { parts.recoil = 1; return parts.muzzles[0]; },
    throwStone() {
      for (const d of parts.defenders) {
        if (d.role === 'stone' && d.throwT < 0) { d.throwT = 0; return true; }
      }
      return false;
    }
  };
  return g;
}

// ---------- Пехота ----------

export function buildInfantry(kind = 'line') {
  const g = new THREE.Group();
  const rnd = mulberry32(kind === 'line' ? 21 : 55);

  const coatColor = kind === 'line' ? 0x2f4a33 : 0x3a4450; // тёмно-зелёный / серый
  const coat = MAT.cloth(coatColor);
  const trousers = MAT.cloth(kind === 'line' ? 0x3c4450 : 0x2e3238);

  const hipL = new THREE.Group(); hipL.position.set(-0.11, 0.78, 0);
  const legL = box(0.14, 0.78, 0.16, trousers); legL.position.y = -0.39;
  const bootL = box(0.15, 0.12, 0.24, MAT.cloth(0x1c1a18)); bootL.position.set(0, -0.74, 0.03);
  hipL.add(legL, bootL);

  const hipR = new THREE.Group(); hipR.position.set(0.11, 0.78, 0);
  const legR = box(0.14, 0.78, 0.16, trousers); legR.position.y = -0.39;
  const bootR = box(0.15, 0.12, 0.24, MAT.cloth(0x1c1a18)); bootR.position.set(0, -0.74, 0.03);
  hipR.add(legR, bootR);

  const torso = box(0.42, 0.6, 0.26, coat);
  torso.position.y = 1.08;
  // Ремень с сумкой.
  const belt = box(0.44, 0.07, 0.28, MAT.cloth(0x2a2118));
  belt.position.y = 0.92;
  const pouch = box(0.1, 0.12, 0.08, MAT.cloth(0x2a2118));
  pouch.position.set(0.16, 0.88, 0.12);
  // Начиры/воротник.
  const collar = box(0.2, 0.08, 0.2, MAT.cloth(kind === 'line' ? 0x8a1f1f : 0x666));
  collar.position.y = 1.36;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), MAT.skin());
  head.position.y = 1.52;
  head.castShadow = true;

  g.add(hipL, hipR, torso, belt, pouch, collar, head);

  const parts = { hipL, hipR, torso, head };

  if (kind === 'line') {
    // Шако (высокая фуражка).
    const shako = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.24, 8), MAT.cloth(0x22262c));
    shako.position.y = 1.72;
    shako.castShadow = true;
    const plate = box(0.07, 0.09, 0.02, MAT.cloth(0xc9a44f));
    plate.position.set(0, 1.7, 0.13);
    g.add(shako, plate);
    parts.hat = shako;

    // Рука с musket наперевес.
    const shoulder = new THREE.Group();
    shoulder.position.set(0.24, 1.3, 0);
    const arm = box(0.11, 0.44, 0.11, coat);
    arm.position.y = -0.18;
    arm.rotation.x = -0.5;
    const musket = new THREE.Group();
    const mb = box(0.04, 0.04, 1.3, MAT.iron());
    mb.position.y = 0.3;
    const ms = box(0.06, 0.5, 0.08, MAT.woodDark());
    ms.position.y = -0.25;
    musket.add(mb, ms);
    musket.position.set(0, -0.36, 0.05);
    musket.rotation.x = 0.9;
    shoulder.add(arm, musket);
    g.add(shoulder);
    parts.shoulder = shoulder;
  } else {
    // Фуражка у стрелков.
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.1, 8), MAT.cloth(0x333a44));
    cap.position.y = 1.64;
    g.add(cap);
    const shoulder = new THREE.Group();
    shoulder.position.set(-0.24, 1.3, 0);
    const arm = box(0.11, 0.44, 0.11, coat);
    arm.position.y = -0.18;
    arm.rotation.x = -0.4;
    const carbine = box(0.04, 0.04, 0.9, MAT.iron());
    carbine.position.set(0, -0.38, 0.2);
    shoulder.add(arm, carbine);
    g.add(shoulder);
    parts.shoulder = shoulder;
  }

  g.userData.enemyAnim = {
    parts,
    walk(dt, speed, t) {
      const ph = t * (4 + speed * 1.6);
      const amp = 0.55 + Math.min(0.3, speed * 0.04);
      parts.hipL.rotation.x = Math.sin(ph) * amp;
      parts.hipR.rotation.x = Math.sin(ph + Math.PI) * amp;
      parts.torso.position.y = 1.08 + Math.abs(Math.sin(ph)) * 0.04;
      parts.torso.rotation.z = Math.sin(ph) * 0.04;
      if (parts.shoulder) parts.shoulder.rotation.x = Math.sin(ph + Math.PI) * 0.12 - 0.1;
    },
    die(dt) {
      // Падение на спину.
      g.rotation.x = Math.min(Math.PI / 2, g.rotation.x + dt * 4);
      g.position.y = Math.max(-0.4, g.position.y - dt * 0.25);
    }
  };
  return g;
}

// ---------- Кавалерия ----------

export function buildCavalry(kind = 'cossack') {
  const g = new THREE.Group();

  const horseColors = { cossack: [0x5a4632, 0x3d3229, 0x6e5a40], dragoon: [0x2e2a26, 0x4a3c30], ataman: [0x1e1a17] };
  const palette = horseColors[kind] || horseColors.cossack;
  const horseCol = palette[Math.floor(Math.random() * palette.length)];
  const horseMat = MAT.cloth(horseCol);
  const darkMat = MAT.cloth(0x241f1a);

  const horse = new THREE.Group();

  const body = box(0.62, 0.68, 1.7, horseMat);
  body.position.y = 1.05;
  const chest = box(0.56, 0.6, 0.5, horseMat);
  chest.position.set(0, 1.08, 0.85);
  const neck = box(0.28, 0.75, 0.34, horseMat);
  neck.position.set(0, 1.5, 1.05);
  neck.rotation.x = 0.5;
  const headG = new THREE.Group();
  headG.position.set(0, 1.82, 1.35);
  const headM = box(0.2, 0.24, 0.55, horseMat);
  headM.position.z = 0.18;
  headM.rotation.x = 0.35;
  const earL = box(0.05, 0.12, 0.05, darkMat); earL.position.set(-0.07, 0.16, 0);
  const earR = earL.clone(); earR.position.x = 0.07;
  const mane = box(0.06, 0.3, 0.5, darkMat);
  mane.position.set(0, 1.68, 1.12);
  mane.rotation.x = 0.5;
  headG.add(headM, earL, earR);
  const tail = box(0.12, 0.6, 0.14, darkMat);
  tail.position.set(0, 1.15, -0.92);
  tail.rotation.x = -0.35;
  horse.add(body, chest, neck, headG, tail);

  // Ноги на бедренных суставах.
  const legs = [];
  const legDefs = [
    [-0.2, 0.62, true], [0.2, 0.62, true],   // передние
    [-0.22, -0.62, false], [0.22, -0.62, false] // задние
  ];
  for (const [x, z, front] of legDefs) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.95, z);
    const upper = box(0.14, 0.5, 0.16, horseMat);
    upper.position.y = -0.25;
    const lower = new THREE.Group();
    lower.position.y = -0.5;
    const lowerM = box(0.11, 0.45, 0.12, horseMat);
    lowerM.position.y = -0.22;
    const hoof = box(0.12, 0.1, 0.16, darkMat);
    hoof.position.y = -0.47;
    lower.add(lowerM, hoof);
    hip.add(upper, lower);
    horse.add(hip);
    legs.push({ hip, lower, front, side: x > 0 ? 1 : -1 });
  }
  g.add(horse);

  // Всадник.
  const rider = new THREE.Group();
  const riderCoat = kind === 'ataman' ? MAT.cloth(0x2a2118) : MAT.cloth(kind === 'dragoon' ? 0x2c3a52 : 0x35241c);
  const rTorso = box(0.36, 0.5, 0.24, riderCoat);
  rTorso.position.y = 0.25;
  for (let i = -1; i <= 1; i++) {
    const gz = box(0.06, 0.13, 0.04, MAT.gazyr());
    gz.position.set(i * 0.1, 0.28, 0.13);
    rider.add(gz);
  }
  const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), MAT.skin());
  rHead.position.y = 0.62;
  rHead.castShadow = true;
  const pap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.26, 8), MAT.papakha());
  pap.position.y = 0.82;
  pap.castShadow = true;
  const rLegL = box(0.12, 0.42, 0.14, MAT.cloth(0x2c2c34));
  rLegL.position.set(-0.16, -0.05, 0.12);
  rLegL.rotation.x = 0.5;
  const rLegR = rLegL.clone();
  rLegR.position.x = 0.16;
  rider.add(rTorso, rHead, pap, rLegL, rLegR);

  if (kind === 'ataman') {
    // Борода и знамя.
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), MAT.cloth(0xd8d2c4));
    beard.position.set(0, 0.54, 0.09);
    rider.add(beard);
    const bannerPole = box(0.05, 1.7, 0.05, MAT.woodDark());
    bannerPole.position.set(0.24, 0.7, -0.1);
    bannerPole.rotation.z = -0.15;
    const bannerCloth = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.42), MAT.flag(0x8a1f1f));
    bannerCloth.position.set(0.55, 1.35, -0.1);
    bannerCloth.castShadow = true;
    rider.add(bannerPole, bannerCloth);
    rider.userData.banner = bannerCloth;
  } else {
    // Шашка.
    const saber = box(0.04, 0.06, 0.75, MAT.cloth(0xb8bcc4));
    saber.position.set(0.26, 0.1, -0.15);
    saber.rotation.x = -0.9;
    saber.rotation.z = 0.2;
    rider.add(saber);
  }

  rider.position.set(0, 1.42, -0.1);
  horse.add(rider);

  g.userData.enemyAnim = {
    parts: { legs, horse, rider },
    walk(dt, speed, t) {
      const ph = t * (5 + speed * 1.1);
      const amp = 0.5 + Math.min(0.45, speed * 0.06);
      for (const l of legs) {
        const off = (l.front === (l.side > 0) ? 0 : Math.PI); // галоп: диагональные пары
        l.hip.rotation.x = Math.sin(ph + off) * amp;
        l.lower.rotation.x = Math.max(0, Math.sin(ph + off + 1.2)) * amp * 0.9;
      }
      horse.position.y = Math.abs(Math.sin(ph)) * 0.09;
      horse.rotation.x = Math.sin(ph * 2) * 0.03;
      headG.rotation.x = Math.sin(ph) * 0.08;
      tail.rotation.x = -0.35 + Math.sin(ph * 1.5) * 0.15;
      rider.position.y = 1.42 + Math.abs(Math.sin(ph)) * 0.05;
      if (rider.userData.banner) rider.userData.banner.rotation.y = Math.sin(t * 4) * 0.3;
    },
    die(dt) {
      // Всадник и конь падают вместе.
      g.rotation.z = Math.min(Math.PI / 2, g.rotation.z + dt * 3);
      g.position.y = Math.max(-0.5, g.position.y - dt * 0.4);
    }
  };
  return g;
}

// ---------- Поселение (аул) ----------

export function buildAul(scale = 1) {
  const g = new THREE.Group();
  const rnd = mulberry32(777);
  const stone = MAT.stone();

  // Каменные башни аула — ниже и уже боевых.
  const towerDefs = [
    { x: -2.5, z: -1.5, h: 6.5, w: 2.6 },
    { x: 2.8, z: -0.5, h: 5.2, w: 2.3 },
    { x: 0.3, z: 2.6, h: 4.2, w: 2.1 }
  ];
  for (const t of towerDefs) {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(t.w * 0.62 * 0.707, t.w * 0.707, t.h, 4, 1),
      stone
    );
    body.rotation.y = Math.PI / 4;
    body.position.set(t.x, t.h / 2, t.z);
    body.castShadow = true;
    g.add(body);
    const cap = box(t.w * 1.3, 0.2, t.w * 1.3, MAT.stoneDark());
    cap.position.set(t.x, t.h + 0.1, t.z);
    g.add(cap, crenellation(t.w * 1.3, t.w * 1.3, t.h + 0.2, stone).translateX(t.x).translateZ(t.z));
    const door = box(0.7, 1.3, 0.08, MAT.woodDark());
    door.position.set(t.x, 0.65, t.z + t.w * 0.72);
    g.add(door);
  }

  // Деревянные дома.
  const houseDefs = [
    { x: -0.8, z: -3.4, w: 2.6, d: 2, r: 0.3 },
    { x: 3.6, z: 2.8, w: 2.2, d: 1.8, r: -0.5 },
    { x: -4.2, z: 2.2, w: 2.4, d: 1.9, r: 0.9 }
  ];
  for (const hdef of houseDefs) {
    const house = new THREE.Group();
    const walls = box(hdef.w, 1.5, hdef.d, MAT.cloth(0xcfc0a2));
    walls.position.y = 0.75;
    const roof = new THREE.Mesh(prismGeometry(hdef.w + 0.4, 1.0, hdef.d + 0.4), MAT.woodDark());
    roof.position.y = 1.5;
    roof.castShadow = true;
    const door = box(0.5, 0.9, 0.06, MAT.woodDark());
    door.position.set(0, 0.45, hdef.d / 2 + 0.02);
    house.add(walls, roof, door);
    house.position.set(hdef.x, 0, hdef.z);
    house.rotation.y = hdef.r;
    g.add(house);
  }

  // Изгородь.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 7 + rnd() * 1.5;
    const post = box(0.12, 0.8, 0.12, MAT.woodDark());
    post.position.set(Math.cos(a) * r, 0.4, Math.sin(a) * r);
    g.add(post);
  }

  g.scale.setScalar(scale);
  return g;
}

// ---------- Метка перевала (откуда идут враги) ----------

export function buildSpawnMarker() {
  const g = new THREE.Group();
  const rnd = mulberry32(313);
  // Каменный курган.
  for (let i = 0; i < 5; i++) {
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + rnd() * 0.3, 0), MAT.stoneDark());
    st.position.set((rnd() - 0.5) * 1.2, 0.2 + rnd() * 0.5, (rnd() - 0.5) * 1.2);
    st.castShadow = true;
    g.add(st);
  }
  // Чур с красной тряпицей — ominous marker.
  const pole = box(0.1, 2.6, 0.1, MAT.woodDark());
  pole.position.y = 1.3;
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), MAT.flag(0x7a1a12));
  cloth.position.set(0.48, 2.2, 0);
  cloth.castShadow = true;
  g.add(pole, cloth);
  g.userData.cloth = cloth;
  return g;
}
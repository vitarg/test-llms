import * as THREE from 'three';

// ============ палитры и текстуры ============
const MATS = new Map();
export function mat(color, opts = {}) {
  const key = color + '|' + JSON.stringify(opts);
  if (MATS.has(key)) return MATS.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.0, ...opts });
  MATS.set(key, m);
  return m;
}

let _masonry = null;
export function masonryTexture() {
  if (_masonry) return _masonry;
  const S = 256;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#a99d8a'; ctx.fillRect(0, 0, S, S);
  const rows = 9;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    const offset = (r % 2) * 18;
    for (let x = -30; x < S + 30; x += 36) {
      const sx = x + offset;
      const jitter = (Math.sin(r * 12.3 + x * 7.7) * 0.5 + 0.5);
      const base = 148 + jitter * 26;
      ctx.fillStyle = `rgb(${base | 0}, ${(base * 0.95) | 0}, ${(base * 0.82) | 0})`;
      ctx.fillRect(sx + 2, y + 2, 32, rh - 4);
      ctx.strokeStyle = 'rgba(60,55,48,0.5)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(sx + 2, y + 2, 32, rh - 4);
    }
  }
  // обесцвечивание
  ctx.fillStyle = 'rgba(70,60,48,0.14)'; ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  _masonry = tex;
  return tex;
}

let _wood = null;
export function woodTexture() {
  if (_wood) return _wood;
  const S = 128;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6b4a2f'; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 14; i++) {
    const y = Math.random() * S;
    ctx.fillStyle = 'rgba(50,32,18,0.35)';
    ctx.fillRect(0, y, S, 2 + Math.random() * 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  _wood = tex;
  return tex;
}

let _flashTex = null;
export function flashTexture() {
  if (_flashTex) return _flashTex;
  const S = 64;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(S/2, S/2, 2, S/2, S/2, S/2);
  grad.addColorStop(0, 'rgba(255,244,200,1)');
  grad.addColorStop(0.35, 'rgba(255,190,90,0.85)');
  grad.addColorStop(1, 'rgba(255,120,30,0)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, S, S);
  _flashTex = new THREE.CanvasTexture(c);
  return _flashTex;
}

let _smokeTex = null;
export function smokeTexture() {
  if (_smokeTex) return _smokeTex;
  const S = 64;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(S/2, S/2, 2, S/2, S/2, S/2);
  grad.addColorStop(0, 'rgba(200,198,190,0.85)');
  grad.addColorStop(0.6, 'rgba(160,158,150,0.4)');
  grad.addColorStop(1, 'rgba(140,140,135,0)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, S, S);
  _smokeTex = new THREE.CanvasTexture(c);
  return _smokeTex;
}

function makeSprite(tex, color, opacity = 1) {
  const m = new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity, depthWrite: false });
  const s = new THREE.Sprite(m);
  return s;
}

// ============ башни ============
export function createTowerMesh(type, level = 0) {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ map: masonryTexture(), roughness: 0.95, metalness: 0 });
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.9 });

  // основание: высокой, сужающийся кверху
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.98, 2.5, 10, 1), stone);
  base.position.y = 1.25; base.castShadow = true; base.receiveShadow = true;
  g.add(base);

  // полировка на верху (метк)
  const cornice = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.7, 0.22, 10), stone);
  cornice.position.y = 2.58; cornice.castShadow = true;
  g.add(cornice);

  // кронштейны (зубцы)
  const toothCount = 8;
  const toothGeo = new THREE.BoxGeometry(0.22, 0.26, 0.18);
  for (let i = 0; i < toothCount; i++) {
    const a = (i / toothCount) * Math.PI * 2;
    const t = new THREE.Mesh(toothGeo, stone);
    t.position.set(Math.cos(a) * 0.62, 2.78, Math.sin(a) * 0.62);
    t.rotation.y = -a + Math.PI / 2;
    t.castShadow = true;
    g.add(t);
  }

  // деревянное поле
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.16, 10), wood);
  platform.position.y = 2.52; platform.receiveShadow = true;
  g.add(platform);

  // венчающая полоса (увеличение внешнего вида)
  const trim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.7, 0.09, 10),
    new THREE.MeshStandardMaterial({ color: 0xcaa64f, roughness: 0.35, metalness: 0.7 })
  );
  trim.position.y = 2.44;
  trim.visible = level >= 1;
  g.add(trim);

  // флаг (уровень 3)
  const flagGroup = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.1, 6), mat(0x3a2a1c));
  pole.position.y = 3.35;
  flagGroup.add(pole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.4, 0.03), mat(0xb03a2e, { emissive: 0x552012, roughness: 0.8 }));
  flag.position.set(0.34, 3.62, 0);
  flagGroup.add(flag);
  flagGroup.visible = level >= 2;
  g.add(flagGroup);

  // припаянная броня (уровень 3): боковые щитки
  const armor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.7, 0.96, 0.55, 10, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.45, metalness: 0.75, side: THREE.DoubleSide })
  );
  armor.position.y = 0.62;
  armor.visible = level >= 2;
  g.add(armor);

  // оружие и защитник
  const aim = new THREE.Group();
  aim.position.set(0, 2.62, 0);
  const { flash, flashPos } = makeMuzzle(aim, type);
  g.add(aim);

  // флаг колоды-зацепа и мягкая тень
  const shadowPatch = new THREE.Mesh(new THREE.CircleGeometry(1.35, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
  shadowPatch.rotation.x = -Math.PI / 2;
  shadowPatch.position.y = 0.03;
  g.add(shadowPatch);

  g.userData = {
    type, level, aim, flash, flashPos,
    flagGroup, trim, armor,
  };

  // мечта о форме: заметим, что башня статична
  return g;
}

function makeMuzzle(aimGroup, type) {
  let flashPos;
  let flash;
  if (type === 'artillery') {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 1.5, 8), mat(0x2b2622, { metalness: 0.6, roughness: 0.45 }));
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.22, 0.5);
    barrel.castShadow = true;
    aimGroup.add(barrel);
    // тележка и колёса
    const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.5), mat(0x4a3524));
    carriage.position.set(0, 0.02, -0.1);
    aimGroup.add(carriage);
    for (const s of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 10), mat(0x2c241c, { roughness: 0.8 }));
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(s * 0.32, 0.0, -0.08);
      aimGroup.add(wheel);
    }
    // солдат-ровит
    const crew = makeSoldierFigure(0x4a5568, 0x2b2622);
    crew.position.set(-0.42, 0.0, -0.18);
    aimGroup.add(crew);
    flashPos = new THREE.Vector3(0, 0.22, 1.45);
  } else if (type === 'repeating') {
    const barrelGroup = new THREE.Group();
    for (const off of [-0.07, 0, 0.07]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.55, 6), mat(0x24201d, { metalness: 0.7, roughness: 0.35 }));
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(off, 0.18, 0.55);
      barrelGroup.add(barrel);
    }
    aimGroup.add(barrelGroup);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.4, 8), mat(0x33291e));
    base.position.set(0, -0.12, -0.15);
    aimGroup.add(base);
    const figure = makeSoldierFigure(0x3d3126, 0x24201d);
    figure.position.set(0.34, 0.0, -0.25);
    aimGroup.add(figure);
    flashPos = new THREE.Vector3(0, 0.18, 1.45);
    aimGroup.userData.barrelGroup = barrelGroup;
  } else {
    // sentry
    const rifle = new THREE.Group();
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.72), mat(0x4a3524));
    stock.position.set(0, 0.18, 0.42);
    rifle.add(stock);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), mat(0x1e1c1a, { metalness: 0.6, roughness: 0.4 }));
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.245, 0.6);
    rifle.add(barrel);
    aimGroup.add(rifle);
    const figure = makeSoldierFigure(0x33415e, 0x2a1f16);
    figure.position.set(0.1, 0.0, -0.18);
    aimGroup.add(figure);
    flashPos = new THREE.Vector3(0, 0.245, 1.15);
  }

  flash = makeSprite(flashTexture(), 0xffe0a0, 0.95);
  flash.position.copy(flashPos);
  flash.scale.set(0.001, 0.001, 1);
  flash.visible = false;
  aimGroup.add(flash);

  return { flash, flashPos };
}

function makeSoldierFigure(coatColor, accent) {
  const g = new THREE.Group();
  const coat = mat(coatColor, { roughness: 0.92 });
  const skin = mat(0xc89a6b);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.2), coat);
  torso.position.y = 0.52;
  torso.castShadow = true;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), skin);
  head.position.y = 0.82;
  g.add(head);
  const shako = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.145, 0.18, 8), mat(0x141210));
  shako.position.y = 0.96;
  g.add(shako);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 8), mat(0x141210));
  brim.position.y = 0.88;
  g.add(brim);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.22), mat(accent));
  belt.position.y = 0.42;
  g.add(belt);
  const boots = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.22), mat(0x1f1712));
  boots.position.y = 0.1;
  g.add(boots);
  return g;
}

// ============ пехота ============
export function createInfantry(seed = 1) {
  const g = new THREE.Group();
  const dark = new THREE.Color(0x33415e);
  const cloth = new THREE.MeshStandardMaterial({ color: dark, roughness: 0.95 });
  const skin = mat(0xc89a6b);
  const legs = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.09, 0.34, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.11), mat(0x2a2018));
    leg.position.y = -0.17;
    leg.castShadow = true;
    pivot.add(leg);
    g.add(pivot);
    legs.push(pivot);
  }
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.44, 0.2), cloth);
  torso.position.y = 0.56;
  torso.castShadow = true;
  g.add(torso);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.22), mat(0x2a2018));
  belt.position.y = 0.42;
  g.add(belt);
  // руки и ружьё
  const aim = new THREE.Group();
  aim.position.set(0, 0.72, 0.02);
  const armGeo = new THREE.BoxGeometry(0.09, 0.09, 0.44);
  const armL = new THREE.Mesh(armGeo, cloth);
  armL.position.set(-0.12, 0, 0.16);
  armL.rotation.y = 0.2;
  aim.add(armL);
  const armR = new THREE.Mesh(armGeo, cloth);
  armR.position.set(0.12, -0.02, 0.16);
  armR.rotation.y = -0.2;
  aim.add(armR);
  const musket = new THREE.Group();
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.62, 6), mat(0x1e1c1a, { metalness: 0.55, roughness: 0.45 }));
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.05, 0.42);
  musket.add(barrel);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.34), mat(0x4a3524));
  stock.position.set(0, 0.02, 0.2);
  musket.add(stock);
  aim.add(musket);
  g.add(aim);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), skin);
  head.position.y = 0.9;
  head.castShadow = true;
  g.add(head);
  const shako = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.19, 8), mat(0x16130f));
  shako.position.y = 1.06;
  g.add(shako);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 8), mat(0x16130f));
  brim.position.y = 0.975;
  g.add(brim);
  // полоска чик? флажок на шляпе
  const flash = makeSprite(flashTexture(), 0xffe0a0, 0.9);
  flash.position.set(0, 0.72, 0.72);
  flash.scale.set(0.001, 0.001, 1);
  flash.visible = false;
  g.add(flash);

  // полоса HP
  const hpBg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.055, 0.01), new THREE.MeshBasicMaterial({ color: 0x181512 }));
  hpBg.position.y = 1.32;
  const hpFill = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.045, 0.012), new THREE.MeshBasicMaterial({ color: 0x7fc46a }));
  hpFill.position.set(0, 1.32, 0.006);
  g.add(hpBg, hpFill);

  g.userData = { legs, aim, flash, hpFill, hpBg, type: 'infantry' };
  return g;
}

// ============ конница ============
const HORSE_COLORS = [0x3a2a1e, 0x2b2119, 0x4e3b2a, 0x231f1c];
export function createCavalry(seed = 1) {
  const g = new THREE.Group();
  const bodyColor = HORSE_COLORS[Math.floor(Math.abs(Math.sin(seed * 12.3) * 999)) % HORSE_COLORS.length];
  const leather = mat(bodyColor, { roughness: 0.92 });
  const dark = mat(0x241d16);
  const leatherLight = mat(0x5a3728);
  // тело лошади
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.78), leather);
  body.position.y = 0.74;
  body.castShadow = true;
  g.add(body);
  // шея и голова
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.28), leather);
  neck.position.set(0, 0.95, 0.47);
  neck.rotation.x = -0.62;
  neck.castShadow = true;
  g.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.4), leather);
  head.position.set(0, 1.12, 0.68);
  head.rotation.x = 0.55;
  head.castShadow = true;
  g.add(head);
  const ear1 = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 4), leather);
  ear1.position.set(-0.08, 1.3, 0.52);
  g.add(ear1);
  const ear2 = ear1.clone(); ear2.position.x = 0.08; g.add(ear2);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, 0.09), dark);
  tail.position.set(0, 0.86, -0.46);
  tail.rotation.x = 0.5;
  g.add(tail);
  // ноги
  const legPivots = [];
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group();
    const sx = (i % 2) * 0.2 - 0.1;
    const sz = (i < 2) ? 0.28 : -0.28;
    pivot.position.set(sx, 0.58, sz);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.58, 5), dark);
    leg.position.y = -0.28;
    leg.castShadow = true;
    pivot.add(leg);
    g.add(pivot);
    legPivots.push(pivot);
  }
  // конь как бы вгружен в наезднике: седло
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.44), leatherLight);
  saddle.position.set(0, 0.98, -0.02);
  g.add(saddle);
  // всадник
  const rider = new THREE.Group();
  rider.position.set(0, 1.06, -0.02);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.4, 0.18), mat(0x4a4436, { roughness: 0.95 }));
  torso.position.y = 0.3;
  torso.castShadow = true;
  rider.add(torso);
  const rhead = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), mat(0xc89a6b));
  rhead.position.y = 0.6;
  rhead.castShadow = true;
  rider.add(rhead);
  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.14, 8), mat(0x555049, { metalness: 0.7, roughness: 0.4 }));
  helm.position.y = 0.72;
  rider.add(helm);
  const sabreArm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.4), leatherLight);
  sabreArm.position.set(0.16, 0.32, 0.12);
  sabreArm.rotation.x = -0.9;
  rider.add(sabreArm);
  const sabre = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.75, 5), mat(0xbab6ac, { metalness: 0.8, roughness: 0.3 }));
  sabre.position.set(0.18, 0.34, 0.45);
  sabre.rotation.x = 1.35;
  rider.add(sabre);
  g.add(rider);
  // выстрел ружья — эффект (не так часто)
  const flash = makeSprite(flashTexture(), 0xffe0a0, 0.85);
  flash.position.set(0, 1.28, 0.78);
  flash.scale.set(0.001, 0.001, 1);
  flash.visible = false;
  g.add(flash);
  // HP
  const hpBg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.01), new THREE.MeshBasicMaterial({ color: 0x181512 }));
  hpBg.position.y = 1.82;
  const hpFill = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.048, 0.012), new THREE.MeshBasicMaterial({ color: 0xe0914a }));
  hpFill.position.set(0, 1.82, 0.006);
  g.add(hpBg, hpFill);

  g.userData = { legs: legPivots, rider, flash, hpFill, hpBg, type: 'cavalry', body, neck };
  return g;
}

// ============ поселение ============
export function createVillage(seed = 1) {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ map: masonryTexture(), roughness: 0.95 });
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.9 });
  const roofMat = mat(0x6d3f2c, { roughness: 0.86 });
  const chimneys = [];
  const parts = {};

  // большая центральная башня (храм-караульное)
  const big = new THREE.Group();
  const bigBase = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.5, 3.4, 12, 1), stone);
  bigBase.position.y = 1.7;
  bigBase.castShadow = true; bigBase.receiveShadow = true;
  big.add(bigBase);
  const bigCornice = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.12, 0.25, 12), stone);
  bigCornice.position.y = 3.5;
  big.add(bigCornice);
  const toothGeo = new THREE.BoxGeometry(0.28, 0.32, 0.2);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const t = new THREE.Mesh(toothGeo, stone);
    t.position.set(Math.cos(a) * 1.08, 3.82, Math.sin(a) * 1.08);
    t.rotation.y = -a + Math.PI / 2;
    big.add(t);
  }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 6), wood);
  pole.position.y = 4.5;
  big.add(pole);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.5, 0.03), mat(0xa8322a, { emissive: 0x4a1610, roughness: 0.8 }));
  flag.position.set(0.47, 5.0, 0);
  big.add(flag);
  g.add(big);
  parts.big = big; parts.flag = flag;

  // дома вокруг (4-5)
  const houseAngles = [0.5, 1.5, 2.6, 4.1, 5.4];
  const houses = [];
  for (let i = 0; i < 5; i++) {
    const a = houseAngles[i] + (Math.sin(seed * 9.3 + i * 3.1)) * 0.22;
    const d = 2.7 + (i % 2) * 1.7;
    const hx = Math.cos(a) * d, hz = Math.sin(a) * d;
    const h = 1.5 + Math.abs(Math.sin(seed * 3.7 + i * 7.1)) * 0.9;
    const house = new THREE.Group();
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.95, h, 9, 1), stone);
    drum.position.y = h / 2;
    drum.castShadow = true; drum.receiveShadow = true;
    house.add(drum);
    const flat = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.76, 0.18, 9), stone);
    flat.position.y = h + 0.09;
    house.add(flat);
    // зубцы
    for (let k = 0; k < 7; k++) {
      const ka = (k / 7) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.14), stone);
      tooth.position.set(Math.cos(ka) * 0.72, h + 0.24, Math.sin(ka) * 0.72);
      house.add(tooth);
    }
    // окно
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.1), new THREE.MeshStandardMaterial({ color: 0x181210, emissive: 0x6b4a20, emissiveIntensity: 0.55 }));
    const wA = a + Math.PI; // окно смотрит наружу
    win.position.set(Math.cos(wA) * 0.66, h * 0.55, Math.sin(wA) * 0.66);
    win.lookAt(Math.cos(wA) * 3, h * 0.55, Math.sin(wA) * 3);
    house.add(win);
    // дымоход
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.4, 0.18), stone);
    chimney.position.set(Math.cos(a) * 0.4, h + 0.35, Math.sin(a) * 0.4);
    house.add(chimney);
    chimneys.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, y: h + 0.55 });
    house.position.set(hx, 0, hz);
    g.add(house);
    houses.push(house);
  }
  parts.houses = houses;
  parts.chimneys = chimneys;

  // колодец
  const well = new THREE.Group();
  const wellDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.5, 8), stone);
  wellDrum.position.y = 0.25;
  wellDrum.castShadow = true;
  well.add(wellDrum);
  const postGeo = new THREE.BoxGeometry(0.08, 1.05, 0.08);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, wood);
    post.position.set(s * 0.36, 0.85, 0);
    well.add(post);
  }
  const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.4, 4), roofMat);
  wellRoof.position.y = 1.5;
  wellRoof.rotation.y = Math.PI / 4;
  well.add(wellRoof);
  const wellPos = [1.55, 0, -2.0];
  well.position.set(wellPos[0], 0, wellPos[2]);
  g.add(well);

  g.userData = { parts };
  return g;
}

// ============ птицы ============
export function createBird(seed = 1) {
  const g = new THREE.Group();
  const wingMat = mat(0x2b2723, { side: THREE.DoubleSide, roughness: 1 });
  const wingGeo = new THREE.PlaneGeometry(1.0, 0.32);
  const left = new THREE.Mesh(wingGeo, wingMat);
  left.position.x = -0.5; left.rotation.y = 0;
  const right = new THREE.Mesh(wingGeo, wingMat);
  right.position.x = 0.5;
  g.add(left, right);
  g.userData = { left, right, seed };
  return g;
}

// ============ декоративные деревья (лишние) ============
export function createStandaloneTree(scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.9, 5), mat(0x4a3524));
  trunk.position.y = 0.45;
  g.add(trunk);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.6, 6), mat(0x274228, { flatShading: true }));
  cone.position.y = 1.75;
  g.add(cone);
  g.scale.setScalar(scale);
  return g;
}

export function makeMuzzleFlash() {
  const s = makeSprite(flashTexture(), 0xffdd99, 0.95);
  s.visible = false;
  return s;
}

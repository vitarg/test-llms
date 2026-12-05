import * as THREE from 'three';
import { fbm, smoothstep, lerp, clampNum } from './noise.js';

// ---------- полилинии ----------
export class Polyline {
  constructor(points) {
    this.points = points;
    this.segs = [];
    let cum = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, az] = points[i];
      const [bx, bz] = points[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      this.segs.push({ ax, az, bx, bz, len, cum });
      cum += len;
    }
    this.total = cum;
  }
  closest(x, z) {
    let best = { dist: Infinity, s: 0 };
    for (const seg of this.segs) {
      const dx = seg.bx - seg.ax, dz = seg.bz - seg.az;
      const L2 = dx * dx + dz * dz || 1e-6;
      let t = ((x - seg.ax) * dx + (z - seg.az) * dz) / L2;
      t = clampNum(t, 0, 1);
      const px = seg.ax + dx * t, pz = seg.az + dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < best.dist) best = { dist: d, s: seg.cum + Math.sqrt(L2) * t };
    }
    return best;
  }
  elevAt(s) {
    return lerp(3.3, 1.55, clampNum(s / this.total, 0, 1));
  }
  pointAt(s) {
    let total = 0;
    for (const seg of this.segs) {
      if (s <= seg.cum + seg.len) {
        const t = (s - seg.cum) / seg.len;
        return [lerp(seg.ax, seg.bx, t), lerp(seg.az, seg.bz, t)];
      }
      total += seg.len;
    }
    const last = this.points[this.points.length - 1];
    return [last[0], last[1]];
  }
}

// ---------- уровень ----------
export class LevelTerrain {
  constructor(level) {
    this.level = level;
    this.seed = level.seed;
    this.roads = level.paths.map(p => new Polyline(p));
    this.river = new Polyline(level.river);
    this.villagePos = level.villagePos;
    this.villageRadius = level.villageRadius;
    this.snowLine = level.snowLine;
    this.mountainScale = level.mountainScale ?? 1;
    this.bridge = level.bridge ?? null;
    this.villageElev = 1.55;
  }

  inBridgeRegion(x, z) {
    if (!this.bridge) return false;
    const dx = x - this.bridge.x, dz = z - this.bridge.z;
    // ориентиметр из под циркабля: вдоль дороги ~z, поперек ~x
    return Math.abs(dx) < 2.6 && Math.abs(dz) < 3.4;
  }

  mountainHeight(x, z) {
    const d = Math.hypot(x * 1.02, z * 1.02);
    const edge = smoothstep(15, 37, d);
    const rough = fbm(x * 0.045 + this.seed * 10, z * 0.05 + 3.1, 4, this.seed);
    const ridge = fbm(x * 0.11 + 100, z * 0.11 + 40, 3, this.seed + 51);
    const undulate = fbm(x * 0.07 + 9, z * 0.07 + 4, 2, this.seed + 9) * 1.6;
    return 1.3 + undulate + edge * (0.25 + 1.0 * rough) * 7.6 * this.mountainScale + edge * ridge * 4.2 * this.mountainScale;
  }

  heightAt(x, z) {
    let h = this.mountainHeight(x, z);
    // посадочная ровность вокруг пути
    let roadInfo = null;
    for (const r of this.roads) {
      const info = r.closest(x, z);
      if (!roadInfo || info.dist < roadInfo.dist) roadInfo = { ...info, path: r };
    }
    const roadElev = roadInfo.path.elevAt(roadInfo.s);
    h = lerp(roadElev, h, smoothstep(1.9, 6.6, roadInfo.dist));
    // река
    const riverInfo = this.river.closest(x, z);
    if (!this.inBridgeRegion(x, z)) {
      h = lerp(0.42, h, smoothstep(1.7, 4.4, riverInfo.dist));
    }
    // поселение
    const dv = Math.hypot(x - this.villagePos[0], z - this.villagePos[1]);
    const halfR = this.villageRadius;
    h = lerp(this.villageElev, h, smoothstep(halfR + 0.6, halfR + 3.6, dv));
    return h;
  }

  colorAt(x, z, h, roadInfo, riverInfo) {
    const seed = this.seed;
    const dry = fbm(x * 0.075 + 5.5, z * 0.075 + 2.2, 3, seed + 7);
    // базовый зелёный с переходом к сухому
    const green = [0.27, 0.36, 0.23];
    const dryMix = [0.42, 0.42, 0.27];
    let c = [
      lerp(green[0], dryMix[0], dry),
      lerp(green[1], dryMix[1], dry),
      lerp(green[2], dryMix[2], dry),
    ];
    const rockStart = this.snowLine - 1.9;
    const rockMix = smoothstep(rockStart, this.snowLine - 0.4, h);
    c = [
      lerp(c[0], 0.43, rockMix),
      lerp(c[1], 0.41, rockMix),
      lerp(c[2], 0.36, rockMix),
    ];
    // снег
    const snowMix = smoothstep(this.snowLine, this.snowLine + 1.1, h);
    c = [
      lerp(c[0], 0.93, snowMix),
      lerp(c[1], 0.95, snowMix),
      lerp(c[2], 0.97, snowMix),
    ];
    // песчаная обочина у дороги и берега реки
    const roadSand = 1 - smoothstep(1.15, 2.3, roadInfo.dist);
    const riverSand = 1 - smoothstep(1.5, 2.7, riverInfo.dist);
    const sand = Math.max(roadSand, riverSand * 0.85);
    c = [
      lerp(c[0], 0.55, sand * 0.9),
      lerp(c[1], 0.45, sand * 0.9),
      lerp(c[2], 0.31, sand * 0.9),
    ];
    // равнина под поселением
    const dv = Math.hypot(x - this.villagePos[0], z - this.villagePos[1]);
    const villageMix = 1 - smoothstep(this.villageRadius + 0.2, this.villageRadius + 2.2, dv);
    c = [
      lerp(c[0], 0.47, villageMix * 0.8),
      lerp(c[1], 0.45, villageMix * 0.8),
      lerp(c[2], 0.41, villageMix * 0.8),
    ];
    return c;
  }

  buildWorld() {
    const group = new THREE.Group();
    const SIZE = 74, SEG = 148;
    // --- земля ---
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const colorArr = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = this.heightAt(x, z);
      pos.setY(i, h);
      // дорожные и речные расстояния для окраски
      let roadInfo = null;
      for (const r of this.roads) {
        const info = r.closest(x, z);
        if (!roadInfo || info.dist < roadInfo.dist) roadInfo = info;
      }
      const riverInfo = this.river.closest(x, z);
      const c = this.colorAt(x, z, h, roadInfo, riverInfo);
      colorArr.push(c[0], c[1], c[2]);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colorArr), 3));
    geo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.97, metalness: 0.0, flatShading: false,
    });
    const ground = new THREE.Mesh(geo, groundMat);
    ground.receiveShadow = true;
    group.add(ground);

    // --- дороги (лента) ---
    for (const path of this.roads) {
      const ribbon = this.buildRoadRibbon(path);
      group.add(ribbon);
    }

    // --- мост (если указан) ---
    if (this.bridge) {
      const bridge = this.buildBridge();
      group.add(bridge);
    }

    // --- вода ---
    const waterGeo = new THREE.PlaneGeometry(SIZE, SIZE);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x39778c, transparent: true, opacity: 0.68, roughness: 0.12, metalness: 0.05,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = 0.62;
    water.userData.isWater = true;
    group.add(water);
    this.water = water;

    // --- пики на кольце ---
    const peaks = this.buildPeaks();
    group.add(peaks);

    // --- лес и камни ---
    this.buildVegetation(group);

    return group;
  }

  buildRoadRibbon(path) {
    const SEG_N = Math.max(24, Math.floor(path.total / 2.0));
    const halfW = 1.3;
    const positions = [], colors = [], indices = [];
    const baseColor = [0.47, 0.37, 0.25];
    for (let i = 0; i <= SEG_N; i++) {
      const s = (i / SEG_N) * path.total;
      const [x, z] = path.pointAt(s);
      const [x2, z2] = path.pointAt(Math.min(s + 0.4, path.total));
      const dx = x2 - x, dz = z2 - z;
      const L = Math.hypot(dx, dz) || 1;
      const nx = -dz / L, nz = dx / L;
      const y = this.heightAt(x, z) + 0.12;
      const w = halfW * (0.9 + 0.25 * fbm(x * 0.3, z * 0.3, 2, 5));
      for (const side of [-1, 1]) {
        const px = x + nx * w * side, pz = z + nz * w * side;
        positions.push(px, this.heightAt(px, pz) + 0.12, pz);
        const v = 0.85 + 0.3 * fbm(px * 0.5 + 9, pz * 0.5, 2, 3);
        colors.push(baseColor[0] * v, baseColor[1] * v, baseColor[2] * v);
      }
      if (i < SEG_N) {
        const a = i * 2, b = i * 2 + 1, c2 = i * 2 + 2, d = i * 2 + 3;
        indices.push(a, c2, b, b, c2, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98, metalness: 0 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.userData.isRoad = true;
    return mesh;
  }

  buildBridge() {
    const b = this.bridge;
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x8d8579, roughness: 0.92, metalness: 0.0 });
    // мост: плита поверх реки вдоль дороги (z), поперёк — x
    const slab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.5, 5.4), mat);
    slab.position.set(b.x, 1.95, b.z);
    slab.castShadow = true; slab.receiveShadow = true;
    g.add(slab);
    // парапеты
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 5.4), mat);
      rail.position.set(b.x + side * 1.6, 2.4, b.z);
      rail.castShadow = true;
      g.add(rail);
    }
    // опоры снизу
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.1, 0.9), mat);
      pillar.position.set(b.x + side * 1.15, 0.9, b.z);
      g.add(pillar);
    }
    return g;
  }

  buildPeaks() {
    const g = new THREE.Group();
    const count = 10;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + fbm(i * 0.7, this.seed, 2, 77) * 0.7;
      const radius = 38 + fbm(i * 1.3, 1.7, 2, 88) * 14;
      const px = Math.cos(angle) * radius;
      const pz = Math.sin(angle) * radius;
      // не ставим пики над дорогой и поселением
      let blocked = false;
      for (const path of this.roads) {
        if (path.closest(px, pz).dist < 9) blocked = true;
      }
      if (Math.hypot(px - this.villagePos[0], pz - this.villagePos[1]) < 11) blocked = true;
      if (blocked) continue;
      const h = 9 + fbm(i * 2.1, 3.3, 3, 15) * 9 * this.mountainScale;
      const r = 6 + fbm(i * 3.7, 8.8, 2, 19) * 5;
      const cone = this.peakCone(h, r);
      cone.position.set(px, -1.2, pz);
      cone.rotation.y = fbm(i, 2, 2, 21) * Math.PI;
      g.add(cone);
    }
    return g;
  }

  peakCone(height, radius) {
    const geo = new THREE.ConeGeometry(radius, height, 7, 3);
    geo.translate(0, height / 2, 0);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = clampNum((y - height * 0.4) / (height * 0.6), 0, 1);
      const c = t > 0.75 ? [0.9, 0.92, 0.95] : [0.3, 0.36, 0.35];
      colors[i * 3] = c[0]; colors[i * 3 + 1] = c[1]; colors[i * 3 + 2] = c[2];
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = false; mesh.receiveShadow = false;
    return mesh;
  }

  buildVegetation(group) {
    const seed = this.seed;
    const rand = (a, b) => fbm(a * 3.1 + seed * 7.7, b * 2.3 + 17.3, 2, seed + 133);
    // --- деревья ---
    const treeSpots = [];
    let attempts = 0;
    while (treeSpots.length < this.level.trees && attempts < this.level.trees * 30) {
      attempts++;
      const x = (rand(attempts, 1) - 0.5) * 66;
      const z = (rand(attempts, 2) - 0.5) * 66;
      const h = this.heightAt(x, z);
      if (h > this.snowLine - 0.4 || h < 0.85) continue;
      let blocked = false;
      for (const path of this.roads) { if (path.closest(x, z).dist < 3.4) { blocked = true; break; } }
      if (!blocked && this.river.closest(x, z).dist < 3.2) blocked = true;
      if (!blocked && Math.hypot(x - this.villagePos[0], z - this.villagePos[1]) < this.villageRadius + 3.2) blocked = true;
      if (blocked) continue;
      treeSpots.push({ x, z, h, s: 0.75 + rand(attempts, 3) * 0.75, snow: h > this.snowLine - 1.8 });
    }
    const trunkGeo = new THREE.CylinderGeometry(0.13, 0.2, 0.9, 5);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 1 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
    const coneGeo = new THREE.ConeGeometry(0.95, 2.6, 6);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0x274228, roughness: 1, flatShading: true });
    const cones = new THREE.InstancedMesh(coneGeo, coneMat, treeSpots.length);
    const tipGeo = new THREE.ConeGeometry(0.55, 1.15, 6);
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xcfdde2, roughness: 1, flatShading: true });
    const snowy = treeSpots.filter(t => t.snow);
    const tips = new THREE.InstancedMesh(tipGeo, tipMat, snowy.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
    treeSpots.forEach((t, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand(t.x, t.z) * Math.PI * 2);
      sc.set(t.s, t.s, t.s);
      pv.set(t.x, t.h + 0.45 * t.s, t.z);
      m.compose(pv, q, sc); trunks.setMatrixAt(i, m);
      pv.set(t.x, t.h + 1.75 * t.s, t.z);
      m.compose(pv, q, sc); cones.setMatrixAt(i, m);
    });
    snowy.forEach((t, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand(t.x, t.z) * Math.PI * 2);
      sc.set(t.s, t.s, t.s);
      pv.set(t.x, t.h + 2.95 * t.s, t.z);
      m.compose(pv, q, sc); tips.setMatrixAt(i, m);
    });
    trunks.castShadow = true; cones.castShadow = true;
    group.add(trunks, cones, tips);

    // --- камни ---
    const rockSpots = [];
    let ra = 0;
    while (rockSpots.length < this.level.rocks && ra < this.level.rocks * 30) {
      ra++;
      const x = (rand(ra, 11) - 0.5) * 68;
      const z = (rand(ra, 12) - 0.5) * 68;
      const h = this.heightAt(x, z);
      if (h > this.snowLine + 0.6 || h < 0.6) continue;
      let blocked = false;
      for (const path of this.roads) { if (path.closest(x, z).dist < 2.6) { blocked = true; break; } }
      if (!blocked && this.river.closest(x, z).dist < 2.6) blocked = true;
      if (!blocked && Math.hypot(x - this.villagePos[0], z - this.villagePos[1]) < this.villageRadius + 2.4) blocked = true;
      if (blocked) continue;
      rockSpots.push({ x, z, h, s: 0.35 + rand(ra, 13) * 0.85, sq: 0.55 + rand(ra, 14) * 0.5 });
    }
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6e6a60, roughness: 1, flatShading: true });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
    rockSpots.forEach((t, i) => {
      q.setFromEuler(new THREE.Euler(rand(t.x, t.z) * 0.9, rand(t.z, t.x) * Math.PI * 2, rand(t.x, t.z + 9) * 0.9));
      sc.set(t.s, t.s * t.sq, t.s);
      pv.set(t.x, t.h + t.s * t.sq * 0.35, t.z);
      m.compose(pv, q, sc); rocks.setMatrixAt(i, m);
    });
    rocks.castShadow = true; rocks.receiveShadow = true;
    group.add(rocks);
  }
}

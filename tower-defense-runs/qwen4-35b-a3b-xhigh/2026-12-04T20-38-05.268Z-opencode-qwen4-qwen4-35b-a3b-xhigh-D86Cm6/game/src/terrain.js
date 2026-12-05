import * as THREE from 'three';
import { makeNoise2D, fbm, mulberry32, clamp, lerp, smoothstep } from './noise.js';

// Ландшафт: горная котловина, леса, река, снежные вершины.
// Вдоль дорог и реки ландшафт выравнивается, вокруг аула — площадка.
// Расстояния до дорог/реки считаются через заранее растеризованное поле (1 м).

function makeGroundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#bfbfbf';
  g.fillRect(0, 0, 256, 256);
  const rnd = mulberry32(77);
  for (let i = 0; i < 9000; i++) {
    const v = 150 + rnd() * 105;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(48, 48);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWaterTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#39647f');
  grad.addColorStop(0.5, '#4a7a99');
  grad.addColorStop(1, '#39647f');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const rnd = mulberry32(31);
  g.strokeStyle = 'rgba(220,240,250,0.35)';
  for (let i = 0; i < 40; i++) {
    g.beginPath();
    const y = rnd() * 128;
    g.moveTo(0, y);
    for (let x = 0; x <= 128; x += 16) g.lineTo(x, y + Math.sin(x * 0.2 + i) * 2);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWorld(level) {
  const group = new THREE.Group();
  const size = level.size || 170;
  const half = size / 2;
  const noise = makeNoise2D(level.seed);
  const rnd = mulberry32(level.seed * 7 + 13);

  const paths = level.paths;           // массив Path
  const river = level.river || null;   // {points:[{x,z}], waterY, width}
  const aul = level.aul;               // {x, z, y}

  // --- Поле расстояний до дорог и рек (растеризация, 1 м) ---
  const gw = Math.ceil(size) + 2;
  const toGrid = (x) => clamp(Math.round(x + half + 0.5), 0, gw - 1);
  const pdField = new Float32Array(gw * gw).fill(1e9); // расстояние до дороги
  const pyField = new Float32Array(gw * gw);           // высота дороги
  const rdField = new Float32Array(gw * gw).fill(1e9); // расстояние до реки

  function rasterize(pts, radius, isRoad) {
    const R = Math.ceil(radius);
    for (const p of pts) {
      const cx = toGrid(p.x), cz = toGrid(p.z);
      const x0 = Math.max(0, cx - R), x1 = Math.min(gw - 1, cx + R);
      const z0 = Math.max(0, cz - R), z1 = Math.min(gw - 1, cz + R);
      const field = isRoad ? pdField : rdField;
      const yField = isRoad ? pyField : null;
      for (let gz = z0; gz <= z1; gz++) {
        for (let gx = x0; gx <= x1; gx++) {
          const wx = gx - half - 0.5, wz = gz - half - 0.5;
          const d = Math.hypot(wx - p.x, wz - p.z);
          const i = gz * gw + gx;
          if (d < field[i]) {
            field[i] = d;
            if (yField) yField[i] = p.y;
          }
        }
      }
    }
  }

  for (const path of paths) rasterize(path.points, 16, true);

  // Река: уплотняем полилинию до шага 1 м.
  let riverDense = [];
  if (river) {
    const pts = river.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const n = Math.max(1, Math.ceil(len));
      for (let k = 0; k < n; k++) {
        riverDense.push({ x: a.x + (b.x - a.x) * (k / n), z: a.z + (b.z - a.z) * (k / n) });
      }
    }
    riverDense.push({ ...pts[pts.length - 1] });
    rasterize(riverDense, 10, false);
  }

  const sampleField = (field, x, z) => field[toGrid(z) * gw + toGrid(x)];

  // --- Базовая высота без выравнивания ---
  function baseHeight(x, z) {
    const dEdge = Math.max(Math.abs(x), Math.abs(z)) / half;
    let h = 3.2;
    h += fbm(noise, x * 0.018, z * 0.018, 4) * 3.4;
    h += fbm(noise, x * 0.055 + 40, z * 0.055 - 20, 3) * 1.1;
    const ring = smoothstep(0.52, 0.95, dEdge);
    h += ring * (13 + fbm(noise, x * 0.03 + 90, z * 0.03, 3) * 6);
    h += smoothstep(0.1, 0.9, -z / half) * 2.2; // север чуть выше
    return h;
  }

  // --- Итоговая высота с выравниванием ---
  function heightAt(x, z) {
    let h = baseHeight(x, z);
    const pd = sampleField(pdField, x, z);
    if (pd < 16) {
      const w = smoothstep(13, 4.5, pd);
      if (w > 0) h = lerp(h, sampleField(pyField, x, z) - 0.2, w);
    }
    if (river) {
      const rd = sampleField(rdField, x, z);
      if (rd < 10) {
        const w = smoothstep(9, 3, rd);
        if (w > 0) h = lerp(h, river.waterY - 1.1, w);
      }
    }
    {
      const d = Math.hypot(aul.x - x, aul.z - z);
      const w = smoothstep(16, 9, d);
      if (w > 0) h = lerp(h, aul.y, w);
    }
    return h;
  }

  function pathDistAt(x, z) { return sampleField(pdField, x, z); }
  function riverDistAt(x, z) { return river ? sampleField(rdField, x, z) : 1e9; }

  // --- Сетка ландшафта ---
  const seg = 150;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const hArr = new Float32Array(pos.count);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    hArr[i] = h;
    pos.setY(i, h);
  }

  const cGrass = new THREE.Color(0x5d7a3a);
  const cGrassDry = new THREE.Color(0x8a8a4a);
  const cRock = new THREE.Color(0x6e675e);
  const cRockDark = new THREE.Color(0x55504a);
  const cSnow = new THREE.Color(0xe8eef2);
  const cDirt = new THREE.Color(0x7a6242);
  const tmp = new THREE.Color();
  const row = seg + 1;
  const cellSize = size / seg;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = hArr[i];
    // Уклон по соседям сетки.
    const ix = i % row, iz = (i / row) | 0;
    const iL = hArr[iz * row + Math.max(0, ix - 1)];
    const iR = hArr[iz * row + Math.min(row - 1, ix + 1)];
    const iD = hArr[Math.max(0, iz - 1) * row + ix];
    const iU = hArr[Math.min(row - 1, iz + 1) * row + ix];
    const slope = Math.hypot(iR - iL, iU - iD) / (2 * cellSize);

    const n1 = noise(x * 0.09 + 300, z * 0.09);
    const n2 = noise(x * 0.02 - 100, z * 0.02 + 50);

    if (h > 15.5 - n1 * 2.5 && slope < 1.5) {
      tmp.copy(cSnow);
    } else if (slope > 1.05 || h > 12.5) {
      tmp.copy(cRock).lerp(cRockDark, n1 * 0.7);
      if (h > 14) tmp.lerp(cSnow, smoothstep(14, 16.5, h) * 0.8);
    } else {
      tmp.copy(cGrass).lerp(cGrassDry, clamp(n2 * 0.8 + smoothstep(6, 12, h) * 0.6, 0, 1));
      if (slope > 0.75) tmp.lerp(cRock, smoothstep(0.75, 1.05, slope));
    }
    const pd = sampleField(pdField, x, z);
    if (pd < 4.6) tmp.lerp(cDirt, smoothstep(4.6, 2.6, pd) * 0.85);

    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: makeGroundTexture(),
    roughness: 0.96,
    metalness: 0
  });
  const terrain = new THREE.Mesh(geo, groundMat);
  terrain.receiveShadow = true;
  terrain.name = 'terrain';
  group.add(terrain);

  // --- Река ---
  let waterTex = null;
  if (river) {
    waterTex = makeWaterTexture();
    waterTex.repeat.set(1, 10);
    const pts = river.points;
    const hw = river.width / 2;
    const wpos = [], wuv = [], widx = [];
    let v = 0, acc = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      let dx = next.x - prev.x, dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      if (i > 0) acc += Math.hypot(p.x - prev.x, p.z - prev.z);
      const px = -dz, pz = dx;
      wpos.push(p.x + px * hw, river.waterY, p.z + pz * hw);
      wpos.push(p.x - px * hw, river.waterY, p.z - pz * hw);
      const u = acc * 0.06;
      wuv.push(0, u, 1, u);
      if (i > 0) widx.push(v - 2, v - 1, v, v - 1, v + 1, v);
      v += 2;
    }
    const wgeo = new THREE.BufferGeometry();
    wgeo.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3));
    wgeo.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2));
    wgeo.setIndex(widx);
    wgeo.computeVertexNormals();
    const wmat = new THREE.MeshStandardMaterial({
      map: waterTex,
      color: 0x9fc4d8,
      transparent: true,
      opacity: 0.88,
      roughness: 0.25,
      metalness: 0.1
    });
    const water = new THREE.Mesh(wgeo, wmat);
    water.renderOrder = 2;
    group.add(water);
  }

  // --- Лес (instanced) ---
  const treeSpots = [];
  const treeTries = level.treeCount ?? 560;
  for (let i = 0; i < treeTries; i++) {
    const x = (rnd() * 2 - 1) * (half - 6);
    const z = (rnd() * 2 - 1) * (half - 6);
    const h = heightAt(x, z);
    if (h < 2.2 || h > 11.5) continue;
    const e = 1.5;
    const slope = Math.hypot(heightAt(x + e, z) - heightAt(x - e, z), heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
    if (slope > 0.85) continue;
    if (pathDistAt(x, z) < 6) continue;
    if (riverDistAt(x, z) < 5) continue;
    if (Math.hypot(aul.x - x, aul.z - z) < 15) continue;
    treeSpots.push({ x, z, h, s: 0.7 + rnd() * 0.9, r: rnd() * Math.PI * 2 });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1.6, 5);
  trunkGeo.translate(0, 0.8, 0);
  const crownGeo = new THREE.ConeGeometry(1.25, 4.6, 7);
  crownGeo.translate(0, 3.6, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a432e, roughness: 1 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x2e4a26, roughness: 1 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, treeSpots.length));
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, Math.max(1, treeSpots.length));
  trunks.castShadow = crowns.castShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  treeSpots.forEach((t, i) => {
    q.setFromAxisAngle(up, t.r);
    sc.setScalar(t.s);
    pv.set(t.x, t.h - 0.15, t.z);
    m4.compose(pv, q, sc);
    trunks.setMatrixAt(i, m4);
    crowns.setMatrixAt(i, m4);
    col.setHSL(0.29 + rnd() * 0.05, 0.35 + rnd() * 0.2, 0.16 + rnd() * 0.08);
    crowns.setColorAt(i, col);
  });
  trunks.count = crowns.count = treeSpots.length;
  group.add(trunks, crowns);

  // --- Камни ---
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x77716a, roughness: 1 });
  const rockCount = 110;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rocks.castShadow = true;
  let ri = 0;
  for (let i = 0; i < rockCount * 4 && ri < rockCount; i++) {
    const x = (rnd() * 2 - 1) * (half - 4);
    const z = (rnd() * 2 - 1) * (half - 4);
    const h = heightAt(x, z);
    if (pathDistAt(x, z) < 4.5) continue;
    if (riverDistAt(x, z) < 3.5) continue;
    if (Math.hypot(aul.x - x, aul.z - z) < 12) continue;
    const s = 0.4 + rnd() * 1.6;
    q.setFromEuler(new THREE.Euler(rnd() * 0.6, rnd() * 6.3, rnd() * 0.6));
    sc.set(s * (0.7 + rnd() * 0.6), s * (0.5 + rnd() * 0.5), s * (0.7 + rnd() * 0.6));
    pv.set(x, h + s * 0.1, z);
    m4.compose(pv, q, sc);
    rocks.setMatrixAt(ri++, m4);
  }
  rocks.count = ri;
  group.add(rocks);

  // Ленты дорог поверх ландшафта.
  const dirtTex = makeGroundTexture();
  dirtTex.repeat.set(1, 1);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x9a7d55,
    map: dirtTex,
    roughness: 1,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });
  for (const path of paths) {
    group.add(path.buildMesh(roadMat));
  }

  return {
    group,
    terrain,
    heightAt,
    pathDistAt,
    riverDistAt,
    waterY: river ? river.waterY : -999,
    update(dt) {
      if (waterTex) waterTex.offset.y -= dt * 0.25;
    },
    dispose() {
      group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
        }
      });
    }
  };
}
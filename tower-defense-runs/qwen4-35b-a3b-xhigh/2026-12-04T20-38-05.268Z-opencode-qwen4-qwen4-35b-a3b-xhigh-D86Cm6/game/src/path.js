import * as THREE from 'three';
import { mulberry32 } from './noise.js';

// Дорога строится по точкам маршрута [x, z, ...].
// Высота задаётся профилем: от startY (горный перевал) до endY (аул).

export class Path {
  constructor(waypoints, { startY = 9, endY = 3, step = 0.7, seed = 1, width = 4.2 } = {}) {
    this.width = width;
    const pts2 = [];
    for (let i = 0; i < waypoints.length; i += 2) pts2.push({ x: waypoints[i], z: waypoints[i + 1] });

    const curve = new THREE.CatmullRomCurve3(
      pts2.map((p) => new THREE.Vector3(p.x, 0, p.z)),
      false, 'catmullrom', 0.5
    );
    const length = curve.getLength();
    const count = Math.max(8, Math.ceil(length / step));
    const samples = curve.getSpacedPoints(count);

    const rnd = mulberry32(seed);
    const phase = rnd() * 10;

    this.points = [];
    let dist = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = i / (samples.length - 1);
      const y = startY + (endY - startY) * t + Math.sin(t * 9 + phase) * 0.25;
      if (i > 0) {
        const p = samples[i - 1];
        dist += Math.hypot(samples[i].x - p.x, samples[i].z - p.z);
      }
      this.points.push({ x: samples[i].x, y, z: samples[i].z, d: dist });
    }
    this.total = dist;

    // Плотная сетка для быстрого поиска ближайшей точки (используется ландшафтом).
    this.grid = new Map();
    this.cell = 6;
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i];
      const key = `${Math.floor(p.x / this.cell)},${Math.floor(p.z / this.cell)}`;
      if (!this.grid.has(key)) this.grid.set(key, []);
      this.grid.get(key).push(i);
    }
  }

  // Ближайшая точка дороги к (x,z). Возвращает {dist, y, idx} или null.
  nearest(x, z, maxDist = 30) {
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    const cr = Math.max(1, Math.ceil(maxDist / this.cell));
    let best = null, bestD2 = maxDist * maxDist;
    for (let gx = cx - cr; gx <= cx + cr; gx++) {
      for (let gz = cz - cr; gz <= cz + cr; gz++) {
        const arr = this.grid.get(`${gx},${gz}`);
        if (!arr) continue;
        for (const i of arr) {
          const p = this.points[i];
          const d2 = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
          if (d2 < bestD2) { bestD2 = d2; best = { dist: Math.sqrt(d2), y: p.y, idx: i, d: p.d }; }
        }
      }
    }
    return best;
  }

  // Позиция на дороге по пройденному расстоянию.
  posAt(d, out = new THREE.Vector3()) {
    const pts = this.points;
    if (d <= 0) { const p = pts[0]; return out.set(p.x, p.y, p.z); }
    if (d >= this.total) { const p = pts[pts.length - 1]; return out.set(p.x, p.y, p.z); }
    // Бинарный поиск по накопленному расстоянию.
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].d <= d) lo = mid; else hi = mid;
    }
    const a = pts[lo], b = pts[hi];
    const t = (d - a.d) / Math.max(0.0001, b.d - a.d);
    return out.set(
      a.x + (b.x - a.x) * t,
      a.y + (b.y - a.y) * t,
      a.z + (b.z - a.z) * t
    );
  }

  // Точки дороги в радиусе r от центра — для предпросмотра покрытия башни.
  pointsInRange(x, z, r) {
    const res = [];
    const r2 = r * r;
    for (const p of this.points) {
      const dx = p.x - x, dz = p.z - z;
      if (dx * dx + dz * dz <= r2) res.push(p);
    }
    return res;
  }

  // Ленточная mesh дороги поверх ландшафта.
  buildMesh(material) {
    const pts = this.points;
    const hw = this.width / 2;
    const pos = [], uv = [], idx = [];
    let v = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      let dx = next.x - prev.x, dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      const px = -dz, pz = dx; // перпендикуляр
      const w = hw * (1 + 0.12 * Math.sin(p.d * 0.8));
      pos.push(p.x + px * w, p.y + 0.07, p.z + pz * w);
      pos.push(p.x - px * w, p.y + 0.07, p.z - pz * w);
      const u = p.d * 0.25;
      uv.push(0, u, 1, u);
      if (i > 0) {
        idx.push(v - 2, v - 1, v, v - 1, v + 1, v);
      }
      v += 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    return mesh;
  }
}
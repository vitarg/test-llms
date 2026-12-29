// Селение: каменные дома с плоскими и двускатными крышами, старшая башня
// (landmark), ограды, стога, дымящие трубы. Декорации дают коллайдеры
// для проверки размещения башен.
import * as THREE from 'three';
import { makeStoneTexture, makeWoodTexture, makeThatchTexture, makePlasterTexture } from './textures.js';
import { buildTowerMesh } from './towers.js';
import { mat } from './models.js';
import { distToPolyline } from './util.js';

export function buildVillage(level, world, scene) {
  const { pos: [vx, vz], r: vr } = level.village;
  const gy = world.villageY;
  const group = new THREE.Group();
  const colliders = [];
  const chimneys = [];

  const plasterTex = makePlasterTexture();
  const woodTex = makeWoodTexture();
  const thatchTex = makeThatchTexture();
  const slabTex = makeStoneTexture(41, [120, 112, 100]);
  const wallMat = new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 1 });
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.95 });
  const thatchMat = new THREE.MeshStandardMaterial({ map: thatchTex, roughness: 1 });
  const slabMat = new THREE.MeshStandardMaterial({ map: slabTex, roughness: 1, flatShading: true });
  const darkMat = mat('#241c12');

  function addHouse(x, z, rotY, opts = {}) {
    const h = new THREE.Group();
    const w = opts.w ?? 2.9, dpt = opts.d ?? 2.5, wallH = opts.h ?? 2.0;
    const walls = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, dpt), wallMat);
    walls.position.y = wallH / 2;
    walls.castShadow = walls.receiveShadow = true;
    h.add(walls);
    // цоколь
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.35, dpt + 0.2), slabMat);
    base.position.y = 0.17;
    h.add(base);
    if (opts.flat) {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.22, dpt + 0.35), slabMat);
      roof.position.y = wallH + 0.11;
      roof.castShadow = true;
      h.add(roof);
      // парапет
      const par = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.3, 0.12), slabMat);
      par.position.set(0, wallH + 0.35, dpt / 2 + 0.11);
      h.add(par);
      const par2 = par.clone();
      par2.position.z = -dpt / 2 - 0.11;
      h.add(par2);
    } else {
      // двускатная крыша
      const slopeLen = Math.hypot(dpt / 2 + 0.25, 0.95);
      const ang = Math.atan2(0.95, dpt / 2 + 0.25);
      for (const s of [-1, 1]) {
        const sl = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.12, slopeLen), opts.thatch ? thatchMat : woodMat);
        sl.position.set(0, wallH + 0.48, s * (dpt / 4 + 0.06));
        sl.rotation.x = s * ang;
        sl.castShadow = true;
        h.add(sl);
      }
      // фронтонные треугольники
      const tri = new THREE.Shape();
      tri.moveTo(-dpt / 2, 0); tri.lineTo(dpt / 2, 0); tri.lineTo(0, 0.95); tri.closePath();
      const triGeo = new THREE.ShapeGeometry(tri);
      for (const s of [-1, 1]) {
        const fm = new THREE.Mesh(triGeo, wallMat);
        fm.position.set(s * (w / 2), wallH, 0);
        fm.rotation.y = s * Math.PI / 2;
        h.add(fm);
      }
    }
    // дверь и окна
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.15, 0.08), darkMat);
    door.position.set(0, 0.58, dpt / 2 + 0.02);
    h.add(door);
    for (const s of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 0.06), darkMat);
      win.position.set(s * w * 0.3, 1.25, dpt / 2 + 0.02);
      h.add(win);
    }
    // труба
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.8, 0.34), slabMat);
    const cx = w * 0.28, cz = -dpt * 0.2;
    chim.position.set(cx, wallH + (opts.flat ? 0.5 : 0.9), cz);
    chim.castShadow = true;
    h.add(chim);
    h.position.set(x, world.heightAt(x, z), z);
    h.rotation.y = rotY;
    group.add(h);
    // позиция трубы в мировых координатах
    const worldChim = new THREE.Vector3(cx, wallH + 1.2, cz);
    h.localToWorld(worldChim);
    chimneys.push(worldChim);
    colliders.push({ x, z, r: Math.max(w, dpt) * 0.62 + 0.6 });
    return h;
  }

  // дома кольцом, в стороне от подхода дороги
  const mainPath = world.paths[0];
  const approach = mainPath.pointAt(mainPath.length * 0.86);
  const appAng = Math.atan2(approach.x - vx, approach.z - vz); // направление НА селение
  const houseAngles = [];
  const nHouses = 7;
  for (let i = 0; i < nHouses; i++) {
    // распределяем по кругу, пропуская сектор подъезда дороги
    let a;
    let tries = 0;
    do {
      a = (i / nHouses) * Math.PI * 2 + 0.35 + (i % 2) * 0.22;
      tries++;
    } while (tries < 8 && Math.abs(angDiff(a, appAng + Math.PI)) < 0.62);
    houseAngles.push(a);
  }
  houseAngles.forEach((a, i) => {
    const rad = vr * (0.52 + (i % 3) * 0.16);
    const x = vx + Math.sin(a) * rad;
    const z = vz + Math.cos(a) * rad;
    const y = world.heightAt(x, z);
    addHouse(x, z, a + Math.PI + (i % 2 ? 0.2 : -0.15), {
      flat: i % 3 !== 1,
      thatch: i % 4 === 2,
      w: 2.6 + (i % 3) * 0.5,
      d: 2.3 + (i % 2) * 0.4,
      h: 1.9 + (i % 2) * 0.25,
    });
  });

  // старшая башня — landmark, смотрит на подход дороги
  const towerA = appAng + Math.PI / 2;
  const tx = vx + Math.sin(towerA) * (vr * 0.55);
  const tz = vz + Math.cos(towerA) * (vr * 0.55);
  const ty = world.heightAt(tx, tz);
  const elder = buildTowerMesh('musket', 3);
  elder.group.scale.setScalar(1.18);
  elder.group.position.set(tx, ty, tz);
  elder.group.rotation.y = appAng; // смотрит на подход дороги
  group.add(elder.group);
  colliders.push({ x: tx, z: tz, r: 2.6 });
  const elderTop = new THREE.Vector3(tx, ty + 8.6, tz);

  // ограды
  const fenceMat = woodMat;
  function addFence(x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const n = Math.max(2, Math.round(len / 1.4));
    const ang = Math.atan2(dx, dz);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const px = x1 + dx * t, pz = z1 + dz * t;
      const py = world.heightAt(px, pz);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 0.1), fenceMat);
      post.position.set(px, py + 0.42, pz);
      post.castShadow = true;
      group.add(post);
    }
    for (const hy of [0.35, 0.68]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, len), fenceMat);
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      rail.position.set(mx, world.heightAt(mx, mz) + hy, mz);
      rail.rotation.y = ang;
      group.add(rail);
    }
  }
  // несколько дуг ограды между домами
  for (let i = 0; i < 4; i++) {
    const a1 = houseAngles[i], a2 = houseAngles[(i + 1) % nHouses];
    if (Math.abs(angDiff(a1, a2)) > 1.4) continue;
    const rad = vr * 0.86;
    addFence(
      vx + Math.sin(a1) * rad, vz + Math.cos(a1) * rad,
      vx + Math.sin(a2) * rad, vz + Math.cos(a2) * rad
    );
  }

  // стога
  for (let i = 0; i < 3; i++) {
    const a = houseAngles[(i * 2 + 1) % nHouses] + 0.3;
    const rad = vr * 0.7;
    const x = vx + Math.sin(a) * rad, z = vz + Math.cos(a) * rad;
    const y = world.heightAt(x, z);
    const hay = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.15, 7), thatchMat);
    hay.position.set(x, y + 0.55, z);
    hay.castShadow = true;
    group.add(hay);
    colliders.push({ x, z, r: 0.9 });
  }

  // колодец
  {
    const x = vx + Math.sin(appAng + Math.PI) * 2.2;
    const z = vz + Math.cos(appAng + Math.PI) * 2.2;
    const y = world.heightAt(x, z);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.5, 8), slabMat);
    ring.position.set(x, y + 0.25, z);
    ring.castShadow = true;
    group.add(ring);
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), woodMat);
    postL.position.set(x - 0.5, y + 0.55, z);
    const postR = postL.clone();
    postR.position.x = x + 0.5;
    group.add(postL, postR);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.5, 4), woodMat);
    roof.position.set(x, y + 1.25, z);
    roof.rotation.y = Math.PI / 4;
    group.add(roof);
    colliders.push({ x, z, r: 0.9 });
  }

  scene.add(group);
  return {
    group, colliders, chimneys, elderTop,
    center: new THREE.Vector3(vx, gy, vz),
  };
}

function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

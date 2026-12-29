// Ландшафт: рельеф с горными хребтами, река с руслом, дороги-ленты с
// подсветкой зоны поражения, мосты, лес и камни. Всё детерминировано по seed.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smoothstep, makeRng, makeNoise2D, makePolyline, smoothPolyline, distToPolyline } from './util.js';
import { makeStoneTexture, makeWoodTexture, makeDirtTexture, makeWaterTexture } from './textures.js';

const _dummy = new THREE.Object3D();

function ribbonGeometry(samples, halfWidths, ys, uScale) {
  // samples: [{x,z,dx,dz}] — отрезки с направлениями; строим ленту
  const pos = [], uv = [], idx = [];
  let dist = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (i > 0) dist += Math.hypot(s.x - samples[i - 1].x, s.z - samples[i - 1].z);
    const px = -s.dz, pz = s.dx; // перпендикуляр
    const hw = halfWidths(i);
    pos.push(s.x + px * hw, ys[i], s.z + pz * hw);
    pos.push(s.x - px * hw, ys[i], s.z - pz * hw);
    const u = dist / uScale;
    uv.push(u, 0, u, 1);
    if (i < samples.length - 1) {
      const a = i * 2;
      // обход против часовой при взгляде сверху — нормали смотрят вверх
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function resamplePoly(poly, step) {
  const out = [];
  for (let d = 0; d <= poly.total; d += step) {
    const p = poly.at(d);
    out.push({ ...p, d });
  }
  const end = poly.at(poly.total);
  if (!out.length || Math.hypot(end.x - out[out.length - 1].x, end.z - out[out.length - 1].z) > 0.01) {
    out.push({ ...end, d: poly.total });
  }
  return out;
}

export function buildWorld(level, scene) {
  const T = level.terrain;
  const size = T.size, seg = T.seg, seed = T.seed;
  const waterLevel = T.waterLevel;
  const snowLine = T.snowLine;
  const rng = makeRng(seed * 7919 + 13);
  const noise = makeNoise2D(seed);
  const noise2 = makeNoise2D(seed + 101);

  // --- Река ---
  const riverSmooth = smoothPolyline(level.river.pts, 10);
  const riverPoly = makePolyline(riverSmooth);
  const riverHalf = level.river.width / 2;

  // --- Сёление: площадка ---
  const vx = level.village.pos[0], vz = level.village.pos[1];
  const vr = level.village.r;

  // Базовая высота без реки и дорог
  function baseHeight(x, z) {
    const n1 = noise(x * 0.018, z * 0.018);
    const n2 = noise2(x * 0.055, z * 0.055);
    let h = 4.6 + n1 * 4.2 + n2 * 1.1;
    // холмы
    for (const hl of T.hills) {
      const d2 = (x - hl.x) ** 2 + (z - hl.z) ** 2;
      const s2 = (hl.r * 0.55) ** 2;
      h += hl.h * Math.exp(-d2 / (2 * s2));
    }
    // горное кольцо по краям: зубчатые пики (многооктавный шум)
    const dC = Math.hypot(x, z);
    const rim = smoothstep(T.rimStart, T.rimStart + size * 0.24, dC);
    const jag = noise(x * 0.05 + 40, z * 0.05 - 25) * 0.62 + noise2(x * 0.11 + 9, z * 0.11 - 7) * 0.38;
    const spike = noise(x * 0.19 + 3, z * 0.19 - 11);
    h += rim * (12 + jag * jag * 46 + spike * spike * 14);
    // долина реки: понижает рельеф вдоль русла
    const dR = distToPolyline(x, z, riverSmooth);
    const valley = smoothstep(riverHalf * 1.1, riverHalf * 5.5, dR);
    h = lerp(3.1, h, valley);
    return h;
  }

  // Высота с выравниванием под селение (но без реки и дорог)
  const villageY = baseHeight(vx, vz);
  function heightNoRiver(x, z) {
    let h = baseHeight(x, z);
    const dV = Math.hypot(x - vx, z - vz);
    const t = smoothstep(vr + 8, vr * 0.5, dV);
    h = lerp(h, villageY, t);
    return h;
  }

  // --- Дороги: высота профиля ---
  const paths = level.paths.map(p => {
    const smooth = smoothPolyline(p.pts, 12);
    const poly = makePolyline(smooth);
    const samples = resamplePoly(poly, 1.0);
    let ys = samples.map(s => heightNoRiver(s.x, s.z));
    // сглаживание профиля
    for (let pass = 0; pass < 3; pass++) {
      const ny = ys.slice();
      for (let i = 1; i < ys.length - 1; i++) {
        ny[i] = (ys[i - 1] + ys[i] * 2 + ys[i + 1]) / 4;
      }
      ys = ny;
    }
    // ограничение уклона
    for (let i = 1; i < ys.length; i++) {
      const maxD = 0.42;
      ys[i] = clamp(ys[i], ys[i - 1] - maxD, ys[i - 1] + maxD);
    }
    // мостовые зоны: где дорога пересекает реку
    const bridge = samples.map(s => distToPolyline(s.x, s.z, riverSmooth) < riverHalf + 2.6);
    // высота мостов: над водой и на уровне дороги снаружи зоны
    const zones = [];
    let cur = null;
    for (let i = 0; i < bridge.length; i++) {
      if (bridge[i] && !cur) cur = { a: i, b: i };
      else if (bridge[i]) cur.b = i;
      else if (cur) { zones.push(cur); cur = null; }
    }
    if (cur) zones.push(cur);
    for (const z of zones) {
      const outL = ys[Math.max(0, z.a - 4)], outR = ys[Math.min(ys.length - 1, z.b + 4)];
      const by = Math.max(waterLevel + 1.0, (outL + outR) / 2 + 0.15);
      for (let i = z.a; i <= z.b; i++) ys[i] = by;
      // плавные съезды к мосту
      for (let i = Math.max(0, z.a - 7); i < z.a; i++) {
        const w = (1 - (z.a - i) / 7) * 0.6;
        ys[i] = lerp(ys[i], by, w);
      }
      for (let i = z.b + 1; i <= Math.min(ys.length - 1, z.b + 7); i++) {
        const w = (1 - (i - z.b) / 7) * 0.6;
        ys[i] = lerp(ys[i], by, w);
      }
    }
    // дорога не должна уходить под воду
    for (let i = 0; i < ys.length; i++) ys[i] = Math.max(ys[i], waterLevel + 0.55);
    return {
      id: p.id, name: p.name, width: p.width, poly, samples, ys, bridge, zones,
      length: poly.total,
      pointAt(d) {
        const q = poly.at(d);
        // интерполяция высоты
        const fi = clamp(d / 1.0, 0, ys.length - 1.001);
        const i0 = Math.floor(fi), t = fi - i0;
        const y = lerp(ys[i0], ys[Math.min(ys.length - 1, i0 + 1)], t);
        return { x: q.x, z: q.z, y, dx: q.dx, dz: q.dz };
      },
    };
  });

  // --- Итоговая высота: река + дороги ---
  function heightAt(x, z) {
    let h = heightNoRiver(x, z);
    // русло реки
    const dR = distToPolyline(x, z, riverSmooth);
    if (dR < riverHalf * 2.3) {
      const t = smoothstep(riverHalf * 2.3, riverHalf * 0.35, dR);
      h -= t * 3.4;
    }
    // выравнивание под дороги (кроме мостовых пролётов)
    for (const p of paths) {
      const flatR = p.width / 2 + 2.4;
      let best = Infinity, bestY = 0, bestBridge = false;
      for (let i = 0; i < p.samples.length; i += 2) {
        const s = p.samples[i];
        const d = Math.hypot(x - s.x, z - s.z);
        if (d < best) { best = d; bestY = p.ys[i]; bestBridge = p.bridge[i]; }
      }
      if (best < flatR && !bestBridge) {
        const t = smoothstep(flatR, p.width * 0.4, best);
        h = lerp(h, bestY - 0.12, t);
      }
    }
    return h;
  }

  // --- Mesh ландшафта ---
  // видимая плоскость шире игровой: горное кольцо скрывает края от камеры
  const visSize = size * 1.55;
  const visSeg = Math.round(seg * 1.55);
  const geo = new THREE.PlaneGeometry(visSize, visSize, visSeg, visSeg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
  }
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;

  // Вершинные цвета: трава, камни, снег, галька у реки
  const colors = new Float32Array(pos.count * 3);
  const cGrass1 = new THREE.Color('#66793d');
  const cGrass2 = new THREE.Color('#8a9455');
  const cDry = new THREE.Color('#a39a63');
  const cRock = new THREE.Color('#7d7568');
  const cRock2 = new THREE.Color('#948b7d');
  const cSnow = new THREE.Color('#e9eef2');
  const cGravel = new THREE.Color('#98886a');
  const tmpC = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const slope = 1 - nrm.getY(i); // 0 — плоское, 1 — вертикальное
    const nv = noise2(x * 0.09 + 7, z * 0.09 - 3);
    const dR = distToPolyline(x, z, riverSmooth);
    if (y > snowLine) {
      tmpC.copy(cSnow).offsetHSL(0, 0, (nv - 0.5) * 0.06);
      // на слишком крутых скалах снег срывается
      if (slope > 0.5) tmpC.lerp(cRock, smoothstep(0.5, 0.85, slope) * 0.75);
    } else if (slope > 0.34 || y > snowLine - 5) {
      tmpC.copy(nv > 0.5 ? cRock : cRock2).offsetHSL(0, 0, (nv - 0.5) * 0.08);
      if (y > snowLine - 2 && slope < 0.3) tmpC.lerp(cSnow, smoothstep(snowLine - 2, snowLine + 3, y) * 0.8);
    } else if (dR < riverHalf + 3.5 && y < waterLevel + 1.6) {
      tmpC.copy(cGravel).offsetHSL(0, 0, (nv - 0.5) * 0.1);
    } else {
      tmpC.copy(cGrass1).lerp(cGrass2, nv);
      if (nv > 0.72) tmpC.lerp(cDry, 0.5);
      // альпийское потемнение с высотой
      tmpC.offsetHSL(0, 0, -smoothstep(10, snowLine, y) * 0.06);
    }
    colors[i * 3] = tmpC.r; colors[i * 3 + 1] = tmpC.g; colors[i * 3 + 2] = tmpC.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true });
  const terrain = new THREE.Mesh(geo, terrainMat);
  terrain.receiveShadow = true;
  terrain.name = 'terrain';
  scene.add(terrain);

  // --- Вода ---
  const waterSamples = resamplePoly(riverPoly, 1.6);
  const waterGeo = ribbonGeometry(waterSamples, () => riverHalf * 1.25, waterSamples.map(() => waterLevel), 7);
  const waterTex = makeWaterTexture();
  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex, color: '#7fb2c0', transparent: true, opacity: 0.88,
    roughness: 0.25, metalness: 0.1,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.name = 'water';
  scene.add(water);

  // --- Дороги ---
  const dirtTex = makeDirtTexture();
  const roadMeshes = [];
  const roadData = [];
  for (const p of paths) {
    const samples = p.samples;
    const ys = samples.map((s, i) => p.bridge[i] ? p.ys[i] : heightAt(s.x, s.z) + 0.07);
    const geoR = ribbonGeometry(samples, () => p.width / 2, ys, 3.2);
    // вершинные цвета для подсветки
    const cnt = geoR.attributes.position.count;
    const base = new Float32Array(cnt * 3);
    for (let i = 0; i < cnt; i++) {
      const v = 0.9 + ((i * 2654435761) % 100) / 500;
      base[i * 3] = v; base[i * 3 + 1] = v; base[i * 3 + 2] = v * 0.96;
    }
    geoR.setAttribute('color', new THREE.BufferAttribute(base.slice(), 3));
    const mat = new THREE.MeshStandardMaterial({
      map: dirtTex, vertexColors: true, roughness: 1,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(geoR, mat);
    mesh.receiveShadow = true;
    mesh.name = 'road-' + p.id;
    scene.add(mesh);
    roadMeshes.push(mesh);
    roadData.push({ mesh, base, p });
  }

  function setRoadHighlight(x, z, r) {
    for (const rd of roadData) {
      const posA = rd.mesh.geometry.attributes.position;
      const colA = rd.mesh.geometry.attributes.color;
      for (let i = 0; i < posA.count; i++) {
        const dx = posA.getX(i) - x, dz = posA.getZ(i) - z;
        const inside = dx * dx + dz * dz < r * r;
        if (inside) {
          colA.setXYZ(i, 1.75, 1.4, 0.75);
        } else {
          colA.setXYZ(i, rd.base[i * 3], rd.base[i * 3 + 1], rd.base[i * 3 + 2]);
        }
      }
      colA.needsUpdate = true;
    }
  }
  function clearRoadHighlight() {
    for (const rd of roadData) {
      const colA = rd.mesh.geometry.attributes.color;
      for (let i = 0; i < colA.count; i++) {
        colA.setXYZ(i, rd.base[i * 3], rd.base[i * 3 + 1], rd.base[i * 3 + 2]);
      }
      colA.needsUpdate = true;
    }
  }

  // --- Мосты ---
  const woodTex = makeWoodTexture();
  woodTex.repeat.set(2, 1);
  const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.95 });
  const stoneTexBridge = makeStoneTexture(21, [138, 130, 116]);
  const bridgeStoneMat = new THREE.MeshStandardMaterial({ map: stoneTexBridge, roughness: 1 });
  const bridges = [];
  for (const p of paths) {
    for (const z of p.zones) {
      const a = p.samples[z.a], b = p.samples[z.b];
      const len = Math.hypot(b.x - a.x, b.z - a.z) + 3.2;
      const midX = (a.x + b.x) / 2, midZ = (a.z + b.z) / 2;
      const ang = Math.atan2(b.x - a.x, b.z - a.z);
      const by = p.ys[z.a];
      const grp = new THREE.Group();
      grp.position.set(midX, by, midZ);
      grp.rotation.y = ang;
      // настил
      const deck = new THREE.Mesh(new THREE.BoxGeometry(p.width + 0.9, 0.25, len), woodMat);
      deck.position.y = -0.12;
      deck.castShadow = deck.receiveShadow = true;
      grp.add(deck);
      // перила
      const postG = new THREE.BoxGeometry(0.12, 0.75, 0.12);
      const railG = new THREE.BoxGeometry(0.1, 0.1, len);
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(railG, woodMat);
        rail.position.set(side * (p.width / 2 + 0.35), 0.42, 0);
        rail.castShadow = true;
        grp.add(rail);
        const nPosts = Math.max(2, Math.round(len / 1.6));
        for (let i = 0; i <= nPosts; i++) {
          const post = new THREE.Mesh(postG, woodMat);
          post.position.set(side * (p.width / 2 + 0.35), 0.1, -len / 2 + (len * i) / nPosts);
          grp.add(post);
        }
      }
      // каменные устои
      for (const end of [-1, 1]) {
        const abut = new THREE.Mesh(new THREE.BoxGeometry(p.width + 1.6, 2.6, 1.4), bridgeStoneMat);
        abut.position.set(0, -1.4, end * (len / 2 - 0.4));
        abut.castShadow = abut.receiveShadow = true;
        grp.add(abut);
      }
      scene.add(grp);
      bridges.push(grp);
    }
  }

  // --- Лес и камни (instanced) ---
  const decorColliders = [];
  const treeSpots = [];
  const rockSpots = [];
  const attempts = T.trees * 30;
  let placed = 0;
  for (let i = 0; i < attempts && placed < T.trees; i++) {
    const x = (rng() - 0.5) * size * 0.94;
    const z = (rng() - 0.5) * size * 0.94;
    const y = heightAt(x, z);
    if (y < waterLevel + 1.0 || y > snowLine - 4.5) continue;
    if (Math.hypot(x - vx, z - vz) < vr + 5) continue;
    let nearRoad = false;
    for (const p of paths) {
      if (distToPolyline(x, z, p.samples.map(s => [s.x, s.z])) < p.width / 2 + 2.6) { nearRoad = true; break; }
    }
    if (nearRoad) continue;
    if (distToPolyline(x, z, riverSmooth) < riverHalf + 2.5) continue;
    // наклон
    const hx = heightAt(x + 1, z) - heightAt(x - 1, z);
    const hz = heightAt(x, z + 1) - heightAt(x, z - 1);
    if (Math.hypot(hx, hz) > 1.7) continue;
    treeSpots.push({ x, y, z, s: 0.7 + rng() * 1.0, r: rng() * Math.PI * 2 });
    decorColliders.push({ x, z, r: 1.1 });
    placed++;
  }
  // ель: ствол +merged кроны
  const trunkG = new THREE.CylinderGeometry(0.09, 0.16, 1.3, 5);
  trunkG.translate(0, 0.65, 0);
  const cone1 = new THREE.ConeGeometry(1.05, 1.9, 7); cone1.translate(0, 1.9, 0);
  const cone2 = new THREE.ConeGeometry(0.8, 1.6, 7); cone2.translate(0, 2.9, 0);
  const cone3 = new THREE.ConeGeometry(0.5, 1.3, 7); cone3.translate(0, 3.8, 0);
  const crownG = mergeGeometries([cone1, cone2, cone3]);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5a4330', roughness: 1, flatShading: true });
  const crownMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkG, trunkMat, treeSpots.length);
  const crowns = new THREE.InstancedMesh(crownG, crownMat, treeSpots.length);
  trunks.castShadow = crowns.castShadow = true;
  const cTmp = new THREE.Color();
  treeSpots.forEach((t, i) => {
    _dummy.position.set(t.x, t.y - 0.1, t.z);
    _dummy.rotation.set(0, t.r, 0);
    _dummy.scale.setScalar(t.s);
    _dummy.updateMatrix();
    trunks.setMatrixAt(i, _dummy.matrix);
    crowns.setMatrixAt(i, _dummy.matrix);
    cTmp.setHSL(0.29 + (i % 7) * 0.006, 0.32 + (i % 5) * 0.03, 0.16 + (i % 9) * 0.012);
    crowns.setColorAt(i, cTmp);
  });
  scene.add(trunks, crowns);

  // камни
  const rockAttempts = T.rocks * 25;
  let rPlaced = 0;
  for (let i = 0; i < rockAttempts && rPlaced < T.rocks; i++) {
    const x = (rng() - 0.5) * size * 0.96;
    const z = (rng() - 0.5) * size * 0.96;
    const y = heightAt(x, z);
    if (y < waterLevel + 0.3) continue;
    if (Math.hypot(x - vx, z - vz) < vr + 3) continue;
    let nearRoad = false;
    for (const p of paths) {
      if (distToPolyline(x, z, p.samples.map(s => [s.x, s.z])) < p.width / 2 + 1.8) { nearRoad = true; break; }
    }
    if (nearRoad) continue;
    const s = 0.4 + rng() * 1.5;
    rockSpots.push({ x, y, z, s, rx: rng() * 3, ry: rng() * 3, rz: rng() * 3 });
    if (s > 0.8) decorColliders.push({ x, z, r: s * 0.8 });
    rPlaced++;
  }
  const rockG = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true });
  const rocks = new THREE.InstancedMesh(rockG, rockMat, rockSpots.length);
  rocks.castShadow = rocks.receiveShadow = true;
  rockSpots.forEach((rk, i) => {
    _dummy.position.set(rk.x, rk.y + rk.s * 0.25, rk.z);
    _dummy.rotation.set(rk.rx, rk.ry, rk.rz);
    _dummy.scale.set(rk.s, rk.s * (0.6 + (i % 4) * 0.15), rk.s);
    _dummy.updateMatrix();
    rocks.setMatrixAt(i, _dummy.matrix);
    const g = 0.42 + (i % 6) * 0.045;
    cTmp.setRGB(g, g * 0.97, g * 0.92);
    rocks.setColorAt(i, cTmp);
  });
  scene.add(rocks);

  // Небо-купол
  const skyGeo = new THREE.SphereGeometry(400, 24, 12);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color('#3e6cb0') },
      mid: { value: new THREE.Color('#9dc2dd') },
      bot: { value: new THREE.Color('#d8e4e8') },
    },
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 top, mid, bot; varying vec3 vP;
      void main(){
        float h = normalize(vP).y;
        vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.65, h)) : mix(bot, mid, smoothstep(-0.05, 0.12, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  scene.add(sky);

  scene.fog = new THREE.Fog('#c2d3e0', 70, 240);
  scene.background = null;

  function update(dt) {
    waterTex.offset.x -= dt * 0.015;
    waterTex.offset.y += dt * 0.004;
  }

  return {
    heightAt, waterLevel, snowLine, villageY,
    paths, riverSmooth, riverHalf,
    terrain, water, bridges, decorColliders,
    setRoadHighlight, clearRoadHighlight,
    update,
  };
}

import * as THREE from 'three';

// Визуальные эффекты: вспышки, трассеры, взрывы, пыль, дым.
// Задача — чтобы было видно, кто стреляет, куда пришёлся удар и чем закончился.

function radialTexture(inner, outer, size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function smokeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(200,200,200,0.8)');
  grad.addColorStop(0.6, 'rgba(160,160,160,0.35)');
  grad.addColorStop(1, 'rgba(140,140,140,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  // неровности
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 10 + Math.random() * 16;
    const x = 32 + Math.cos(a) * r, y = 32 + Math.sin(a) * r;
    const gr = g.createRadialGradient(x, y, 1, x, y, 8);
    gr.addColorStop(0, 'rgba(190,190,190,0.25)');
    gr.addColorStop(1, 'rgba(190,190,190,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.flashTex = radialTexture('rgba(255,240,180,1)', 'rgba(255,140,20,0)');
    this.smokeTex = smokeTexture();
    this.sparkTex = radialTexture('rgba(255,255,220,1)', 'rgba(255,180,60,0)');
    this.dustTex = radialTexture('rgba(190,170,140,0.7)', 'rgba(190,170,140,0)');
  }

  _add(obj, life, update) {
    this.scene.add(obj);
    this.items.push({ obj, life, maxLife: life, update });
  }

  _sprite(tex, color, blending = THREE.AdditiveBlending) {
    const mat = new THREE.SpriteMaterial({ map: tex, color, transparent: true, blending, depthWrite: false });
    return new THREE.Sprite(mat);
  }

  muzzleFlash(pos, scale = 1) {
    const s = this._sprite(this.flashTex, 0xffdd88);
    s.position.copy(pos);
    const sc = (0.9 + Math.random() * 0.5) * scale;
    s.scale.setScalar(sc);
    this._add(s, 0.08, (it, k) => {
      it.obj.material.opacity = k;
      it.obj.scale.setScalar(sc * (1 + (1 - k) * 0.7));
    });
    // Дымок от выстрела.
    const smoke = this._sprite(this.smokeTex, 0x999999, THREE.NormalBlending);
    smoke.position.copy(pos);
    smoke.scale.setScalar(0.5 * scale);
    this._add(smoke, 0.5, (it, k) => {
      it.obj.material.opacity = k * 0.5;
      it.obj.position.y += 0.01;
      it.obj.scale.setScalar(0.5 * scale * (1 + (1 - k) * 1.6));
    });
  }

  tracer(from, to) {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    if (len < 0.01) return;
    const geo = new THREE.CylinderGeometry(0.03, 0.03, len, 4, 1, true);
    geo.translate(0, len / 2, 0);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(from);
    m.lookAt(to);
    this._add(m, 0.07, (it, k) => { it.obj.material.opacity = k * 0.9; });
  }

  hitSpark(pos) {
    const s = this._sprite(this.sparkTex, 0xffcc66);
    s.position.copy(pos);
    s.scale.setScalar(0.5);
    this._add(s, 0.15, (it, k) => {
      it.obj.material.opacity = k;
      it.obj.scale.setScalar(0.5 * (1 + (1 - k)));
    });
  }

  dust(pos, scale = 1) {
    const s = this._sprite(this.dustTex, 0xbba888, THREE.NormalBlending);
    s.position.copy(pos);
    s.position.y += 0.2;
    this._add(s, 0.5, (it, k) => {
      it.obj.material.opacity = k * 0.7;
      it.obj.scale.setScalar(scale * (0.6 + (1 - k) * 1.4));
    });
  }

  explosion(pos, radius = 3) {
    // Огненный шар.
    const fire = this._sprite(this.flashTex, 0xff8830);
    fire.position.copy(pos);
    this._add(fire, 0.3, (it, k) => {
      it.obj.material.opacity = k;
      it.obj.scale.setScalar(radius * 0.8 * (1.2 - k * 0.7));
    });
    // Ударная волна — кольцо на земле.
    const ringGeo = new THREE.RingGeometry(0.8, 1, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffcc88, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.copy(pos);
    ring.position.y += 0.15;
    this._add(ring, 0.35, (it, k) => {
      it.obj.material.opacity = k * 0.8;
      it.obj.scale.setScalar(radius * (1.3 - k));
    });
    // Дым и обломки.
    for (let i = 0; i < 5; i++) {
      const smoke = this._sprite(this.smokeTex, 0x777777, THREE.NormalBlending);
      smoke.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * radius, 0.3, (Math.random() - 0.5) * radius));
      const sc = 0.8 + Math.random() * 0.8;
      this._add(smoke, 0.9 + Math.random() * 0.4, (it, k) => {
        it.obj.material.opacity = k * 0.55;
        it.obj.position.y += 0.02;
        it.obj.scale.setScalar(sc * (1 + (1 - k) * 1.5));
      });
    }
  }

  stoneImpact(pos) {
    this.dust(pos, 1.2);
    this.hitSpark(pos);
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life -= dt;
      if (it.life <= 0) {
        this.scene.remove(it.obj);
        if (it.obj.material) it.obj.material.dispose();
        if (it.obj.geometry) it.obj.geometry.dispose();
        this.items.splice(i, 1);
        continue;
      }
      it.update(it, it.life / it.maxLife);
    }
  }

  clear() {
    for (const it of this.items) {
      this.scene.remove(it.obj);
      if (it.obj.material) it.obj.material.dispose();
      if (it.obj.geometry) it.obj.geometry.dispose();
    }
    this.items.length = 0;
  }
}
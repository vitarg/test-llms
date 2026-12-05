import * as THREE from 'three';

// Камера: вид сверху под углом, панорама (WASD/средняя кнопка),
// вращение (ПКМ или Q/E), зум (колесо).

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.target = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0.85;
    this.dist = 60;
    this.minDist = 16;
    this.maxDist = 120;
    this.bounds = 70;
    this.keys = { f: 0, b: 0, l: 0, r: 0 };
    this.spin = 0;
  }

  setYawPitch(yaw, pitch) { this.yaw = yaw; this.pitch = pitch; }

  focus(x, z, dist) {
    this.target.set(x, 0, z);
    if (dist) this.dist = dist;
  }

  update(dt) {
    if (this.spin) this.yaw += this.spin * dt;
    const k = this.keys;
    const speed = this.dist * 0.85 * dt;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    let mx = 0, mz = 0;
    if (k.f) { mx += fx * speed; mz += fz * speed; }
    if (k.b) { mx -= fx * speed; mz -= fz * speed; }
    if (k.r) { mx += rx * speed; mz += rz * speed; }
    if (k.l) { mx -= rx * speed; mz -= rz * speed; }
    this.target.x = THREE.MathUtils.clamp(this.target.x + mx, -this.bounds, this.bounds);
    this.target.z = THREE.MathUtils.clamp(this.target.z + mz, -this.bounds, this.bounds);

    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * cp * this.dist,
      this.target.y + sp * this.dist + 3,
      this.target.z + Math.cos(this.yaw) * cp * this.dist
    );
    this.camera.lookAt(this.target.x, this.target.y + 2, this.target.z);
  }
}

export class Input {
  constructor(dom, rig, cb) {
    this.dom = dom;
    this.rig = rig;
    this.cb = cb; // {onLeftClick, onRightClick, onKey, onWheel}
    this._drag = null;
    this._downPos = null;

    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    dom.addEventListener('pointerdown', (e) => {
      dom.setPointerCapture(e.pointerId);
      this._downPos = { x: e.clientX, y: e.clientY, button: e.button };
      if (e.button === 1 || e.button === 2) {
        this._drag = { x: e.clientX, y: e.clientY, button: e.button };
      }
    });

    dom.addEventListener('pointermove', (e) => {
      this.cb.onPointerMove(e.clientX, e.clientY);
      if (this._drag) {
        const dx = e.clientX - this._drag.x;
        const dy = e.clientY - this._drag.y;
        this._drag.x = e.clientX; this._drag.y = e.clientY;
        if (this._drag.button === 2) {
          rig.yaw -= dx * 0.005;
          rig.pitch = THREE.MathUtils.clamp(rig.pitch + dy * 0.004, 0.35, 1.38);
        } else {
          // Средняя кнопка — панорама: «тянем» ландшафт за курсором.
          const s = rig.dist * 0.0022;
          const fx = -Math.sin(rig.yaw), fz = -Math.cos(rig.yaw);
          const rx = Math.cos(rig.yaw), rz = -Math.sin(rig.yaw);
          rig.target.x = THREE.MathUtils.clamp(rig.target.x + (-rx * dx + fx * dy) * s, -rig.bounds, rig.bounds);
          rig.target.z = THREE.MathUtils.clamp(rig.target.z + (-rz * dx + fz * dy) * s, -rig.bounds, rig.bounds);
        }
      }
    });

    dom.addEventListener('pointerup', (e) => {
      const wasDrag = this._drag;
      this._drag = null;
      if (!this._downPos) return;
      const moved = Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y);
      const button = this._downPos.button;
      this._downPos = null;
      if (moved > 6) return;
      if (button === 0) this.cb.onLeftClick(e.clientX, e.clientY);
      else if (button === 2) this.cb.onRightClick(e.clientX, e.clientY);
    });

    dom.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.cb.onWheel(e.deltaY);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const code = e.code;
      let handled = true;
      switch (code) {
        case 'KeyW': case 'ArrowUp': rig.keys.f = 1; break;
        case 'KeyS': case 'ArrowDown': rig.keys.b = 1; break;
        case 'KeyA': case 'ArrowLeft': rig.keys.l = 1; break;
        case 'KeyD': case 'ArrowRight': rig.keys.r = 1; break;
        case 'KeyQ': rig.spin = 1.6; break;
        case 'KeyE': rig.spin = -1.6; break;
        default: handled = false;
      }
      if (handled) { e.preventDefault(); return; }
      this.cb.onKey(e);
    });

    window.addEventListener('keyup', (e) => {
      switch (e.code) {
        case 'KeyW': case 'ArrowUp': rig.keys.f = 0; break;
        case 'KeyS': case 'ArrowDown': rig.keys.b = 0; break;
        case 'KeyA': case 'ArrowLeft': rig.keys.l = 0; break;
        case 'KeyD': case 'ArrowRight': rig.keys.r = 0; break;
        case 'KeyQ': if (rig.spin > 0) rig.spin = 0; break;
        case 'KeyE': if (rig.spin < 0) rig.spin = 0; break;
      }
    });
  }

  zoom(deltaY) {
    const k = Math.exp(deltaY * 0.0012);
    this.rig.dist = THREE.MathUtils.clamp(this.rig.dist * k, this.rig.minDist, this.rig.maxDist);
  }
}
import * as THREE from 'three';
import { LEVELS } from './levels.js';
import { Path } from './path.js';
import { createWorld } from './terrain.js';
import { buildAul, buildSpawnMarker, buildTower } from './models.js';
import { Effects } from './effects.js';
import { Enemy } from './enemies.js';
import { Tower, Projectile, TOWER_TYPES } from './towers.js';
import { CameraRig, Input } from './input.js';
import { UI } from './ui.js';
import { AudioEngine } from './audio.js';
import { loadSave, markCompleted, writeSave } from './save.js';

const _ray = new THREE.Raycaster();
const _mouse = new THREE.Vector2();
const _v = new THREE.Vector3();

export class Game {
  constructor(container) {
    this.save = loadSave();
    this.audio = new AudioEngine();
    this.audio.enabled = this.save.sound;
    this.soundOn = this.save.sound;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9db8d2);
    this.scene.fog = new THREE.Fog(0x9db8d2, 110, 300);

    const hemi = new THREE.HemisphereLight(0xcfe0f0, 0x5a5344, 0.85);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffe9c4, 1.7);
    sun.position.set(70, 95, 40);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -110;
    sun.shadow.camera.right = 110;
    sun.shadow.camera.top = 110;
    sun.shadow.camera.bottom = -110;
    sun.shadow.camera.far = 300;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun);
    this.scene.add(sun.target);

    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.5, 700);
    this.rig = new CameraRig(this.camera);
    this.effects = new Effects(this.scene);
    this.ui = new UI(this);

    this.input = new Input(this.renderer.domElement, this.rig, {
      onLeftClick: (x, y) => this.onLeftClick(x, y),
      onRightClick: () => this.cancelAll(),
      onWheel: (d) => this.input.zoom(d),
      onPointerMove: (x, y) => this.onPointerMove(x, y),
      onKey: (e) => this.onKey(e)
    });

    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.phase === 'wave' && !this.paused) this.togglePause();
    });

    // Состояние.
    this.money = 0;
    this.aulHp = 0;
    this.aulMaxHp = 0;
    this.waveIndex = 0;
    this.waveCount = 0;
    this.phase = 'intermission';
    this.paused = false;
    this.speed = 1;
    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.buildType = null;
    this.selectedTower = null;
    this.spawnQueue = [];
    this.waveTime = 0;
    this.waveTotal = 0;
    this.waveResolved = 0;
    this.leakByPath = {};
    this.killByType = {};

    this.clock = new THREE.Clock();
    this._uiTimer = 0;

    // Запуск: продолжаем кампанию с открытого уровня (первый запуск — уровень 1).
    this.loadLevel(Math.min(this.save.unlocked - 1, LEVELS.length - 1));
    this.renderer.setAnimationLoop(() => this.tick());
    this.ui.loading(true);
  }

  // ================= Загрузка уровня =================

  loadLevel(index) {
    this.levelIndex = index;
    const level = LEVELS[index];
    this.level = level;

    this._clearBattle();
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
    }
    this._clearGhost();
    this._clearSelRing();

    this.paths = level.paths.map((p, i) => new Path(p.waypoints, {
      startY: p.startY, endY: p.endY, seed: level.seed + i * 17
    }));
    this.world = createWorld({ ...level, paths: this.paths });
    this.scene.add(this.world.group);

    // Аул.
    this.aulGroup = buildAul(1);
    this.aulGroup.position.set(level.aul.x, level.aul.y, level.aul.z);
    this.scene.add(this.aulGroup);

    this.aulHp = level.aulHp;
    this.aulMaxHp = level.aulHp;
    this._makeAulBar();

    // Метки перевалов.
    this.spawnMarkers = this.paths.map((p, i) => {
      const m = buildSpawnMarker();
      const start = p.points[0];
      m.position.set(start.x, start.y, start.z);
      this.scene.add(m);
      // Пульсирующее кольцо — видно, откуда пойдёт волна.
      const ringGeo = new THREE.RingGeometry(1.6, 2.0, 32);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xd64533, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(start.x, start.y + 0.15, start.z);
      this.scene.add(ring);
      m.userData.ring = ring;
      return m;
    });

    // Состояние боя.
    this.money = level.money;
    this.hpMult = level.hpMult || 1;
    this.waveIndex = 0;
    this.waveCount = level.waves.length;
    this.phase = 'intermission';
    this.paused = false;
    this.speed = 1;
    this.buildType = null;
    this.selectedTower = null;
    this.spawnQueue = [];
    this.killByType = {};
    this._leakedCavalry = 0;
    this._lastLeakType = null;
    this.tut = { stage: 0, timer: 0.8, towerBuilt: false, wave1Done: false };

    // Камера: обзор карты, аул внизу кадра.
    this.rig.focus(level.aul.x, level.aul.z - 22, 88);
    this.rig.setYawPitch(0, 0.82);

    this.ui.clearToasts();
    this.ui.setLevelInfo(level);
    this.ui.hideTowerPanel();
    this.ui.renderWavePanel();
    this.ui.updateTopbar();
    this.ui.updateBuildCards();
    this.ui.setPaused(false);

    this.ui.toast(`<b>Уровень ${level.id}: ${level.name}</b><br>${level.intro}`, 9000);
  }

  _clearBattle() {
    for (const t of this.towers) t.dispose();
    this.towers = [];
    for (const e of this.enemies) if (!e.removed) e._remove();
    this.enemies = [];
    for (const p of this.projectiles) p.dispose();
    this.projectiles = [];
    this.effects.clear();
    if (this.aulBar) { this.scene.remove(this.aulBar.sprite); this.aulBar.tex.dispose(); this.aulBar = null; }
    if (this.aulGroup) { this.scene.remove(this.aulGroup); this.aulGroup = null; }
    if (this.spawnMarkers) {
      for (const m of this.spawnMarkers) {
        this.scene.remove(m);
        if (m.userData.ring) { this.scene.remove(m.userData.ring); m.userData.ring.geometry.dispose(); m.userData.ring.material.dispose(); }
      }
      this.spawnMarkers = null;
    }
  }

  _makeAulBar() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 14;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(5, 0.55, 1);
    sprite.position.set(this.level.aul.x, this.level.aul.y + 9.5, this.level.aul.z);
    this.scene.add(sprite);
    this.aulBar = { sprite, canvas: c, tex };
    this._drawAulBar();
  }

  _drawAulBar() {
    if (!this.aulBar) return;
    const g = this.aulBar.canvas.getContext('2d');
    const frac = Math.max(0, this.aulHp / this.aulMaxHp);
    g.clearRect(0, 0, 128, 14);
    g.fillStyle = 'rgba(10,8,6,0.85)';
    g.fillRect(0, 0, 128, 14);
    g.fillStyle = frac > 0.5 ? '#5fbf4a' : frac > 0.25 ? '#d9a53c' : '#d64533';
    g.fillRect(2, 2, 124 * frac, 10);
    this.aulBar.tex.needsUpdate = true;
  }

  // ================= Волны =================

  startWave() {
    if (this.phase !== 'intermission' || this.ui.modalOpen) return;
    this.audio.ensure();
    this.audio.waveHorn();
    this._wave1Started = true;
    this.phase = 'wave';
    this.waveIndex++;
    this.waveTime = 0;
    this.waveResolved = 0;
    this.leakByPath = {};
    this.spawnQueue = [];
    const wave = this.level.waves[this.waveIndex - 1];
    for (const g of wave) {
      for (let i = 0; i < g.count; i++) {
        this.spawnQueue.push({ t: g.delay + i * g.interval, type: g.type, path: g.path });
      }
    }
    this.spawnQueue.sort((a, b) => a.t - b.t);
    this.waveTotal = this.spawnQueue.length;
    this.ui.renderWavePanel();
    this.ui.updateBuildCards();
  }

  _updateWave(dt) {
    if (this.phase !== 'wave') return;
    this.waveTime += dt;
    while (this.spawnQueue.length && this.spawnQueue[0].t <= this.waveTime) {
      const s = this.spawnQueue.shift();
      const e = new Enemy(s.type, this.paths[s.path], this, s.path);
      this.enemies.push(e);
    }
    this.ui.updateWaveProgress(this.waveResolved, this.waveTotal);

    if (!this.spawnQueue.length && this.waveResolved >= this.waveTotal) {
      this._waveComplete();
    }
  }

  _waveComplete() {
    const bonus = 20 + this.waveIndex * 5;
    this.money += bonus;
    this.audio.waveDone();
    this.floaterAt(_v.set(this.level.aul.x, this.level.aul.y + 8, this.level.aul.z), `+${bonus} казна`, 'gold');

    if (this.waveIndex >= this.waveCount) {
      this._victory();
      return;
    }
    this.phase = 'intermission';
    this.ui.renderWavePanel();
    this.ui.updateBuildCards();
    this.ui.toast(`Волна ${this.waveIndex} отбита! Награда: <b>+${bonus}</b> к казне. Улучшайте башни и готовьтесь к следующей.`, 5000);
    if (this.levelIndex === 0 && this.tut.stage === 3) {
      this.tut.stage = 4;
      this.ui.toast('Хорошо. Следите за казной: башни строятся и улучшаются и прямо во время боя — только не на паузе.', 6000);
    }
  }

  onEnemyKilled(e) {
    this.money += e.def.bounty;
    this.waveResolved++;
    this.killByType[e.typeKey] = (this.killByType[e.typeKey] || 0) + 1;
    this.audio.enemyDie();
    this.effects.dust(e.pos, 1.4);
    this.floaterAt(_v.copy(e.pos).setY(e.pos.y + 2), `+${e.def.bounty}`, 'gold');
  }

  enemyReachedAul(e) {
    this.waveResolved++;
    this.leakByPath[e.pathIndex] = (this.leakByPath[e.pathIndex] || 0) + 1;
    if (e.cavalry) this._leakedCavalry = (this._leakedCavalry || 0) + 1;
    this._lastLeakType = e.typeKey;
    this.aulHp -= e.def.aulDmg;
    this._drawAulBar();
    this.audio.aulHit();
    this.ui.damageFlash();
    this.floaterAt(_v.set(this.level.aul.x, this.level.aul.y + 8, this.level.aul.z), `−${e.def.aulDmg} аул`, 'dmg');
    this.effects.explosion(_v.copy(e.pos).setY(e.pos.y + 0.5), 1.5);
    if (this.aulHp <= 0) this._defeat();
  }

  // ================= Победа / поражение =================

  _victory() {
    this.phase = 'victory';
    this.audio.victory();
    markCompleted(this.save, this.levelIndex);
    const isLast = this.levelIndex >= LEVELS.length - 1;
    const hpLeft = Math.max(0, Math.ceil(this.aulHp));
    this.ui.modal({
      title: isLast ? 'Кампания пройдена!' : `Уровень ${this.level.id} пройден!`,
      body: `<p class="good">Аул выстоял. Прочность: <b>${hpLeft}/${this.aulMaxHp}</b>. Отряды империи отброшены.</p>` +
        (isLast
          ? '<p>Горы снова спокойны. Ваша оборона выдержала все три перевала — это полная победа в кампании.</p>'
          : `<p>Дальше будет труднее: ${LEVELS[this.levelIndex + 1].intro}</p>`),
      buttons: isLast
        ? [
            { label: 'Переиграть уровень', onClick: () => this.loadLevel(this.levelIndex) },
            { label: 'К выбору уровня', onClick: () => this.showLevelSelect() }
          ]
        : [
            { label: `Уровень ${this.levelIndex + 2}: ${LEVELS[this.levelIndex + 1].name}`, primary: true, onClick: () => this.loadLevel(this.levelIndex + 1) },
            { label: 'Переиграть', onClick: () => this.loadLevel(this.levelIndex) },
            { label: 'К выбору уровня', onClick: () => this.showLevelSelect() }
          ]
    });
  }

  _defeat() {
    this.phase = 'defeat';
    this.audio.defeat();
    // Разбор: где оборона не справилась.
    let advice = '';
    const leaks = Object.entries(this.leakByPath).sort((a, b) => b[1] - a[1]);
    if (leaks.length) {
      const [pi, n] = leaks[0];
      advice += `<p class="warn">Больше всего прорвавшихся отрядов — через <b>${this.level.paths[pi].name}</b> (${n}). Усильте именно это направление.</p>`;
    }
    if (this._leakedCavalry > 0) {
      advice += '<p class="tip">Совет: конницу быстрее всего сбивают <b>каменные круши</b> — их частые броски валутся с ног. Поставьте их ближе к аулу.</p>';
    } else if (leaks.length) {
      advice += '<p class="tip">Совет: против плотного пехотного потока хорош <b>пушечный навес</b> — один выстрел задевает всю группу.</p>';
    }
    if (this.towers.length < 4) {
      advice += '<p class="tip">Совет: башен было мало. Ставьте их зигзагом вдоль дороги — так враг попадает под огонь дольше.</p>';
    } else {
      advice += '<p class="tip">Совет: улучшайте существующие башни — уровень 3 даёт почти двойной урон за меньшие деньги, чем новая башня.</p>';
    }
    this.ui.modal({
      title: 'Аул пал…',
      body: `<p>Отряды прорвались к поселению. Но партия не проиграна — карту можно переиграть сразу.</p>${advice}`,
      buttons: [
        { label: 'Переиграть уровень', primary: true, onClick: () => this.loadLevel(this.levelIndex) },
        { label: 'К выбору уровня', onClick: () => this.showLevelSelect() }
      ]
    });
  }

  showLevelSelect() {
    this.audio.click();
    let cards = '<div class="level-cards">';
    LEVELS.forEach((lv, i) => {
      const locked = i >= this.save.unlocked;
      const done = this.save.completed[i];
      cards += `<div class="level-card ${locked ? 'locked' : ''}" data-i="${i}">
        <div class="lc-num">Уровень ${lv.id}</div>
        <div class="lc-name">${lv.name}</div>
        <div class="lc-desc">${lv.sub}</div>
        <div class="lc-state ${locked ? 'lock' : 'open'}">${locked ? '🔒 закрыт' : done ? '✓ пройден' : 'открыт'}</div>
      </div>`;
    });
    cards += '</div>';
    this.ui.modal({
      title: 'Кампания «Башни гор»',
      body: `<p>Три уровня обороны горного аула. Открытые уровни сохраняются в браузере.</p>${cards}`,
      buttons: [{ label: 'Закрыть' }]
    });
    this.ui.el.modalBody.querySelectorAll('.level-card').forEach((el) => {
      el.addEventListener('click', () => {
        const i = +el.dataset.i;
        if (i < this.save.unlocked) {
          this.ui.hideModal();
          this.loadLevel(i);
        } else {
          this.audio.error();
        }
      });
    });
  }

  // ================= Строительство и выбор =================

  selectBuildType(key) {
    this.audio.ensure();
    this.audio.click();
    if (this.phase === 'victory' || this.phase === 'defeat') return;
    this.buildType = this.buildType === key ? null : key;
    this.selectTower(null);
    this._rebuildGhost();
    this.ui.updateBuildCards();
  }

  cancelAll() {
    if (this.buildType) {
      this.buildType = null;
      this._clearGhost();
      this.ui.updateBuildCards();
    } else if (this.selectedTower) {
      this.selectTower(null);
    }
  }

  _raycastTerrain(cx, cy) {
    _mouse.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    _ray.setFromCamera(_mouse, this.camera);
    const hits = _ray.intersectObject(this.world.terrain, false);
    return hits.length ? hits[0].point : null;
  }

  onPointerMove(cx, cy) {
    if (!this.buildType || !this.ghost) return;
    const p = this._raycastTerrain(cx, cy);
    if (!p) { this.ghost.group.visible = false; return; }
    this.ghost.group.visible = true;
    this._placeGhost(p);
  }

  _buildValidity(x, z) {
    const level = this.level;
    const half = (level.size || 170) / 2;
    if (Math.abs(x) > half - 8 || Math.abs(z) > half - 8) return 'Край карты';
    if (this.world.pathDistAt(x, z) < 3.6) return 'Слишком близко к дороге';
    if (this.world.riverDistAt(x, z) < 3.4) return 'Вода';
    if (Math.hypot(level.aul.x - x, level.aul.z - z) < 9.5) return 'Слишком близко к аулу';
    for (const p of this.paths) {
      const st = p.points[0];
      if (Math.hypot(st.x - x, st.z - z) < 6) return 'У перевала строить нельзя';
    }
    for (const t of this.towers) {
      if (Math.hypot(t.x - x, t.z - z) < 3.6) return 'Место занято';
    }
    const e = 1.4;
    const slope = Math.hypot(
      this.world.heightAt(x + e, z) - this.world.heightAt(x - e, z),
      this.world.heightAt(x, z + e) - this.world.heightAt(x, z - e)
    ) / (2 * e);
    if (slope > 0.85) return 'Слишком крутой склон';
    return null;
  }

  _placeGhost(p) {
    const def = TOWER_TYPES[this.buildType];
    const range = def.levels[0].range;
    const invalid = this._buildValidity(p.x, p.z);
    const affordable = this.money >= def.cost;
    const ok = !invalid && affordable;

    const y = this.world.heightAt(p.x, p.z);
    this.ghost.group.position.set(p.x, y, p.z);
    this.ghost.ring.position.set(p.x, y + 0.2, p.z);
    this.ghost.ring.scale.set(range, 1, range);
    this.ghost.ring.material.color.setHex(ok ? 0x7fd45f : 0xe05545);

    const tint = ok ? 0xffffff : 0xff7766;
    for (const m of this.ghost.mats) {
      m.color.setHex(m.userData.origColor).multiply(new THREE.Color(tint));
    }

    // Покрытие дороги: точки в радиусе башни.
    const pts = [];
    for (const path of this.paths) {
      for (const q of path.pointsInRange(p.x, p.z, range)) pts.push(q);
    }
    const n = Math.min(pts.length, this.ghost.coverageMax);
    const arr = this.ghost.coverageGeo.attributes.position.array;
    for (let i = 0; i < n; i++) {
      arr[i * 3] = pts[i].x;
      arr[i * 3 + 1] = pts[i].y + 0.35;
      arr[i * 3 + 2] = pts[i].z;
    }
    this.ghost.coverageGeo.setDrawRange(0, n);
    this.ghost.coverageGeo.attributes.position.needsUpdate = true;

    this.ghost.label.textContent = invalid
      ? `Нельзя: ${invalid}`
      : !affordable
        ? `Не хватает казны: нужно ${def.cost}`
        : `Достанет дороги: ${pts.length ? 'да' : 'нет — подвиньте ближе'}`;
    this.ghost.label.style.color = ok ? '#a9d98a' : '#ff9d8a';
  }

  _rebuildGhost() {
    this._clearGhost();
    if (!this.buildType) return;
    const def = TOWER_TYPES[this.buildType];
    const group = buildTower(this.buildType, 1);
    group.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          m.transparent = true;
          m.opacity = 0.55;
          m.depthWrite = false;
          m.userData.origColor = m.color.getHex();
        }
      }
    });
    group.visible = false;
    this.scene.add(group);

    const ringGeo = new THREE.RingGeometry(0.97, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
      color: 0x7fd45f, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false
    }));
    this.scene.add(ring);

    const coverageMax = 90;
    const coverageGeo = new THREE.BufferGeometry();
    coverageGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(coverageMax * 3), 3));
    coverageGeo.setDrawRange(0, 0);
    const coverage = new THREE.Points(coverageGeo, new THREE.PointsMaterial({
      color: 0xffd769, size: 0.55, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false
    }));
    this.scene.add(coverage);

    const label = document.createElement('div');
    label.className = 'toast';
    label.style.position = 'fixed';
    label.style.bottom = '150px';
    label.style.left = '50%';
    label.style.transform = 'translateX(-50%)';
    label.style.pointerEvents = 'none';
    label.style.zIndex = '22';
    document.body.appendChild(label);

    this.ghost = { group, ring, coverage, coverageGeo, coverageMax, mats: [], label };
    group.traverse((o) => { if (o.isMesh) { const mats = Array.isArray(o.material) ? o.material : [o.material]; this.ghost.mats.push(...mats); } });
    this._ghostDefRange = def.levels[0].range;
  }

  _clearGhost() {
    if (!this.ghost) return;
    this.scene.remove(this.ghost.group);
    this.scene.remove(this.ghost.ring);
    this.scene.remove(this.ghost.coverage);
    this.ghost.ring.geometry.dispose();
    this.ghost.ring.material.dispose();
    this.ghost.coverageGeo.dispose();
    this.ghost.coverage.material.dispose();
    this.ghost.label.remove();
    this.ghost.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => m.dispose());
      }
    });
    this.ghost = null;
  }

  _clearSelRing() {
    if (this.selRing) {
      this.scene.remove(this.selRing);
      this.selRing.geometry.dispose();
      this.selRing.material.dispose();
      this.selRing = null;
    }
  }

  onLeftClick(cx, cy) {
    this.audio.ensure();
    if (this.ui.modalOpen) return;
    if (this.paused) {
      this.ui.toast('Идёт пауза — снимите её (Пробел), чтобы строить.', 2200);
      return;
    }
    if (this.buildType) {
      const p = this._raycastTerrain(cx, cy);
      if (!p) return;
      const def = TOWER_TYPES[this.buildType];
      const invalid = this._buildValidity(p.x, p.z);
      if (invalid) {
        this.audio.error();
        this.ui.toast(`<b>Здесь нельзя:</b> ${invalid.toLowerCase()}.`, 2500);
        return;
      }
      if (this.money < def.cost) {
        this.audio.error();
        this.ui.toast('Не хватает казны. Убивайте врагов и ждите награду за волну.', 2500);
        return;
      }
      const y = this.world.heightAt(p.x, p.z);
      const tower = new Tower(this.buildType, p.x, y, p.z, this);
      this.towers.push(tower);
      this.money -= def.cost;
      this.audio.build();
      this.effects.dust(_v.set(p.x, y + 0.5, p.z), 2);
      this.ui.updateTopbar();
      this.ui.updateBuildCards();
      if (!this.tut.towerBuilt && this.levelIndex === 0) {
        this.tut.towerBuilt = true;
        this.ui.toast('Башня готова! Жёлтые точки на дороге — что она достанет. Клик по башне покажет радиус, улучшение и продажу.', 6000);
      }
      return;
    }
    // Клик по готовой башне.
    _mouse.set((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
    _ray.setFromCamera(_mouse, this.camera);
    const groups = this.towers.map((t) => t.group);
    const hits = _ray.intersectObjects(groups, true);
    if (hits.length) {
      // Группа башни пересоздаётся при улучшении, поэтому ищем владельца по списку.
      let owner = null;
      for (let o = hits[0].object; o && !owner; o = o.parent) {
        owner = this.towers.find((t) => t.group === o) || null;
      }
      if (owner) { this.selectTower(owner); return; }
    }
    this.selectTower(null);
  }

  selectTower(tower) {
    this.selectedTower = tower;
    this._clearSelRing();
    if (tower) {
      this.audio.click();
      const ringGeo = new THREE.RingGeometry(0.98, 1, 48);
      ringGeo.rotateX(-Math.PI / 2);
      this.selRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        color: 0xffd769, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false
      }));
      this.selRing.position.set(tower.x, tower.y + 0.25, tower.z);
      this.selRing.scale.set(tower.stats.range, 1, tower.stats.range);
      this.scene.add(this.selRing);
      this.ui.showTowerPanel(tower);
    } else {
      this.ui.hideTowerPanel();
    }
  }

  upgradeSelected() {
    const t = this.selectedTower;
    if (!t || !t.canUpgrade || this.paused) return;
    if (this.money < t.upgradeCost) {
      this.audio.error();
      this.ui.toast('Не хватает казны на улучшение.', 2200);
      return;
    }
    this.money -= t.upgradeCost;
    t.upgrade();
    this.audio.upgrade();
    this.effects.dust(_v.set(t.x, t.y + 1, t.z), 2.2);
    this.selRing.scale.set(t.stats.range, 1, t.stats.range);
    this.ui.showTowerPanel(t);
    this.ui.updateTopbar();
    this.ui.updateBuildCards();
  }

  sellSelected() {
    const t = this.selectedTower;
    if (!t) return;
    this.money += t.sellValue;
    this.audio.sell();
    const i = this.towers.indexOf(t);
    if (i >= 0) this.towers.splice(i, 1);
    t.dispose();
    this.selectTower(null);
    this.ui.updateTopbar();
    this.ui.updateBuildCards();
  }

  // ================= Управление =================

  onKey(e) {
    switch (e.code) {
      case 'Space':
        e.preventDefault();
        this.togglePause();
        break;
      case 'KeyF':
        this.toggleSpeed();
        break;
      case 'KeyM':
        this.toggleSound();
        break;
      case 'Digit1': this.selectBuildType('musket'); break;
      case 'Digit2': this.selectBuildType('cannon'); break;
      case 'Digit3': this.selectBuildType('stone'); break;
      case 'KeyU': this.upgradeSelected(); break;
      case 'Escape':
        if (this.ui.modalOpen) this.ui.hideModal();
        else this.cancelAll();
        break;
    }
  }

  togglePause() {
    if (this.phase === 'victory' || this.phase === 'defeat') return;
    this.paused = !this.paused;
    this.audio.click();
    this.ui.setPaused(this.paused);
    this.ui.updateTopbar();
    this.ui.refreshTowerPanelButtons();
  }

  toggleSpeed() {
    this.speed = this.speed === 1 ? 2 : 1;
    this.audio.click();
    this.ui.updateTopbar();
  }

  toggleSound() {
    this.soundOn = !this.soundOn;
    this.audio.ensure();
    this.audio.setEnabled(this.soundOn);
    this.save.sound = this.soundOn;
    writeSave(this.save);
    this.ui.updateTopbar();
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // ================= Утилиты =================

  nearestPathPoint(x, z) {
    let best = null, bd = 1e9;
    for (const p of this.paths) {
      const n = p.nearest(x, z, 50);
      if (n && n.dist < bd) { bd = n.dist; best = p.points[n.idx]; }
    }
    return best;
  }

  spawnProjectile(spec) {
    this.projectiles.push(new Projectile(spec, this));
  }

  floaterAt(worldPos, text, cls) {
    _v.copy(worldPos).project(this.camera);
    if (_v.z > 1) return;
    const x = (_v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-_v.y * 0.5 + 0.5) * window.innerHeight;
    this.ui.floater(x, y, text, cls);
  }

  // ================= Цикл =================

  tick() {
    const raw = Math.min(this.clock.getDelta(), 0.05);
    const active = !this.paused && !this.ui.modalOpen;
    const dt = active ? raw * this.speed : 0;

    this.rig.update(raw);

    if (dt > 0) {
      this.world.update(dt);
      this._updateWave(dt);

      for (const e of this.enemies) e.update(dt);
      if (this.enemies.some((e) => e.removed)) {
        this.enemies = this.enemies.filter((e) => !e.removed);
      }

      for (const t of this.towers) t.update(dt);

      for (const p of this.projectiles) p.update(dt);
      if (this.projectiles.some((p) => p.done)) {
        this.projectiles = this.projectiles.filter((p) => {
          if (p.done) { p.dispose(); return false; }
          return true;
        });
      }

      this.effects.update(dt);
      this._updateMarkers(raw);
      this._updateTutorial(dt);

      // Копыта для звука: сколько кавалерии сейчас в пути.
      let cav = 0;
      for (const e of this.enemies) if (e.cavalry && !e.dying) cav++;
      this.audio.update(raw, { cavalryNear: cav });
    }

    this._uiTimer -= raw;
    if (this._uiTimer <= 0) {
      this._uiTimer = 0.2;
      this.ui.updateTopbar();
      this.ui.updateBuildCards();
      this.ui.refreshTowerPanelButtons();
    }

    this.renderer.render(this.scene, this.camera);
  }

  _updateMarkers(t) {
    if (!this.spawnMarkers) return;
    const nextWave = this.phase === 'intermission' && this.waveIndex < this.waveCount
      ? this.level.waves[this.waveIndex]
      : null;
    const activePaths = new Set(nextWave ? nextWave.map((g) => g.path) : []);
    this.spawnMarkers.forEach((m, i) => {
      const active = activePaths.has(i);
      const ring = m.userData.ring;
      if (active) {
        const k = (Math.sin(t * 3 + i) + 1) / 2;
        ring.scale.setScalar(1 + k * 0.5);
        ring.material.opacity = 0.35 + k * 0.4;
      } else {
        ring.scale.setScalar(1);
        ring.material.opacity = 0.25;
      }
      if (m.userData.cloth) m.userData.cloth.rotation.y = Math.sin(t * 2.5 + i * 2) * 0.3;
    });
  }

  _updateTutorial(dt) {
    if (this.levelIndex !== 0 || this.save.completed[0]) return;
    const tut = this.tut;
    tut.timer -= dt;
    if (tut.timer > 0) return;
    switch (tut.stage) {
      case 0:
        tut.stage = 1; tut.timer = 7;
        this.ui.toast('Добро пожаловать в горы. Осмотритесь: <b>колесо</b> — зум, <b>ПКМ</b> — поворот, <b>WASD</b> — камера. Красные знамёна — перевалы, откуда пойдут враги.', 7000);
        break;
      case 1:
        tut.stage = 2; tut.timer = 8;
        this.ui.toast('Внизу — ваш аул: каменные башни и дома, это и есть защита. Выберите башню на панели внизу (или клавиши <b>1–3</b>) и кликните по свободному месту у дороги.', 8000);
        break;
      case 2:
        if (tut.towerBuilt) { tut.stage = 3; tut.timer = 0; }
        else tut.timer = 5;
        break;
      case 3:
        tut.stage = 4; tut.timer = 0;
        this.ui.toast('Атаман, оборона готова? Жмите <b>«Начать волну»</b> на панели справа — отряды пойдут, только когда вы сами этого захотите.', 7000);
        break;
    }
  }
}

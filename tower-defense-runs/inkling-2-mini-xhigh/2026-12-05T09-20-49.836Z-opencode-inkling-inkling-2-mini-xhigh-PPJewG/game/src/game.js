import * as THREE from 'three';
import { LevelTerrain } from './terrain.js';
import { LEVELS, TOWER_TYPES, REWARD_PER_WAVE, towerStats, towerLevelLabel } from './levels.js';
import { Enemy, Tower, Projectile, ParticleSystem } from './entities.js';
import { createVillage, createBird } from './models.js';
import { SoundEngine } from './audio.js';
import { UI, saveGame, loadSave } from './ui.js';

const WORLD_MIN_Z = -30;
const WORLD_MAX_Z = 24;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9cb4c4);
    this.scene.fog = new THREE.Fog(0x9cb4c4, 52, 105);

    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 260);
    this.camTarget = new THREE.Vector3(0, 2, 4);
    this.camDist = 36;
    this.camAzimuth = 0;
    this.camElev = 0.93;

    this.lights = this.buildLights();

    this.ui = new UI();
    this.ui.init();
    this.sound = new SoundEngine();
    this.particles = null;

    this.clock = new THREE.Clock();
    this.birds = [];
    this.levelIndex = 0;
    this.level = null;
    this.terrain = null;
    this.village = null;
    this.enemies = [];
    this.towers = [];
    this.projectiles = [];
    this.waveMarkers = [];
    this.coverageMeshes = [];
    this.decorNests = [];

    this.funds = 0;
    this.hp = 100;
    this.hpMax = 100;
    this.waveIndex = 0;
    this.spawnQueue = [];
    this.waveTime = 0;
    this.waveActive = false;
    this.levelDone = false;
    this.defeat = false;
    this.paused = false;
    this.placementType = null;
    this.selectedTower = null;
    this.ghost = null;
    this.ghostRing = null;
    this.ghostValid = false;
    this.ghostPos = new THREE.Vector3();
    this.lastGhostShown = null;

    this.stats = { kills: 0, reward: 0, towerDmg: {} };
    this.breached = {}; // per path index: сколько дошло
    this.hintStep = 0;

    this.setupInput();
    this.setupUI();
    this.buildTitle();

    this.renderer.setAnimationLoop(() => this.tick());
  }

  buildLights() {
    const hemi = new THREE.HemisphereLight(0xcfe0ee, 0x46523a, 0.9);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0d0, 1.9);
    sun.position.set(26, 34, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 110;
    sun.shadow.camera.left = -34; sun.shadow.camera.right = 34;
    sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this.scene.add(sun.target);
    return { hemi, sun };
  }

  // ═══════════ UI wiring ═══════════
  setupUI() {
    this.ui.on('start', () => { this.sound.ensure(); this.sound.resume(); this.startCampaign(0); });
    this.ui.on('continue', () => { this.sound.ensure(); this.sound.resume(); this.continueCampaign(); });
    this.ui.on('levels', () => this.ui.showLevels());
    this.ui.on('levelsBack', () => this.ui.showTitle());
    this.ui.on('selectLevel', (i) => this.startLevelAt(i));
    this.ui.on('togglePause', () => this.togglePause());
    this.ui.on('toggleSound', () => this.toggleSound());
    this.ui.on('menu', () => { this.paused = false; this.ui.paused = false; this.ui.showLevels(); this.ui.refreshLevelsScreen(); });
    this.ui.on('toggleSound2', () => {});
    this.ui.on('selectTower', (id) => this.selectConstruction(id));
    this.ui.on('startWave', () => this.startWave());
    this.ui.on('upgrade', (tower) => this.upgradeTower(tower));
    this.ui.on('sell', (tower) => this.sellTower(tower));
    this.ui.on('resume', () => this.togglePause());
    this.ui.on('menu', () => { this.paused = false; this.ui.showLevels(); this.ui.refreshLevelsScreen(); });
    this.ui.on('retry', () => this.retryLevel());
    this.ui.on('nextLevel', () => this.nextLevel());
    this.ui.on('finishCampaign', () => { this.ui.showTitle(); this.ui.refreshTitle(); });
    this.ui.on('hideHint', () => { this.hintStep = -1; this.ui.setHint(null); });
  }

  buildTitle() {
    this.ui.refreshTitle();
    this.ui.showTitle();
  }

  // ═══════════ кампания ═══════════
  continueCampaign() {
    const save = loadSave();
    const idx = Math.min(save.unlocked - 1, LEVELS.length - 1);
    this.startLevelAt(idx);
  }
  startCampaign(levelIndex) {
    this.startLevelAt(levelIndex);
  }
  startLevelAt(i) {
    this.levelIndex = i;
    this.loadLevel(i);
    this.ui.showGame();
    this.ui.refreshTitle();
  }
  retryLevel() { this.loadLevel(this.levelIndex); this.ui.showGame(); }
  nextLevel() {
    if (this.levelIndex + 1 < LEVELS.length) {
      this.levelIndex++;
      this.loadLevel(this.levelIndex);
      this.ui.showGame();
    } else {
      this.ui.showTitle(); this.ui.refreshTitle();
    }
  }

  // ═══════════ загрузка уровня ═══════════
  loadLevel(i) {
    // удаляем старый мир
    for (const obj of [...this.enemies]) obj.removeFrom(this.scene);
    for (const t of this.towers) this.scene.remove(t.mesh);
    for (const w of this.waveMarkers) this.scene.remove(w);
    for (const c of this.coverageMeshes) this.scene.remove(c);
    this.projectiles.forEach(p => this.scene.remove(p.mesh));
    this.enemies = []; this.towers = []; this.projectiles = []; this.waveMarkers = []; this.coverageMeshes = [];
    this.particles = new ParticleSystem(this.scene);
    if (this.levelRoot) this.scene.remove(this.levelRoot);
    this.levelRoot = new THREE.Group();
    this.scene.add(this.levelRoot);
    this.level = LEVELS[i];
    this.terrain = new LevelTerrain(this.level);
    const world = this.terrain.buildWorld();
    this.levelRoot.add(world);
    this.groundMesh = world.children.find(c => c.geometry?.attributes?.color) ?? world.children[0];

    // поселение
    this.village = createVillage(this.level.seed);
    const [vx, vz] = this.level.villagePos;
    this.village.position.set(vx, 0, vz);
    const villageY = this.terrain.heightAt(vx, vz);
    this.village.position.y = villageY;
    this.levelRoot.add(this.village);

    // птицы
    this.birds = [];
    for (let b = 0; b < 4; b++) {
      const bird = createBird(b + 1);
      bird.position.set((Math.random() - 0.5) * 50, 14 + Math.random() * 5, (Math.random() - 0.5) * 50);
      this.scene.add(bird);
      this.birds.push(bird);
    }

    // состояние
    this.funds = this.level.funds;
    this.hp = this.level.hp;
    this.hpMax = this.level.hp;
    this.waveIndex = 0;
    this.spawnQueue = [];
    this.waveTime = 0;
    this.waveActive = false;
    this.levelDone = false;
    this.defeat = false;
    this.paused = false;
    this.placementType = null;
    this.selectedTower = null;
    this.stats = { kills: 0, reward: 0, towerDmg: {} };
    this.breached = {};
    this.hintStep = -1;
    this.introShown = false;

    this.camera.position.set(0, 30, 38);
    this.camAzimuth = 0;
    this.camDist = 38;
    this.camTarget.set(vx * 0.5, 2, 2);
    this.updateCoverageBuilds();
    this.updateWaveMarkers();
    this.showLevelIntroHint();
    this.refreshUI();
  }

  showLevelIntroHint() {
    const save = loadSave();
    if (this.levelIndex === 0 && !save.seenIntro) {
      this.hintStep = 0;
      this.ui.setHint({ label: 'Шаг 1 · Карта', text: 'Горное поселение — в южной части карты. Дорога тянется с севера — враги придут именно туда. Рассмотрите карту: колесо мыши — масштаб, ПКМ — поворот, WASD — движение.' });
    } else if (this.levelIndex === 1) {
      this.hintStep = 0;
      this.ui.setHint({ label: 'Новое · Конница и брод', text: 'Две дороги сходятся к броду через реку. Конница быстрая — в тёмной тесной дороге без пушки она пройдёт строй. Разумнее держать пушки у бродя.' });
    } else if (this.levelIndex === 2) {
      this.hintStep = 0;
      this.ui.setHint({ label: 'Новое · Два ущелья', text: 'Две дороги сходятся на одно кольцо. Не игнорируйте южный склон — силы воды и тени не дадут заработать на одной стороне. Не используйте старые тактики сюда — переосмыслите.' });
    }
  }

  // ═══════════ ввод ═══════════
  setupInput() {
    this.input = {
      pointers: new Map(),
      dragMode: null,
      downPos: { x: 0, y: 0 },
      dragStart: { x: 0, y: 0 },
      panStart: null,
      keys: new Set(),
    };
    const c = this.canvas;
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('pointerdown', e => {
      this.sound.ensure(); this.sound.resume();
      if (e.button === 0 || e.button === 1 || e.button === 2) {
        this.input.pointers.set(e.pointerId, e.button);
        this.input.downPos = { x: e.clientX, y: e.clientY };
        this.input.dragStart = { x: e.clientX, y: e.clientY };
        this.input.panStart = { x: this.camTarget.x, z: this.camTarget.z };
        this.input.rotating = false;
        this.input.panning = false;
        c.setPointerCapture(e.pointerId);
      }
      if (e.button === 2 || e.button === 1) this.input.rotating = true;
    });
    c.addEventListener('pointermove', e => {
      this.updateGhostFromPointer(e);
      const id = e.pointerId;
      if (!this.input.pointers.has(id)) return;
      const button = this.input.pointers.get(id);
      const dx = e.clientX - this.input.downPos.x;
      const dy = e.clientY - this.input.downPos.y;
      if (this.input.rotating && (button === 2 || button === 1)) {
        this.input.rotating = true;
        this.camAzimuth -= dx * 0.006;
        this.input.downPos = { x: e.clientX, y: e.clientY };
        this.input.panStart = null;
      } else if (button === 0) {
        if (!this.input.panning && Math.hypot(dx, dy) > 7) this.input.panning = true;
        if (this.input.panning && this.input.panStart) {
          const panX = (dx) * this.camDist * 0.0011;
          const panZ = (dy) * this.camDist * 0.0011;
          const az = this.camAzimuth;
          const right = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
          const forward = new THREE.Vector3(-Math.sin(az), 0, -Math.cos(az));
          this.camTarget.x = this.input.panStart.x - right.x * panX + forward.x * panZ;
          this.camTarget.z = this.input.panStart.z - right.z * panX + forward.z * panZ;
          this.camTarget.x = THREE.MathUtils.clamp(this.camTarget.x, -27, 27);
          this.camTarget.z = THREE.MathUtils.clamp(this.camTarget.z, -30, 23);
        }
      }
    });
    c.addEventListener('pointerup', e => {
      // клик без перетаскивания: выбор/установка
      const wasPanning = this.input.panning;
      const wasRotating = this.input.rotating;
      const wasDrag = Math.hypot(e.clientX - this.input.dragStart.x, e.clientY - this.input.dragStart.y) > 7;
      this.input.pointers.delete(e.pointerId);
      this.input.rotating = false;
      this.input.panning = false;
      if (e.button === 2 || e.button === 1) return;
      if (wasDrag || wasPanning || wasRotating) return;
      this.handleClick(e);
    });
    c.addEventListener('wheel', e => {
      e.preventDefault();
      this.camDist = THREE.MathUtils.clamp(this.camDist * (1 + e.deltaY * 0.0011), 13, 46);
    }, { passive: false });

    window.addEventListener('keydown', e => {
      if (e.repeat) return;
      this.input.keys.add(e.code);
      if (e.code === 'Space') { e.preventDefault(); this.togglePause(); }
      else if (e.code === 'Escape') { this.cancelPlacement(); this.deselectTower(); }
      else if (e.code === 'Digit1') this.selectConstruction('sentry');
      else if (e.code === 'Digit2') this.selectConstruction('artillery');
      else if (e.code === 'Digit3') this.selectConstruction('repeating');
      else if (e.code === 'KeyF' || e.code === 'Enter') this.startWave();
      else if (e.code === 'KeyQ') this.camAzimuth += 0.28;
      else if (e.code === 'KeyE') this.camAzimuth -= 0.28;
    });
    window.addEventListener('keyup', e => this.input.keys.delete(e.code));
    window.addEventListener('resize', () => this.onResize());
  }

  onResize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  cancelPlacement() { this.placementType = null; if (this.ghost) { this.scene.remove(this.ghost); this.ghost = null; } this.updateCoverageBuilds(true); this.ui.setPalette(null, this.funds); this.updateHUD(); }
  deselectTower() { this.selectedTower = null; if (this.ghostRing) this.scene.remove(this.ghostRing), this.ghostRing = null; this.ui.hideSelection(); this.ui.setPalette(this.placementType, this.funds); this.refreshSelectionPanel(); }

  // панель параметров выбранного объекта
  refreshSelectionPanel() {
    if (this.selectedTower) {
      const t = this.selectedTower;
      const def = TOWER_TYPES[t.type];
      const nextUpg = t.level < def.upgrades.length ? { ...def.upgrades[t.level] } : null;
      this.ui.setSelectionPanel(t, nextUpg, this.funds);
    } else {
      this.ui.hideSelection();
    }
  }

  // ═══════════ строительство ═══════════
  selectConstruction(id) {
    if (this.paused) { this.ui.toast('Снимите паузу, чтобы строить'); return; }
    if (this.levelDone || this.defeat) return;
    const def = TOWER_TYPES[id];
    if (!def) return;
    if (this.funds < def.cost) { this.ui.toast('Недостаточно денег'); return; }
    this.placementType = id;
    this.selectedTower = null;
    this.ui.hideSelection();
    this.ui.setPalette(id, this.funds);
    this.showLevelHintOnce();
    this.deselectGhost();
    this.rebuildGhost();
  }

  deselectGhost() {
    if (this.ghost) { this.scene.remove(this.ghost); this.ghost = null; }
    if (this.ghostRing) { this.scene.remove(this.ghostRing); this.ghostRing = null; }
    this.updateCoverageBuilds(true);
  }

  rebuildGhost() {
    if (!this.placementType) return;
    const def = TOWER_TYPES[this.placementType];
    const s = towerStats(this.placementType, 0);
    const ghost = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 2.4, 10), new THREE.MeshStandardMaterial({ color: 0x7fd98f, transparent: true, opacity: 0.5, roughness: 0.9, depthWrite: false }));
    base.position.y = 1.2;
    ghost.add(base);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.9, 6), new THREE.MeshStandardMaterial({ color: 0x7fd98f, transparent: true, opacity: 0.5, depthWrite: false }));
    spike.position.y = 2.8;
    ghost.add(spike);
    this.ghost = ghost;
    this.scene.add(ghost);
    this.ghostRing = new THREE.Mesh(new THREE.RingGeometry(s.range - 0.14, s.range, 48), new THREE.MeshBasicMaterial({ color: 0x6fe08a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    this.ghostRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.ghostRing);
    this.updateCoverageBuilds();
  }

  updateGhostFromPointer(e) {
    if (!this.placementType) return;
    if (!this._lastPointer || this._lastPointer.id !== e.pointerId) this._lastPointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
    const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    this.raycaster = this.raycaster || new THREE.Raycaster();
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.groundMesh, false)[0];
    if (!hit) { this.ghostVisible = false; if (this.ghost) this.ghost.visible = false; if (this.ghostRing) this.ghostRing.visible = false; this.updateCoverageBuilds(true); return; }
    this.ghostVisible = true;
    const p = hit.point;
    this.ghostPos.set(p.x, 0, p.z);
    const y = this.terrain.heightAt(p.x, p.z);
    this.ghostPos.set(p.x, y, p.z);
    const validity = this.canPlace(p.x, p.z);
    this.ghostValid = validity.ok;
    if (this.ghost && this.ghost.visible !== true) this.ghost.visible = true;
    if (this.ghostRing && this.ghostRing.visible !== true) this.ghostRing.visible = true;
    this.ghost.position.set(p.x, y, p.z);
    this.ghostRing.position.set(p.x, y + 0.18, p.z);
    const color = this.ghostValid ? 0x6fe08a : 0xff6a55;
    this.ghost.children.forEach(c => c.material.color.setHex(color));
    this.ghostRing.material.color.setHex(color);
    this.updateCoverageBuilds();
  }

  canPlace(x, z) {
    // радиус поселения
    const [vx, vz] = this.level.villagePos;
    const dv = Math.hypot(x - vx, z - vz);
    if (dv < this.level.villageRadius + 1.6) return { ok: false, reason: 'Слишком близко к поселению' };
    // канава дороги
    for (const path of this.terrain.roads) {
      if (path.closest(x, z).dist < 2.7) return { ok: false, reason: 'Строить вдоль дороги нельзя' };
    }
    // река
    if (this.terrain.river.closest(x, z).dist < 2.6) return { ok: false, reason: 'Слишком близко к реке' };
    const h = this.terrain.heightAt(x, z);
    if (h < 0.85) return { ok: false, reason: 'Слишком низко (река)' };
    if (h > 6.1) return { ok: false, reason: 'Слишком высоко — крутые склоны' };
    // наклон
    const s = 0.85;
    const slope = Math.max(
      Math.abs(this.terrain.heightAt(x + s, z) - h), Math.abs(this.terrain.heightAt(x - s, z) - h),
      Math.abs(this.terrain.heightAt(x, z + s) - h), Math.abs(this.terrain.heightAt(x, z - s) - h)
    );
    if (slope > 2.1) return { ok: false, reason: 'Слишком крутой склон' };
    // рядом со башней
    for (const t of this.towers) {
      if (Math.hypot(x - t.x, z - t.z) < 2.5) return { ok: false, reason: 'Башня слишком близко' };
    }
    return { ok: true };
  }

  handleClick(e) {
    if (this.paused || this.levelDone || this.defeat) return;
    if (this.placementType) {
      const validity = this.canPlace(this.ghostPos.x, this.ghostPos.z);
      if (!validity.ok) { this.ui.toast(validity.reason); return; }
      this.placeTower(this.ghostPos.x, this.ghostPos.z);
      return;
    }
    // выбор башни
    const hit = this.raycastTowers(e);
    if (hit) {
      this.selectedTower = hit;
      this.ui.hideSelection();
      this.refreshSelectionPanel();
      this.sound.click();
      return;
    }
    this.deselectTower();
  }

  raycastTowers(e) {
    const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    this.raycaster = this.raycaster || new THREE.Raycaster();
    this.raycaster.setFromCamera(ndc, this.camera);
    const meshes = [];
    for (const t of this.towers) meshes.push(t.mesh);
    const hits = this.raycaster.intersectObjects(meshes, true);
    if (!hits.length) return null;
    // найдем башню по родителю
    let target = hits[0].object;
    while (target) {
      const t = this.towers.find(tw => tw.mesh === target);
      if (t) return t;
      target = target.parent;
    }
    return null;
  }

  placeTower(x, z) {
    const def = TOWER_TYPES[this.placementType];
    if (this.funds < def.cost) { this.ui.toast('Недостаточно денег'); return; }
    this.funds -= def.cost;
    const tower = new Tower({ game: this, type: this.placementType, x, z, terrain: this.terrain, scene: this.scene, level: 0 });
    tower.totalSpent = def.cost;
    this.towers.push(tower);
    this.stats.towerDmg[this.placementType] = 0;
    this.sound.build();
    this.ui.toast(`+1 ${def.name}`);
    this.ui.setFunds(this.funds);
    this.ui.setPalette(this.placementType, this.funds);
    this.deselectGhost();
    if (this.placementType) this.rebuildGhost();
    this.showLevelHintOnce();
    this.ui.setPalette(this.placementType, this.funds);
    this.refreshSelectionPanel();
    // не стартуем волну автоматически
  }

  upgradeTower(tower) {
    if (this.paused) { this.ui.toast('Снимите паузу'); return; }
    const def = TOWER_TYPES[tower.type];
    const next = def.upgrades[tower.level];
    if (!next) return;
    if (this.funds < next.price) { this.ui.toast('Недостаточно денег'); return; }
    this.funds -= next.price;
    tower.totalSpent += next.price;
    tower.level++;
    tower.replaceMesh(tower.level);
    tower.applyLevel();
    this.sound.clink();
    this.ui.toast(`Башня усилена: ур. ${tower.level + 1}`);
    this.ui.setFunds(this.funds);
    this.ui.setPalette(this.placementType, this.funds);
    this.refreshSelectionPanel();
  }

  sellTower(tower) {
    if (this.paused) { this.ui.toast('Снимите паузу'); return; }
    const refund = Math.round(tower.totalSpent * 0.5);
    this.funds += refund;
    this.scene.remove(tower.mesh);
    this.towers = this.towers.filter(t => t !== tower);
    this.selectedTower = null;
    this.sound.click();
    this.ui.toast(`+${refund} — башня снесена`);
    this.ui.setFunds(this.funds);
    this.ui.setPalette(this.placementType, this.funds);
    this.ui.hideSelection();
  }

  // ═══════════ волны ═══════════
  startWave() {
    if (this.levelDone || this.defeat) return;
    if (this.waveActive) return;
    if (this.waveIndex >= this.level.waves.length) return;
    this.sound.ensure(); this.sound.resume();
    this.sound.horn();
    const wave = this.level.waves[this.waveIndex];
    this.spawnQueue = [];
    for (const grp of wave) {
      const interval = grp.type === 'cavalry' ? 1.35 : 0.62;
      for (let i = 0; i < grp.count; i++) {
        this.spawnQueue.push({
          at: (grp.delay ?? 0) + i * interval,
          type: grp.type,
          pathIndex: grp.path,
        });
      }
    }
    this.spawnQueue.sort((a, b) => a.at - b.at);
    this.waveTime = 0;
    this.waveActive = true;
    this.ui.setWavePanel(this.wavePanelState(true));
    this.showWaveHintOnce();
  }

  wavePanelState(running) {
    const running_ = running || this.waveActive;
    const wave = this.level.waves[this.waveIndex];
    const entries = [...new Set(wave.map(g => g.path))];
    return {
      waveIndex: this.waveIndex,
      totalWaves: this.level.waves.length,
      running: running_,
      afterLast: this.waveIndex >= this.level.waves.length - 1 && !running_,
      preview: {
        groups: wave.map(g => ({ type: g.type, count: g.count })),
        entries,
      },
    };
  }

  onCannonFire(from, to, damage, splash, cavMul) {
    const speed = 14;
    const dist = from.distanceTo(to);
    const duration = Math.max(0.35, dist / speed);
    const proj = new Projectile({ from, to, duration, damage, splash, cavMul, ownerType: 'artillery', scene: this.scene, game: this });
    this.projectiles.push(proj);
    this.sound.shot('cannon');
    // дым после выстрела
    this.particles?.puff(from.clone().add(new THREE.Vector3(0, 0.5, 0)), 0.9);
  }

  onCannonLand(pos, damage, splash, cavMul) {
    // взрыв
    this.sound.shot('boom');
    this.particles?.flash(pos.clone().add(new THREE.Vector3(0, 0.7, 0)), 1.6);
    this.particles?.puff(pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 1.4, 0.9);
    // урон по кругу
    for (const e of [...this.enemies]) {
      if (e.dead) continue;
      const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z);
      if (d <= splash + 0.6) {
        const falloff = d <= splash * 0.45 ? 1 : Math.max(0.4, 1 - (d - splash * 0.45) / (splash * 1.35));
        const dmg = damage * (e.type === 'cavalry' ? cavMul : 1) * falloff;
        this.damageEnemy(e, dmg, 'artillery');
      }
    }
    this.shakeT = Math.min(0.22, (this.shakeT ?? 0) + 0.16);
  }

  onHit({ target, damage, muzzlePos, type }) {
    const pos = muzzlePos.clone();
    this.tracer(pos, target.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), type === 'repeating' ? 0xfff0c0 : 0xffe9a8);
    this.sound.shot(type === 'repeating' ? 'repeat' : 'rifle');
    if (Math.random() < 0.35) this.particles?.puff(pos.clone().add(new THREE.Vector3(0, 0.35, 0)), 0.5);
    this.damageEnemy(target, damage, type);
  }

  tracer(from, to, color) {
    const len = from.distanceTo(to);
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, len)]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 }));
    line.position.copy(from);
    const dir = to.clone().sub(from);
    line.lookAt(to);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.07 });
  }
  tracers = [];

  damageEnemy(e, amount, source) {
    if (e.dead) return;
    this.stats.towerDmg[source] = (this.stats.towerDmg[source] ?? 0) + amount;
    e.takeDamage(amount);
    this.sound.hit();
    if (e.dead) {
      const reward = e.reward;
      this.funds += reward;
      this.stats.kills++;
      this.stats.reward += reward;
      this.particles?.text(e.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), `+${reward}`, '#e8d391');
      this.ui.setFunds(this.funds);
      this.ui.setPalette(this.placementType, this.funds);
      this.refreshSelectionPanel();
    }
  }

  // ═══════════ прогон ═══════════
  tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = performance.now();

    // обработка клавиш-буферов
    if (this.input && this.input.keys.has('KeyW')) this.camTarget.z -= dt * 12;
    if (this.input && this.input.keys.has('ArrowUp')) this.camTarget.z -= dt * 12;
    if (this.input && this.input.keys.has('KeyS')) this.camTarget.z += dt * 12;
    if (this.input && this.input.keys.has('ArrowDown')) this.camTarget.z += dt * 12;
    if (this.input && this.input.keys.has('KeyA')) this.camTarget.x -= dt * 12;
    if (this.input && this.input.keys.has('ArrowLeft')) this.camTarget.x -= dt * 12;
    if (this.input && this.input.keys.has('KeyD')) this.camTarget.x += dt * 12;
    if (this.input && this.input.keys.has('ArrowRight')) this.camTarget.x += dt * 12;
    this.camTarget.x = THREE.MathUtils.clamp(this.camTarget.x, -27, 27);
    this.camTarget.z = THREE.MathUtils.clamp(this.camTarget.z, -30, 23);

    const gameRunning = !this.paused && !this.defeat && !this.levelDone;

    if (gameRunning) {
      this.waveTime += dt;
      this.updateWave(dt);
      this.updateEnemies(dt);
      this.updateTowers(dt);
      this.updateProjectiles(dt);
    }
    this.updateCamera(dt);
    this.updateGhost(dt);
    this.updateBirds(dt, t);
    this.updateWaveMarkers(dt, t);
    this.updateTraces(dt);
    if (this.particles) this.particles.update(dt);
    this.updateWaterAndSky(t);
    this.updateIndicators(t);

    this.renderer.render(this.scene, this.camera);
    this.updateHUD();
  }

  updateCamera(dt) {
    const elev = this.camElev;
    const az = this.camAzimuth;
    const dist = this.camDist;
    const offset = new THREE.Vector3(
      Math.sin(az) * Math.cos(elev) * dist,
      Math.sin(elev) * dist,
      Math.cos(az) * Math.cos(elev) * dist
    );
    const target = this.camTarget.clone();
    target.y = THREE.MathUtils.clamp(this.terrain ? this.terrain.heightAt(target.x, target.z) + 1.5 : 2, 1.2, 7);
    // лёгкое замедление
    this.camera.position.lerp(target.clone().add(offset), 1 - Math.pow(0.0001, dt));
    this.camera.lookAt(target);
    // тряска при взрыве
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const s = this.shakeT * 0.6;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
    }
  }

  updateWave(dt) {
    // испускание врагов
    while (this.spawnQueue.length && this.spawnQueue[0].at <= this.waveTime) {
      const item = this.spawnQueue.shift();
      this.spawnEnemy(item);
    }
    if (this.spawnQueue.length === 0 && this.enemies.length === 0) {
      if (this.waveActive) {
        this.waveActive = false;
        const last = this.waveIndex >= this.level.waves.length - 1;
        if (!last) {
          this.funds += REWARD_PER_WAVE;
          this.ui.toast(`Волна завершена · +${REWARD_PER_WAVE} унц.`);
          this.sound.chime();
        }
        this.waveIndex++;
        if (this.defeat) return;
        this.updateWaveMarkers();
        this.ui.setWavePanel(this.wavePanelState(false));
        if (last && !this.levelDone) this.victory();
      }
    }
  }

  victory() {
    if (this.levelDone) return;
    this.levelDone = true;
    this.sound.victory();
    const hpPct = Math.round((this.hp / this.hpMax) * 100);
    saveProgress(this.levelIndex, hpPct);
    this.ui.victoryOverlay({
      levelIndex: this.levelIndex,
      hpPct, kills: this.stats.kills, wavesCleared: this.level.waves.length, totalWaves: this.level.waves.length,
    });
  }

  defeatNow() {
    if (this.defeat) return;
    this.defeat = true;
    this.paused = false;
    this.sound.defeat();
    this.ui.setPalette(null, this.funds);
    this.ui.setWavePanel({ ...this.wavePanelState(false), running: false });
    const breaches = Object.entries(this.breached).filter(([, v]) => v > 0);
    const totalBreached = Object.values(this.breached).reduce((a, b) => a + b, 0);
    const parts = [];
    const waveNum = this.waveIndex + 1;
    if (breaches.length) {
      for (const [pathIdx, count] of breaches) {
        const pathName = this.level.paths.length > 1 ? ` (вход ${Number(pathIdx) + 1})` : '';
        parts.push({ ttl: `Прорыв: ${pathName || 'единственная дорога'}`, text: `${count} отряд${count === 1 ? '' : count < 5 ? 'а' : 'ов'} прошли к поселению. Их ждали башни, но оборона просела.` });
      }
    } else if (this.stats.kills < 5) {
      parts.push({ ttl: 'Слабая оборона', text: 'Башни мало или поздно построены. Напишите сильнейшую оборону: хотя бы 3 башни в ряд.' });
    }
    if (!this.towers.some(t => t.type === 'artillery')) {
      const cavBreached = this.breached && Object.values(this.breached).some(v => v >= 3);
      parts.push({ ttl: 'Конница без пушки', text: 'Конница пробивает строй ружейных башен. Тяжёлые башни-артиллеристы наносят коннице в 1.6 раза больше урона.' });
    }
    if (!parts.length) {
      parts.push({ ttl: 'Слабая оборона', text: 'Урон был слишком распределённым. Попробуйте перестроить оборону у слабых участков.' });
    }
    parts.push({ ttl: 'Практика', text: 'Между волнами считайте резерв: посчитайте, сколько башен успеете поставить до следующей волны.' });
    this.ui.defeatOverlay({
      levelIndex: this.levelIndex,
      title: `Поселение ${this.level.village} взято на волне ${waveNum}.`,
      parts,
      kills: this.stats.kills,
      reward: this.stats.reward,
      wave: waveNum,
    });
  }

  spawnEnemy(item) {
    const e = new Enemy({ type: item.type, path: this.terrain.roads[item.pathIndex], levelDef: this.level, waveIndex: this.waveIndex, terrain: this.terrain, scene: this.scene });
    e.spawnPathIndex = item.pathIndex;
    this.enemies.push(e);
  }

  updateEnemies(dt) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const action = e.update(dt);
      if (action === 'remove') {
        e.removeFrom(this.scene);
        this.enemies.splice(i, 1);
        continue;
      }
      if (action && action.fired) {
        // враг атаковал поселение
        this.hp -= e.attackDmg;
        this.stats.reward = this.stats.reward; // noop, оставлено для ясности
        this.ui.setHp(this.hp, this.hpMax);
        this.sound.thud();
        this.villageHit(e);
        if (this.hp <= 0) { this.hp = 0; this.defeatNow(); break; }
      }
    }
    // при крытых воротах — счётчик проломов
    for (const e of this.enemies) {
      if (e.inVillage) {
        this.breached[e.spawnPathIndex] = (this.breached[e.spawnPathIndex] ?? 0) + 1;
        e.spawnPathIndex = undefined;
      }
    }
  }

  villageHit(e) {
    const [vx, vz] = this.level.villagePos;
    const y = this.terrain.heightAt(vx, vz) + 2.2;
    this.particles?.text(new THREE.Vector3(vx, y, vz), `−${Math.round(e.attackDmg)}`, '#ff8a6e');
  }

  updateTowers(dt) {
    for (const t of this.towers) t.update(dt);
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const alive = p.update(dt);
      if (!alive) { this.projectiles.splice(i, 1); }
    }
  }

  // ═══════════ индикаторы ═══════════
  updateIndicators(t) {
    // пульсация маркеров волн
    for (let i = 0; i < this.waveMarkers.length; i++) {
      const m = this.waveMarkers[i];
      const k = (Math.sin(t * 0.004 + i * 1.7) + 1) / 2;
      m.children[0]?.scale.set(1 + k * 0.5, 1 + k * 0.35, 1 + k * 0.5);
      m.children[1]?.material.opacity = 0.3 + k * 0.45;
    }
  }

  updateWaveMarkers() {
    for (const w of this.waveMarkers) this.scene.remove(w);
    this.waveMarkers = [];
    if (this.defeat || this.levelDone) return;
    if (this.waveIndex >= this.level.waves.length) return;
    const wave = this.level.waves[this.waveIndex];
    const entries = [...new Set(wave.map(g => g.path))];
    for (const pi of entries) {
      const path = this.terrain.roads[pi];
      const [sx, sz] = path.pointAt(0);
      const marker = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.5, 4), new THREE.MeshBasicMaterial({ color: 0xcaa64f, transparent: true, opacity: 0.9 }));
      cone.position.y = 2.3;
      cone.rotation.x = Math.PI;
      marker.add(cone);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.2, 24), new THREE.MeshBasicMaterial({ color: 0xcaa64f, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.18;
      marker.add(ring);
      marker.position.set(sx, this.terrain.heightAt(sx, sz), sz);
      this.scene.add(marker);
      this.waveMarkers.push(marker);
    }
  }

  updateCoverageBuilds(hide = false) {
    // пересоздание шеврона покрытия при установке
    for (const mesh of this.coverageMeshes) this.scene.remove(mesh);
    this.coverageMeshes = [];
    if (hide || !this.placementType) return;
    const def = TOWER_TYPES[this.placementType];
    const s = towerStats(this.placementType, 0);
    for (const path of this.terrain.roads) {
      const N = Math.max(18, Math.floor(path.total / 1.6));
      const positions = [], colors = new Float32Array((N + 1) * 2 * 3);
      const indices = [];
      const hv = new THREE.Vector3();
      for (let i = 0; i <= N; i++) {
        const sp = (i / N) * path.total;
        const [x, z] = path.pointAt(sp);
        const [x2, z2] = path.pointAt(Math.min(sp + 0.4, path.total));
        const dx = x2 - x, dz = z2 - z;
        const L = Math.hypot(dx, dz) || 1;
        const nx = -dz / L, nz = dx / L;
        for (const side of [-1, 1]) {
          const px = x + nx * 1.15 * side, pz = z + nz * 1.15 * side;
          positions.push(px, this.terrain.heightAt(px, pz) + 0.17, pz);
        }
        if (i < N) {
          const a = i * 2, b = i * 2 + 1, c2 = i * 2 + 2, d = i * 2 + 3;
          indices.push(a, c2, b, b, c2, d);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData = { path, N };
      this.scene.add(mesh);
      this.coverageMeshes.push(mesh);
    }
    this.updateCoverageDraw();
  }

  updateCoverageDraw() {
    if (!this.placementType || !this.ghost) return;
    const def = TOWER_TYPES[this.placementType];
    const s = towerStats(this.placementType, 0);
    const px = this.ghostPos.x, pz = this.ghostPos.z;
    for (const mesh of this.coverageMeshes) {
      const { path, N } = mesh.userData;
      const colorAttr = mesh.geometry.attributes.color;
      for (let i = 0; i <= N; i++) {
        const sp = (i / N) * path.total;
        const [x, z] = path.pointAt(sp);
        const d = Math.hypot(x - px, z - pz);
        const inRange = d <= s.range;
        const col = inRange ? [0.35, 0.95, 0.45] : [0.3, 0.3, 0.3];
        colorAttr.setXYZ(i * 2, col[0], col[1], col[2]);
        colorAttr.setXYZ(i * 2 + 1, col[0], col[1], col[2]);
      }
      colorAttr.needsUpdate = true;
    }
  }

  updateGhost(dt) {
    if (!this.placementType) return;
    if (this.ghost && this.ghost.position.y < 0) this.ghost.position.y = this.terrain.heightAt(this.ghost.position.x, this.ghost.position.z);
    this.updateCoverageDraw();
  }

  updateTraces(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        tr.line.material.dispose();
        this.tracers.splice(i, 1);
      } else {
        tr.line.material.opacity = tr.life / 0.07;
      }
    }
  }

  updateBirds(dt, t) {
    for (const b of this.birds) {
      const p = b.userData.seed ?? 1;
      b.position.x += dt * (1.1 + Math.sin(t * 0.0003 + p) * 0.4);
      b.position.z += dt * 0.35;
      if (b.position.x > 42) b.position.x = -42;
      if (b.position.z > 38) b.position.z = -38;
      const flap = Math.sin(t * 0.045 + p * 3) * 0.85;
      b.userData.left.rotation.z = 0.5 + flap * 0.6;
      b.userData.right.rotation.z = -0.5 - flap * 0.6;
      if (Math.floor(t / 900) !== b.userData.lastY) {
        b.position.y += (Math.random() - 0.5) * 0.4;
        b.position.y = Math.max(10, Math.min(22, b.position.y));
        b.userData.lastY = Math.floor(t / 900);
      }
    }
  }

  updateWaterAndSky(t) {
    if (this.terrain?.water) {
      this.terrain.water.material.opacity = 0.62 + Math.sin(t * 0.0009) * 0.05;
    }
  }

  updateHUD() {
    this.ui.setFunds(this.funds);
    this.ui.setHp(this.hp, this.hpMax);
  }

  // ═══════════ пауза / звук / панель ═══════════
  togglePause() {
    if (this.levelDone || this.defeat) return;
    if (this.ui.screenGame.hidden) return;
    this.paused = !this.paused;
    this.ui.setPauseIcon(this.paused);
    if (this.paused) this.ui.pauseOverlay();
    else this.ui.hideOverlay();
    this.ui.setWavePanel(this.wavePanelState(this.waveActive));
  }

  toggleSound() {
    const save = loadSave();
    save.soundOn = !save.soundOn;
    this.sound.setMuted(!save.soundOn);
    saveGame(save);
    this.ui.setSoundIcon(save.soundOn);
  }

  showLevelHintOnce() {
    if (this.hintStep < 0) return;
    if (this.hintStep === 0 && this.placementType) {
      this.hintStep = 1;
      this.ui.setHint({ label: 'Шаг 2 · Постройка', text: `Выберите место. Зелёный круг — дальность, подсвеченная дорога — что башня достанет. Красный — нельзя. Кликните, чтобы поставить.` });
    } else if (this.hintStep === 1 && this.towers.length > 0) {
      this.hintStep = 2;
      this.ui.setHint({ label: 'Шаг 3 · Волна', text: 'Нажмите «Запустить волну» снизу справа. Перед волной видно, какие отряды придут и с какой стороны (золотой маркер).' });
    } else if (this.hintStep === 2 && this.waveActive) {
      this.hintStep = 3;
      this.ui.setHint({ label: 'Бой', text: 'Бой идёт — можно ещё построить башню или улучшить старую (ремонт не во время паузы). Нажмите Space — пауза, Q/E — поворот, колесо — масштаб.' });
      setTimeout(() => { if (this.hintStep === 3) { this.hintStep = -1; this.ui.setHint(null); } }, 9000);
    }
  }

  showWaveHintOnce() {}
}

// ═══════════ сохранение ═══════════
export function saveProgress(levelIndex, hpPct) {
  const save = loadSave();
  const level = LEVELS[levelIndex];
  save.unlocked = Math.max(save.unlocked, Math.min(levelIndex + 2, LEVELS.length));
  save.completed[level.id] = { hpPct, doneAt: new Date().toISOString() };
  save.seenIntro = true;
  saveGame(save);
}

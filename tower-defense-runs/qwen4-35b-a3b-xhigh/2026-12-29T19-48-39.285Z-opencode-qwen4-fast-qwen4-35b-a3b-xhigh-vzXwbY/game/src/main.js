// «Башни гор» — главный модуль: сцена, камера, ввод, волны, экономика,
// состояния игры. Вымышленный эпизод: защита горного селения от отряда
// Российской империи, XIX век.
import * as THREE from 'three';
import { LEVELS } from './levels.js';
import { buildWorld } from './terrain.js';
import { buildVillage } from './village.js';
import { Tower, TOWER_TYPES } from './towers.js';
import { Enemy, ENEMY_TYPES } from './enemies.js';
import { Effects } from './effects.js';
import { Projectiles } from './projectiles.js';
import { UI } from './ui.js';
import { audio } from './audio.js';
import { makeChevron } from './models.js';
import { clamp, lerp } from './util.js';

const SAVE_KEY = 'bashnya-gor-save-v1';

function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && typeof s.unlocked === 'number') return { unlocked: s.unlocked, best: s.best || {} };
  } catch { /* ignore */ }
  return { unlocked: 1, best: {} };
}
function writeSave(save) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* ignore */ }
}

class Game {
  constructor() {
    this.save = loadSave();
    this.clock = new THREE.Clock();
    this.keys = new Set();
    this.mouse = new THREE.Vector2();
    this.mouseOnCanvas = false;
    this.raycaster = new THREE.Raycaster();
    this.sfxBudget = {};
    this.state = 'boot'; // boot | build | wave | over
    this.paused = false;
    this.speed = 1;
    this.t = 0;

    this.ui = new UI(this);
    this._initRenderer();
    this._initInput();

    const startLevel = clamp(this.save.unlocked, 1, LEVELS.length);
    this.loadLevel(startLevel, { firstBoot: true });

    this.ui.hideLoading();
    this.renderer.setAnimationLoop(() => this.tick());
  }

  // ---------- рендер ----------
  _initRenderer() {
    const canvas = document.getElementById('scene');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c3d6e4');
    this.scene.fog = new THREE.Fog('#c3d6e4', 100, 300);
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 600);

    const hemi = new THREE.HemisphereLight('#bcd4ee', '#7a6a50', 1.0);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#ffedcf', 2.6);
    sun.position.set(70, 95, -35);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -85; sc.right = 85; sc.top = 85; sc.bottom = -85;
    sc.near = 20; sc.far = 260;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun);
    this.scene.add(sun.target);
  }

  // ---------- загрузка уровня ----------
  loadLevel(levelId, opts = {}) {
    const level = LEVELS.find(l => l.id === levelId) || LEVELS[0];
    this.level = level;
    this._teardownLevel();
    this._initScene();
    this.world = buildWorld(level, this.scene);
    this.village = buildVillage(level, this.world, this.scene);
    this.villageCenter = this.village.center;
    this.effects = new Effects(this.scene);
    this.projectiles = new Projectiles(this.scene, this);

    // состояние
    this.silver = level.silver;
    this.villageHp = level.villageHp;
    this.towers = [];
    this.enemies = [];
    this.waveIndex = 0;
    this.waveActive = false;
    this.spawnQueue = [];
    this.waveT = 0;
    this.breakthroughs = {};
    this.spentTotal = 0;
    this.builtTotal = 0;
    this.buildType = null;
    this.selectedTower = null;
    this.paused = false;
    this.state = 'build';
    this.smokeT = 1;
    this._onboardT = 0;
    this._onboardStep = 0;
    this._onboardDone = false;

    // камера на селение
    this.cam = {
      focus: this.villageCenter.clone(),
      yaw: 0, pitch: 0.92, dist: 36,
    };
    this.cam.focus.y = this.world.heightAt(this.cam.focus.x, this.cam.focus.z);

    // призрак постройки
    this._makeGhost();

    // онбординг/брифинг
    this.chevrons = [];
    if (level.id === 1) {
      this._setupOnboarding();
    } else if (level.brief) {
      this.ui.showBriefing(level, () => {
        this.ui.toast('Разведка: посмотри превью волны внизу справа и поставь первые башни у дороги.', 5200);
      });
    }

    this.ui.setLevelInfo(level, 1, level.waves.length);
    this.ui.setSilver(this.silver);
    this.ui.setVillageHp(this.villageHp, level.villageHp);
    this.ui.setPause(false);
    this.ui.setSpeed(this.speed);
    this.ui.hideTowerPanel();
    this.ui.setWavePreview(level.waves[0], 0, level.waves.length, true);
    this._updateCamera(0);
  }

  _teardownLevel() {
    if (!this.scene) return;
    audio.setHoofActive(0);
    this.keys.clear();
    // освобождаем только геометрии: материалы и текстуры кэшируются и
    // переиспользуются между уровнями
    this.scene.traverse(o => {
      if (o.isMesh || o.isSprite || o.isLine || o.isInstancedMesh) {
        o.geometry?.dispose?.();
      }
    });
    this.scene.clear();
  }

  // ---------- онбординг первого уровня ----------
  _setupOnboarding() {
    const path = this.world.paths[0];
    for (const frac of [0.10, 0.20, 0.30, 0.40]) {
      const p = path.pointAt(path.length * frac);
      const ch = makeChevron();
      ch.position.set(p.x, p.y + 1.4, p.z);
      ch.rotation.y = Math.atan2(p.dx, p.dz) + Math.PI;
      this.scene.add(ch);
      this.chevrons.push({ mesh: ch, baseY: p.y + 1.4, t: Math.random() * 6 });
    }
    this.ui.toast('Горное селение — то, что мы защищаем. Отряд империи идёт с севера: жёлтые стрелки на дороге покажут путь.', 6000);
  }

  _updateOnboarding(dt) {
    if (this.level.id !== 1 || this._onboardDone) return;
    this._onboardT += dt;
    const steps = [
      { t: 6, text: 'Выбери башню внизу (или клавиши 1–3) и поставь её у дороги. Кольцо покажет, какую часть дороги она достанет.' },
      { t: 13, text: 'Когда будешь готов — жми «Начать волну». За убитых дают серебро, за пережитую волну — выплату.' },
    ];
    const step = steps[this._onboardStep];
    if (step && this._onboardT > step.t) {
      this.ui.toast(step.text, 6000);
      this._onboardStep++;
      if (this._onboardStep >= steps.length) this._onboardDone = true;
    }
  }

  _removeChevrons() {
    for (const c of this.chevrons) this.scene.remove(c.mesh);
    this.chevrons = [];
  }

  // ---------- призрак постройки ----------
  _makeGhost() {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.5, 4.5, 4),
      new THREE.MeshBasicMaterial({ color: '#7ac74f', transparent: true, opacity: 0.45, depthWrite: false })
    );
    shaft.geometry.rotateY(Math.PI / 4);
    shaft.position.y = 2.25;
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 0.3, 8),
      new THREE.MeshBasicMaterial({ color: '#7ac74f', transparent: true, opacity: 0.55, depthWrite: false })
    );
    top.position.y = 4.6;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1, 40),
      new THREE.MeshBasicMaterial({ color: '#7ac74f', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    g.add(shaft, top, ring);
    g.visible = false;
    this.scene.add(g);
    this.ghost = { group: g, shaft, top, ring };
  }

  selectBuildType(typeId) {
    audio.ensure();
    audio.uiClick();
    if (this.paused) {
      this.ui.toast('Идёт пауза: сначала снимите её (Пробел), чтобы строить.');
      audio.uiError();
      return;
    }
    if (this.state === 'over') return;
    if (this.buildType === typeId) { this.cancelBuild(); return; }
    this.buildType = typeId;
    this.deselect();
    this.ui.setBuildSelected(typeId);
    const t = TOWER_TYPES[typeId];
    this.ghost.ring.scale.setScalar(t.range);
    this.ghost.group.visible = false;
  }

  cancelBuild() {
    this.buildType = null;
    this.ghost.group.visible = false;
    this.ui.setBuildSelected(null);
    this.world.clearRoadHighlight();
  }

  _canPlaceAt(x, z) {
    const w = this.world;
    if (Math.abs(x) > 66 || Math.abs(z) > 66) return { ok: false, why: 'Край карты' };
    const [vx, vz] = this.level.village.pos;
    if (Math.hypot(x - vx, z - vz) > 46) return { ok: false, why: 'Слишком далеко от селения' };
    const h = w.heightAt(x, z);
    if (h < w.waterLevel + 0.5) return { ok: false, why: 'Вода' };
    // уклон
    const hx = Math.abs(w.heightAt(x + 1.3, z) - w.heightAt(x - 1.3, z));
    const hz = Math.abs(w.heightAt(x, z + 1.3) - w.heightAt(x, z - 1.3));
    if (Math.hypot(hx, hz) > 1.9) return { ok: false, why: 'Слишком крутой склон' };
    // дороги
    for (const p of w.paths) {
      let best = Infinity;
      for (let i = 0; i < p.samples.length; i += 2) {
        const s = p.samples[i];
        const d = Math.hypot(x - s.x, z - s.z);
        if (d < best) best = d;
      }
      if (best < p.width / 2 + 1.8) return { ok: false, why: 'Дорога занята' };
    }
    // коллайдеры
    for (const t of this.towers) {
      if (Math.hypot(x - t.x, z - t.z) < 3.5) return { ok: false, why: 'Занято другой башней' };
    }
    for (const c of this.village.colliders) {
      if (Math.hypot(x - c.x, z - c.z) < c.r + 1.3) return { ok: false, why: 'Занято постройками селения' };
    }
    for (const c of this.world.decorColliders) {
      if (Math.hypot(x - c.x, z - c.z) < c.r + 1.0) return { ok: false, why: 'Мешает дерево или камень' };
    }
    return { ok: true, y: h };
  }

  _updateGhost() {
    if (!this.buildType || !this.mouseOnCanvas) {
      this.ghost.group.visible = false;
      return;
    }
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hits = this.raycaster.intersectObject(this.world.terrain);
    if (!hits.length) {
      this.ghost.group.visible = false;
      this.world.clearRoadHighlight();
      return;
    }
    const p = hits[0].point;
    const res = this._canPlaceAt(p.x, p.z);
    const t = TOWER_TYPES[this.buildType];
    this.ghost.group.visible = true;
    this.ghost.group.position.set(p.x, res.ok ? res.y : p.y, p.z);
    const col = res.ok ? '#7ac74f' : '#d0453a';
    this.ghost.shaft.material.color.set(col);
    this.ghost.top.material.color.set(col);
    this.ghost.ring.material.color.set(col);
    this.ghost.ring.scale.setScalar(t.range);
    this.ghost.group.position.y += 0.05;
    if (res.ok) {
      this.world.setRoadHighlight(p.x, p.z, t.range);
      this._ghostValid = true;
      this._ghostPos = { x: p.x, z: p.z, y: res.y };
    } else {
      this.world.clearRoadHighlight();
      this._ghostValid = false;
      this._ghostWhy = res.why;
    }
  }

  _tryPlace() {
    if (this.paused) {
      audio.uiError();
      this.ui.toast('Идёт пауза: строить можно только без паузы (Пробел).', 2400);
      return;
    }
    if (!this._ghostValid) {
      audio.uiError();
      if (this._ghostWhy) this.ui.toast(this._ghostWhy, 2200);
      return;
    }
    const t = TOWER_TYPES[this.buildType];
    if (this.silver < t.cost) {
      audio.uiError();
      this.ui.toast('Не хватает серебра', 2200);
      return;
    }
    this.silver -= t.cost;
    this.spentTotal += t.cost;
    this.builtTotal++;
    const tower = new Tower(this.buildType, 0, this._ghostPos.x, this._ghostPos.z, this._ghostPos.y);
    this.towers.push(tower);
    this.scene.add(tower.group, tower.hitbox, tower.rangeRing);
    this.effects.dust(new THREE.Vector3(this._ghostPos.x, this._ghostPos.y + 0.5, this._ghostPos.z), 12);
    audio.place();
    this.ui.setSilver(this.silver);
    if (this.level.id === 1 && !this._onboardDone) {
      this._onboardDone = true;
      this._removeChevrons();
      this.ui.toast('Отлично. Смотри превью следующей волны и жми «Начать волну», когда будешь готов.', 5000);
    }
    this.cancelBuild();
  }

  // отладочный/тестовый хелпер: поставить башню в мировых координатах
  debugPlace(typeId, x, z) {
    const res = this._canPlaceAt(x, z);
    if (!res.ok) return { ok: false, why: res.why };
    this.buildType = typeId;
    this._ghostValid = true;
    this._ghostPos = { x, z, y: res.y };
    this._tryPlace();
    return { ok: true, towers: this.towers.length };
  }

  // ---------- выбор башни ----------
  selectTower(tower) {
    this.deselect();
    this.selectedTower = tower;
    tower.rangeRing.visible = true;
    this.ui.showTowerPanel(tower, this.silver, this.paused);
    audio.uiClick();
  }

  deselect() {
    if (this.selectedTower) this.selectedTower.rangeRing.visible = false;
    this.selectedTower = null;
    this.ui.hideTowerPanel();
  }

  upgradeTower(tower) {
    if (this.paused) {
      audio.uiError();
      this.ui.toast('Идёт пауза: улучшения доступны только без паузы.', 2600);
      return;
    }
    const up = tower.nextUpgrade();
    if (!up) return;
    if (this.silver < up.cost) {
      audio.uiError();
      this.ui.toast('Не хватает серебра на улучшение', 2200);
      return;
    }
    this.silver -= up.cost;
    this.spentTotal += up.cost;
    tower.applyUpgrade();
    this.scene.add(tower.group);
    this.scene.add(tower.rangeRing);
    this.effects.sparks(new THREE.Vector3(tower.x, tower.y + tower.built.topY + 1, tower.z), 10);
    audio.upgrade();
    this.ui.setSilver(this.silver);
    this.ui.showTowerPanel(tower, this.silver, this.paused);
  }

  sellTower(tower) {
    this.silver += tower.sellValue;
    this.towers = this.towers.filter(t => t !== tower);
    tower.dispose(this.scene);
    this.effects.dust(new THREE.Vector3(tower.x, tower.y + 1, tower.z), 10);
    audio.sell();
    this.ui.setSilver(this.silver);
    this.deselect();
  }

  // ---------- волны ----------
  startWave() {
    if (this.state !== 'build' || this.waveActive) return;
    if (this.paused) {
      audio.uiError();
      this.ui.toast('Идёт пауза: снимите её (Пробел), чтобы начать волну.', 2400);
      return;
    }
    audio.ensure();
    const wave = this.level.waves[this.waveIndex];
    if (!wave) return;
    this._removeChevrons();
    this.spawnQueue = [];
    for (const g of wave.groups) {
      const path = this.world.paths.find(p => p.id === g.path);
      for (let k = 0; k < g.count; k++) {
        this.spawnQueue.push({
          type: g.type,
          pathId: g.path,
          path,
          at: g.delay + k * g.gap,
          offset: (Math.random() - 0.5) * Math.max(0.4, path.width - 1.4),
        });
      }
    }
    this.spawnQueue.sort((a, b) => a.at - b.at);
    this.waveT = 0;
    this.waveActive = true;
    this.state = 'wave';
    audio.waveHorn();
    this.ui.banner(`Волна ${this.waveIndex + 1} — отряд выступает!`);
    this.ui.setWaveProgress(0, this.spawnQueue.length);
  }

  _updateWave(dt) {
    if (!this.waveActive) return;
    this.waveT += dt;
    while (this.spawnQueue.length && this.spawnQueue[0].at <= this.waveT) {
      const s = this.spawnQueue.shift();
      const e = new Enemy(s.type, s.path, s.offset, this);
      if (e.def.boss) e.group.scale.setScalar(1.12);
      this.enemies.push(e);
      this.scene.add(e.group);
    }
    // копыта
    let mounted = 0;
    for (const e of this.enemies) if (e.alive && e.def.mounted && e.state !== 'dead') mounted++;
    audio.setHoofActive(mounted);

    this.ui.setWaveProgress(
      this.enemies.filter(e => e.alive && e.state !== 'dead').length,
      this.spawnQueue.length
    );

    if (!this.spawnQueue.length && !this.enemies.some(e => e.alive && e.state !== 'dead')) {
      this._waveCleared();
    }
  }

  _waveCleared() {
    this.waveActive = false;
    audio.setHoofActive(0);
    const wave = this.level.waves[this.waveIndex];
    this.waveIndex++;
    if (this.waveIndex >= this.level.waves.length) {
      this._victory();
      return;
    }
    if (wave.bonus > 0) {
      this.silver += wave.bonus;
      this.ui.setSilver(this.silver);
      audio.coin();
      this.ui.toast(`Волна отбита. Выплата из общины: +${wave.bonus} серебра.`, 4200);
    } else {
      this.ui.toast('Волна отбита.', 3000);
    }
    this.state = 'build';
    this.ui.setLevelInfo(this.level, this.waveIndex + 1, this.level.waves.length);
    this.ui.setWavePreview(this.level.waves[this.waveIndex], this.waveIndex, this.level.waves.length, true);
    if (this.selectedTower) this.ui.showTowerPanel(this.selectedTower, this.silver, this.paused);
  }

  // ---------- бой: API для башен ----------
  _sfxOk(name, maxPerTick = 3) {
    this.sfxBudget[name] = (this.sfxBudget[name] || 0) + 1;
    return this.sfxBudget[name] <= maxPerTick;
  }

  arrowFire(tower, from, enemy) {
    if (this._sfxOk('bow', 4)) audio.bowShot();
    this.projectiles.spawnArrow(from, enemy, tower.stats.dmg);
  }

  musketFire(tower, from, enemy) {
    if (this._sfxOk('musket', 3)) audio.musketShot();
    const chest = new THREE.Vector3(enemy.x, enemy.y + (enemy.def.mounted ? 1.5 : 1.1), enemy.z);
    this.effects.tracer(from, chest);
    this.effects.muzzleFlash(from, 0.75);
    const dealt = enemy.takeDamage(tower.stats.dmg, 'musket');
    this.effects.hitPuff(chest);
    this.effects.floatText(new THREE.Vector3(enemy.x, enemy.y, enemy.z), String(Math.round(dealt)), '#ffe9a8', 0.85);
    if (this._sfxOk('hit', 4)) audio.hit();
  }

  stoneFire(tower, from, enemy) {
    if (this._sfxOk('stone', 3)) audio.stoneLaunch();
    const to = new THREE.Vector3(enemy.x, enemy.y + 0.3, enemy.z);
    this.projectiles.spawnStone(from, to, tower.stats.dmg, tower.stats.aoe);
  }

  villageHit(enemy) {
    const dmg = enemy.def.dmg;
    this.villageHp -= dmg;
    this.ui.setVillageHp(this.villageHp, this.level.villageHp);
    audio.villageHit();
    this.effects.shake(0.4, 0.35);
    const anchor = this.village.elderTop;
    this.effects.floatText(anchor, `−${dmg}`, '#ff6a5a', 1.5);
    this.effects.dust(new THREE.Vector3(this.villageCenter.x, this.villageCenter.y + 1, this.villageCenter.z), 14);
    // аналитика прорывов
    const bt = this.breakthroughs[enemy.typeId] || (this.breakthroughs[enemy.typeId] = { count: 0, paths: new Set() });
    bt.count++;
    bt.paths.add(enemy.path.id);
    if (this.villageHp <= 0) this._defeat();
  }

  onEnemyDeath(enemy, byPlayer) {
    if (byPlayer) {
      this.silver += enemy.def.bounty;
      this.ui.setSilver(this.silver);
      if (enemy.def.bounty >= 12) {
        this.effects.floatText(new THREE.Vector3(enemy.x, enemy.y, enemy.z), `+${enemy.def.bounty}`, '#ffd76a', 0.9);
      }
      if (this._sfxOk('coin', 2)) audio.coin();
    }
    if (this._sfxOk('death', 3)) audio.death();
    this.effects.dust(new THREE.Vector3(enemy.x, enemy.y + 0.4, enemy.z), 6);
  }

  // ---------- исход ----------
  _defeat() {
    if (this.state === 'over') return;
    this.state = 'over';
    audio.setHoofActive(0);
    audio.defeat();
    this.effects.shake(0.6, 0.6);
    setTimeout(() => {
      this.ui.showDefeat(this.level, this.breakthroughs,
        () => this.loadLevel(this.level.id),
        () => this.ui.showCampaign(this.save, id => this.loadLevel(id)));
    }, 900);
  }

  _victory() {
    this.state = 'over';
    audio.victory();
    // сохранение прогресса
    if (this.level.id + 1 > this.save.unlocked) {
      this.save.unlocked = Math.min(LEVELS.length, this.level.id + 1);
    }
    const prev = this.save.best[this.level.id];
    if (!prev || this.villageHp > prev.hp) {
      this.save.best[this.level.id] = { hp: Math.ceil(this.villageHp) };
    }
    writeSave(this.save);
    this.ui.banner('Селение выстояло!', 3000);
    setTimeout(() => {
      this.ui.showVictory(this.level,
        { hp: Math.ceil(this.villageHp), spent: this.spentTotal, built: this.builtTotal },
        () => this.loadLevel(this.level.id + 1),
        () => this.ui.showCampaign(this.save, id => this.loadLevel(id)),
        () => this.loadLevel(this.level.id));
    }, 1200);
  }

  // ---------- управление ----------
  togglePause() {
    if (this.state === 'over') return;
    this.paused = !this.paused;
    this.ui.setPause(this.paused);
    audio.uiClick();
    if (this.paused) this.ui.banner('Пауза', 1200);
    if (this.selectedTower) this.ui.showTowerPanel(this.selectedTower, this.silver, this.paused);
  }

  toggleSpeed() {
    this.speed = this.speed === 1 ? 2 : 1;
    this.ui.setSpeed(this.speed);
    audio.uiClick();
  }

  toggleSound() {
    audio.setEnabled(!audio.enabled);
    this.ui.setSound(audio.enabled);
    if (audio.enabled) audio.uiClick();
  }

  _initInput() {
    const canvas = this.renderer.domElement;
    let dragBtn = -1, dragX = 0, dragY = 0, moved = 0;

    canvas.addEventListener('contextmenu', e => e.preventDefault());

    canvas.addEventListener('pointerdown', e => {
      audio.ensure();
      dragBtn = e.button;
      dragX = e.clientX; dragY = e.clientY; moved = 0;
      this.mouseOnCanvas = true;
      this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
      canvas.setPointerCapture(e.pointerId);
    });

    canvas.addEventListener('pointermove', e => {
      this.mouseOnCanvas = true;
      this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
      if (dragBtn >= 0) {
        const dx = e.clientX - dragX, dy = e.clientY - dragY;
        dragX = e.clientX; dragY = e.clientY;
        moved += Math.abs(dx) + Math.abs(dy);
        if (dragBtn === 2 || dragBtn === 1) {
          this.cam.yaw -= dx * 0.005;
          this.cam.pitch = clamp(this.cam.pitch + dy * 0.003, 0.5, 1.3);
        } else if (dragBtn === 0 && moved > 8) {
          // левый drag — панорама (если не выбрана башня для постройки)
          if (!this.buildType) {
            const s = this.cam.dist * 0.0016;
            const fwd = new THREE.Vector3(-Math.sin(this.cam.yaw), 0, -Math.cos(this.cam.yaw));
            const right = new THREE.Vector3(Math.cos(this.cam.yaw), 0, -Math.sin(this.cam.yaw));
            this.cam.focus.addScaledVector(right, -dx * s);
            this.cam.focus.addScaledVector(fwd, dy * s);
            this._clampFocus();
          }
        }
      }
    });

    canvas.addEventListener('pointerup', e => {
      const wasDrag = moved > 8;
      const btn = dragBtn;
      dragBtn = -1;
      if (btn === 0 && !wasDrag) this._handleClick(e);
      if (btn === 2 && !wasDrag) {
        // правый клик — отмена
        if (this.buildType) this.cancelBuild();
        else this.deselect();
      }
    });

    canvas.addEventListener('pointerleave', () => { this.mouseOnCanvas = false; });

    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      this.cam.dist = clamp(this.cam.dist * (1 + e.deltaY * 0.0011), 13, 64);
    }, { passive: false });

    window.addEventListener('keydown', e => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === ' ') { e.preventDefault(); this.togglePause(); return; }
      if (k === 'escape') {
        if (!this.ui.el.overlay.classList.contains('hidden')) return;
        if (this.buildType) this.cancelBuild(); else this.deselect();
        return;
      }
      if (k === '1') this.selectBuildType('archer');
      if (k === '2') this.selectBuildType('musket');
      if (k === '3') this.selectBuildType('stone');
      if (k === 'f') this.toggleSpeed();
      if (k === 'm') this.toggleSound();
      if (k === 'h') this.ui.showHelp();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.keys.add(k);
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
  }

  _handleClick(e) {
    if (this.state === 'over') return;
    if (this.buildType) { this._tryPlace(); return; }
    // клик по башне?
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hitboxes = this.towers.map(t => t.hitbox);
    const hits = this.raycaster.intersectObjects(hitboxes);
    if (hits.length) {
      this.selectTower(hits[0].object.userData.tower);
    } else {
      this.deselect();
    }
  }

  _clampFocus() {
    const f = this.cam.focus;
    const d = Math.hypot(f.x, f.z);
    if (d > 58) {
      f.x *= 58 / d;
      f.z *= 58 / d;
    }
    f.y = this.world.heightAt(f.x, f.z);
  }

  _updateCamera(dt) {
    // панорама с клавиатуры
    if (this.keys.size) {
      const s = this.cam.dist * 0.9 * dt;
      const fwd = new THREE.Vector3(-Math.sin(this.cam.yaw), 0, -Math.cos(this.cam.yaw));
      const right = new THREE.Vector3(Math.cos(this.cam.yaw), 0, -Math.sin(this.cam.yaw));
      if (this.keys.has('w') || this.keys.has('arrowup')) this.cam.focus.addScaledVector(fwd, s);
      if (this.keys.has('s') || this.keys.has('arrowdown')) this.cam.focus.addScaledVector(fwd, -s);
      if (this.keys.has('a') || this.keys.has('arrowleft')) this.cam.focus.addScaledVector(right, -s);
      if (this.keys.has('d') || this.keys.has('arrowright')) this.cam.focus.addScaledVector(right, s);
      this._clampFocus();
    }
    const { focus, yaw, pitch, dist } = this.cam;
    const off = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch)
    ).multiplyScalar(dist);
    this.camera.position.copy(focus).add(off);
    const shake = this.effects?.shakeOffset;
    if (shake) this.camera.position.add(shake);
    this.camera.lookAt(focus);
  }

  // ---------- главный цикл ----------
  tick() {
    const rawDt = Math.min(0.05, this.clock.getDelta());
    this.t += rawDt;
    this.sfxBudget = {};

    const dt = this.paused ? 0 : rawDt * this.speed;

    if (dt > 0) {
      this.world.update(dt);
      this._updateOnboarding(rawDt);
      // башни
      const api = {
        arrowFire: (t, f, e) => this.arrowFire(t, f, e),
        musketFire: (t, f, e) => this.musketFire(t, f, e),
        stoneFire: (t, f, e) => this.stoneFire(t, f, e),
      };
      for (const tw of this.towers) tw.update(dt, this.enemies, api);
      // враги
      const keep = [];
      for (const e of this.enemies) {
        if (e.update(dt, this.camera)) keep.push(e);
        else this.scene.remove(e.group);
      }
      this.enemies = keep;
      this.projectiles.update(dt);
      this.effects.update(dt);
      this._updateWave(dt);
      // дым из труб
      this.smokeT -= dt;
      if (this.smokeT <= 0 && this.village.chimneys.length) {
        const c = this.village.chimneys[Math.floor(Math.random() * this.village.chimneys.length)];
        this.effects.smoke(c, 2);
        this.smokeT = 0.45 + Math.random() * 0.5;
      }
      // стрелки-указатели
      for (const c of this.chevrons) {
        c.t += dt;
        c.mesh.position.y = c.baseY + Math.sin(c.t * 2.6) * 0.18;
        c.mesh.material.opacity = 0.55 + Math.sin(c.t * 2.6) * 0.3;
      }
    }

    this._updateGhost();
    this._updateCamera(rawDt);
    this.renderer.render(this.scene, this.camera);
  }
}

// запуск
const game = new Game();
window.__game = game; // отладка и автотесты

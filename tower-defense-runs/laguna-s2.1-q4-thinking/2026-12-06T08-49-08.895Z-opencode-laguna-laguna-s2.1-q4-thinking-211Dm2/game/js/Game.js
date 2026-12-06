// ===== Главный класс игры =====
import * as THREE from '../lib/three.min.js';
import { OrbitControls } from '../lib/OrbitControls.js';
import { Terrain } from './Terrain.js';
import * as Models from './Models.js';
import { CAMPAIGN, TOWER_CONFIG, ENEMY_CONFIG } from './Campaign.js';
import { UI } from './UI.js';
import { AudioManager } from './Audio.js';
import { SaveManager } from './Save.js';

export class Game {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.loadingScreen = document.getElementById('loadingScreen');
        this.saveManager = new SaveManager();

        // Состояние игры
        this.state = 'loading';
        this.currentLevel = null;
        this.currentLevelIndex = -1;

        // Игровые объекты
        this.towers = [];
        this.enemies = [];
        this.projectiles = [];
        this.effects = [];
        this.pathObjects = [];
        this.rangeIndicators = [];

        // Игровая логика
        this.gold = 0;
        this.maxHealth = 100;
        this.currentHealth = 100;
        this.currentWave = 0;
        this.totalWaves = 0;
        this.paused = false;
        this.gameSpeed = 1;
        this.waveInProgress = false;
        this.spawnTimer = 0;
        this.enemiesRemaining = 0;
        this.incomingDamage = 0;

        // Выбор и размещение
        this.selectedTowerType = null;
        this.selectedTower = null;
        this.previewTower = null;
        this.placementValid = false;

        // Настройки
        this.soundEnabled = true;
        this.cameraSensitivity = 1.0;

        // Отслеживание мыши
        this.mouseX = window.innerWidth / 2;
        this.mouseY = window.innerHeight / 2;

        // Инициализация
        this.init();
    }

    async init() {
        // Показать загрузку
        this.updateLoading(0, 'Инициализация сцены...');

        // Сцена, камера, рендерер
        await this.initScene();

        this.updateLoading(20, 'Генерация ландшафта...');

        // Инициализация аудио
        this.audio = new AudioManager(this.soundEnabled);

        // Инициализация UI
        this.ui = new UI(this);

        // Инициализация моделей
        Models.setScene(this.scene);

        this.updateLoading(40, 'Создание интерфейса...');

        await this.initComplete();

        // Скрыть загрузку
        this.loadingScreen.style.opacity = '0';
        setTimeout(() => {
            this.loadingScreen.style.display = 'none';
        }, 500);

        // Показать главное меню
        this.showMainMenu();
    }

    async initScene() {
        // Сцена
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x1a1a2e);
        this.scene.fog = new THREE.FogExp2(0x1a1a2e, 0.005);

        // Освещение
        const ambientLight = new THREE.AmbientLight(0x8b7d6b, 0.6);
        this.scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(10, 20, 10);
        directionalLight.castShadow = true;
        directionalLight.shadow.mapSize.width = 2048;
        directionalLight.shadow.mapSize.height = 2048;
        directionalLight.shadow.camera.near = 0.5;
        directionalLight.shadow.camera.far = 50;
        directionalLight.shadow.camera.left = -20;
        directionalLight.shadow.camera.right = 20;
        directionalLight.shadow.camera.top = 20;
        directionalLight.shadow.camera.bottom = -20;
        this.scene.add(directionalLight);
        this.directionalLight = directionalLight;

        const fillLight = new THREE.HemisphereLight(0x4a4a6a, 0x2a2a2a, 0.4);
        this.scene.add(fillLight);

        // Рендерер
        this.renderer = new THREE.WebGLRenderer({
            canvas: document.getElementById('threeCanvas'),
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance'
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSiltering;

        // Камера
        this.camera = new THREE.PerspectiveCamera(
            60,
            window.innerWidth / window.innerHeight,
            0.1,
            200
        );

        // Позиция камеры (наклонная сверху)
        this.camera.position.set(0, 25, 30);
        this.cameraTarget = new THREE.Vector3(0, 5, 0);

        // Орбитальные контролы
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.target.copy(this.cameraTarget);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.minDistance = 15;
        this.controls.maxDistance = 60;
        this.controls.maxPolarAngle = Math.PI / 2.2;
        this.controls.minPolarAngle = Math.PI / 4;

        // Обработчики событий
        this.initEventListeners();

        // Инициализация часов
        this.clock = new THREE.Clock();

        // Анимационный цикл
        this.animate();
    }

    initEventListeners() {
        // Окно изменения размера
        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });

        // Клик мышью
        this.renderer.domElement.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            this.onPointerDown(e);
        });

        // Колесо мыши
        this.renderer.domElement.addEventListener('wheel', (e) => {
            if (this.state !== 'playing') return;
            // Управление камерой через OrbitControls
        });

        // Нажатие клавиш
        document.addEventListener('keydown', (e) => {
            this.onKeyDown(e);
        });
    }

    updateLoading(progress, message) {
        const bar = document.getElementById('loadingBar');
        bar.style.width = `${progress}%`;
        document.querySelector('.loading-subtitle').textContent = message;
    }

    async initComplete() {
        // Небольшая задержка для плавности
        return new Promise(resolve => setTimeout(resolve, 500));
    }

    // ===== Основной цикл =====
    animate() {
        requestAnimationFrame(() => this.animate());

        const delta = Math.min(0.03, this.clock.getDelta());

        if (this.state === 'playing' && !this.paused) {
            this.updateGame(delta);
        }

        if (this.previewTower && this.selectedTowerType && !this.paused) {
            this.updatePlacementPreview();
        }

        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    }

    updateGame(delta) {
        delta *= this.gameSpeed;

        // Обновление башен
        for (const tower of this.towers) {
            if (tower.userData.update) {
                tower.userData.update(delta);
            }
        }

        // Обновление врагов
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const enemy = this.enemies[i];
            if (enemy.userData.update) {
                enemy.userData.update(delta);
                if (enemy.userData.health <= 0) {
                    this.killEnemy(enemy, i);
                }
            }
        }

        // Обновление снарядов
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const proj = this.projectiles[i];
            if (proj.userData.update) {
                proj.userData.update(delta);
            }
        }

        // Спавн врагов
        if (this.waveInProgress) {
            this.spawnTimer -= delta;
            if (this.spawnTimer <= 0 && this.enemiesRemaining > 0) {
                this.spawnEnemy();
                this.spawnTimer = this.getNextSpawnInterval();
            }

            // Проверка завершения волны
            if (this.enemiesRemaining === 0 && this.enemies.length === 0) {
                this.completeWave();
            }
        }

        // Обновление эффектов (частицы урона)
        for (let i = this.effects.length - 1; i >= 0; i--) {
            const effect = this.effects[i];
            if (effect.userData.life !== undefined) {
                effect.userData.life -= delta;
                if (effect.userData.life <= 0) {
                    this.scene.remove(effect);
                    this.effects.splice(i, 1);
                }
            }
        }
    }

    // ===== Управление меню =====
    showMainMenu() {
        // Очистка уровня
        if (this.terrain) {
            this.scene.remove(this.terrain.group);
            this.terrain = null;
        }
        this.cleanupLevel();
        document.getElementById('hud').classList.add('hidden');

        this.state = 'menu';
        document.getElementById('mainMenu').classList.remove('hidden');
    }

    showCampaignMenu() {
        const menu = document.getElementById('campaignMenu');
        const levelList = document.getElementById('levelList');

        levelList.innerHTML = '';

        CAMPAIGN.levels.forEach((level, index) => {
            const unlocked = this.saveManager.isLevelUnlocked(index);
            const completed = this.saveManager.isLevelCompleted(index);

            const item = document.createElement('div');
            item.className = `level-item ${completed ? 'completed' : ''} ${!unlocked ? 'locked' : ''}`;
            item.innerHTML = `
                <div class="level-name">${level.name}</div>
                <div class="level-desc">${level.description}</div>
                <div class="level-status">
                    <span class="difficulty">${level.difficulty}</span>
                    ${completed ? '<span>✓</span>' : ''}
                </div>
            `;

            if (unlocked) {
                item.addEventListener('click', () => this.startLevel(index));
            }

            levelList.appendChild(item);
        });

        document.getElementById('mainMenu').classList.add('hidden');
        menu.classList.remove('hidden');
    }

    showLevelSelect() {
        // Доступен после завершения первого уровня
        const menu = document.getElementById('levelSelectMenu');
        const levelList = document.getElementById('levelSelectList');

        levelList.innerHTML = '';

        CAMPAIGN.levels.forEach((level, index) => {
            const unlocked = this.saveManager.isLevelUnlocked(index);

            const item = document.createElement('div');
            item.className = `level-item ${!unlocked ? 'locked' : ''}`;
            item.innerHTML = `
                <div class="level-name">${level.name}</div>
                <div class="level-desc">${level.description}</div>
            `;

            if (unlocked) {
                item.addEventListener('click', () => this.startLevel(index));
            }

            levelList.appendChild(item);
        });

        document.getElementById('mainMenu').classList.add('hidden');
        menu.classList.remove('hidden');
    }

    // ===== Запуск уровня =====
    startLevel(levelIndex) {
        this.currentLevelIndex = levelIndex;
        this.currentLevel = CAMPAIGN.levels[levelIndex];

        // Скрыть меню
        const menus = ['mainMenu', 'campaignMenu', 'levelSelectMenu', 'instructionsMenu', 'settingsMenu'];
        menus.forEach(id => {
            document.getElementById(id)?.classList.add('hidden');
        });

        this.state = 'loading_level';
        this.loadLevel();
    }

    loadLevel() {
        // Очистка сцены
        this.cleanupLevel();

        // Инициализация игровых параметров
        const config = this.currentLevel;
        this.gold = config.startingGold;
        this.maxHealth = config.settlementHP;
        this.currentHealth = this.maxHealth;
        this.currentWave = 0;
        this.totalWaves = config.waves.length;
        this.waveInProgress = false;
        this.paused = false;
        this.towers = [];
        this.enemies = [];
        this.projectiles = [];
        this.effects = [];

        // Загрузка звуков
        this.audio.loadForLevel(this.currentLevel.id);

        // Создание ландшафта
        this.terrain = new Terrain(this.scene, this.currentLevel);

        // Позиционирование камеры на стартовой точке
        const startPoint = this.currentLevel.pathPoints[0];
        const endPoint = this.currentLevel.pathPoints[this.currentLevel.pathPoints.length - 1];
        const centerX = (startPoint.x + endPoint.x) / 2;
        const centerZ = (startPoint.z + endPoint.z) / 2;

        this.controls.target.set(centerX, 5, centerZ);
        this.camera.position.set(centerX, 25, centerZ + 30);
        this.controls.update();

        // Активация UI
        this.ui.showHUD();
        this.ui.updateDisplay();

        // Запуск амбиентных звуков
        if (this.soundEnabled) {
            this.audio.playAmbient();
        }

        this.state = 'playing';
        setTimeout(() => {
            this.showMessage('Готово к защите!', 'Защищайте поселение от первой волны.');
        }, 300);
    }

    cleanupLevel() {
        // Удаление terrain
        if (this.terrain) {
            this.scene.remove(this.terrain.group);
            this.terrain = null;
        }

        // Удаление башен
        for (const tower of this.towers) {
            this.scene.remove(tower);
        }
        this.towers = [];

        // Удаление врагов
        for (const enemy of this.enemies) {
            this.scene.remove(enemy);
        }
        this.enemies = [];

        // Удаление снарядов
        for (const proj of this.projectiles) {
            this.scene.remove(proj);
        }
        this.projectiles = [];

        // Удаление индикаторов
        for (const ind of this.rangeIndicators) {
            this.scene.remove(ind);
        }
        this.rangeIndicators = [];
    }

    // ===== Волнение и спавн =====
    startNextWave() {
        if (this.waveInProgress || this.currentWave >= this.totalWaves) return;

        this.currentWave++;
        const wave = this.currentLevel.waves[this.currentWave - 1];

        this.waveInProgress = true;
        this.spawnTimer = 0;
        this.enemiesRemaining = 0;

        // Подсчёт общего количества врагов
        for (const group of wave.enemies) {
            this.enemiesRemaining += group.count;
        }

        // Подготовка спауна
        this.waveData = wave;
        this.enemyGroups = [...wave.enemies];
        this.currentGroupIndex = 0;
        this.groupRemaining = this.enemyGroups[0].count;

        // Проигрывание звука
        this.audio.playWaveStart();

        // Обновление UI
        this.ui.updateDisplay();
        this.ui.updateWavePreview(wave);

        return true;
    }

    getNextSpawnInterval() {
        if (this.currentGroupIndex >= this.enemyGroups.length) {
            return 999;
        }

        const group = this.enemyGroups[this.currentGroupIndex];
        const delay = group.delay || 0;

        return group.interval + delay;
    }

    spawnEnemy() {
        if (this.currentGroupIndex >= this.enemyGroups.length) return;

        const group = this.enemyGroups[this.currentGroupIndex];

        if (this.groupRemaining <= 0) {
            this.currentGroupIndex++;
            if (this.currentGroupIndex >= this.enemyGroups.length) return;
            this.groupRemaining = this.enemyGroups[this.currentGroupIndex].count;
        }

        const enemyType = group.type;
        const config = ENEMY_CONFIG[enemyType];

        const enemy = Models.createEnemy(enemyType, this.scene);
        enemy.userData = {
            type: enemyType,
            config: config,
            health: config.health,
            maxHealth: config.health,
            speed: config.speed,
            reward: config.reward,
            damage: config.damage,
            reachedEnd: false,
            waypointIndex: 0,
            pathPositions: this.terrain.getPathWorldPositions(),
            update: (delta) => this.updateEnemy(enemy, delta)
        };

        // Позиция спауна
        const startPoint = this.terrain.spawnPoint.position;
        enemy.position.set(startPoint.x, startPoint.y + 0.5, startPoint.z);

        this.scene.add(enemy);
        this.enemies.push(enemy);
        this.enemiesRemaining--;
        this.groupRemaining--;

        this.audio.playEnemySpawn();
    }

    updateEnemy(enemy, delta) {
        const path = enemy.userData.pathPositions;
        if (path.length === 0) return;

        const target = path[Math.min(enemy.userData.waypointIndex + 1, path.length - 1)];
        if (!target) return;

        // Движение к цели
        const dir = new THREE.Vector3();
        dir.subVectors(target, enemy.position);
        const dist = dir.length();

        if (dist < 0.5) {
            enemy.userData.waypointIndex++;
            if (enemy.userData.waypointIndex >= path.length - 1) {
                // Достиг поселения
                this.enemyReachedEnd(enemy);
                return;
            }
            return;
        }

        dir.normalize();
        dir.multiplyScalar(enemy.userData.speed * delta);

        // Плавное поворачивание
        if (dir.lengthSq() > 0) {
            const angle = Math.atan2(dir.x, dir.z);
            const animal = enemy.getObjectByName('horse') || enemy;
            animal.rotation.y = angle;
        }

        enemy.position.add(dir);
    }

    enemyReachedEnd(enemy) {
        if (enemy.userData.reachedEnd) return;

        enemy.userData.reachedEnd = true;
        this.incomingDamage += enemy.userData.damage;

        // Удаляем врага
        const index = this.enemies.indexOf(enemy);
        if (index !== -1) {
            this.scene.remove(enemy);
            this.enemies.splice(index, 1);
        }

        this.audio.playEnemyReached();
    }

    killEnemy(enemy, index) {
        // Награда
        this.gold += enemy.userData.reward;

        // Эффект
        const effect = Models.createDamageEffect(enemy.position);
        effect.userData.life = 1;
        this.scene.add(effect);
        this.effects.push(effect);

        this.audio.playEnemyDie();

        // Удаление
        this.scene.remove(enemy);
        this.enemies.splice(index, 1);

        this.ui.updateDisplay();
    }

    completeWave() {
        if (!this.waveInProgress) return;

        this.waveInProgress = false;

        // Награда за волну
        const reward = this.waveData.reward;
        this.gold += reward;

        this.audio.playWaveComplete();

        // Обновление UI
        this.ui.updateDisplay();

        // Проверка завершения уровня
        if (this.currentWave >= this.totalWaves) {
            this.completeLevel();
        }

        this.showMessage('Волна пройдена!', `Награда: ${reward} золота`);
    }

    completeLevel() {
        // Проверка всех ли враги убиты (защита поселения)
        if (this.currentHealth <= 0) {
            return; // Уровень провален
        }

        this.state = 'victory';

        // Сохранение
        this.saveManager.saveLevelCompletion(this.currentLevelIndex, {
            completed: true,
            stars: Math.min(3, Math.max(1, Math.floor(this.currentHealth / (this.maxHealth / 3))))
        });

        // Открыть следующий уровень
        this.unlockNextLevel();

        this.showMessage(
            'Поселение выжито!',
            'Вы защитили поселение. Возвращайтесь за новыми победами.',
            () => {
                this.showCampaignMenu();
            }
        );
    }

    failLevel() {
        this.state = 'failed';

        this.showMessage(
            'Поселение разрушено...',
            'Оборона не выдержала атаки. Попробуйте перестроиться.',
            () => {
                // Переиграть уровень
                this.loadLevel();
            }
        );
    }

    unlockNextLevel() {
        const nextIndex = this.currentLevelIndex + 1;
        if (nextIndex < CAMPAIGN.levels.length) {
            this.saveManager.unlockLevel(nextIndex);
        }
    }

    // ===== Управление башнями =====
    selectTowerType(type) {
        if (this.state !== 'playing') return;

        this.selectedTowerType = type;
        this.selectedTower = null;
        this.hideTowerInfo();

        // Создание превью башни
        this.createPlacementPreview();
    }

    createPlacementPreview() {
        if (!this.selectedTowerType) return;

        const config = TOWER_CONFIG[this.selectedTowerType];
        if (this.gold < config.cost) return;

        // Удалить предыдущие превью
        if (this.previewTower) {
            this.scene.remove(this.previewTower);
            this.previewTower = null;
        }

        // Создать semi-transparent preview
        const preview = Models.createTower(this.selectedTowerType, 1);
        preview.traverse(child => {
            if (child.material) {
                child.material = new THREE.MeshStandardMaterial({
                    color: 0x4a9c4a,
                    transparent: true,
                    opacity: 0.5,
                    depthWrite: false
                });
            }
        });

        this.previewTower = preview;
        this.scene.add(preview);

        this.updatePlacementPreview();
    }

    updatePlacementPreview() {
        if (!this.previewTower || !this.selectedTowerType) return;

        // Получаем позицию под курсором на terrain
        const rect = this.renderer.domElement.getBoundingClientRect();
        const x = ((this.mouseX || 0) / rect.width) * 2 - 1;
        const y = -((this.mouseY || 0) / rect.height) * 2 + 1;

        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);
        const intersects = raycaster.intersectObject(this.terrain.terrainMesh);

        if (intersects.length > 0) {
            const point = intersects[0].point;
            this.previewTower.position.set(point.x, point.y, point.z);

            // Проверка валидности размещения
            this.placementValid = this.canPlaceTower(point);
        }
    }

    canPlaceTower(position) {
        const config = TOWER_CONFIG[this.selectedTowerType];
        const minDistance = 3; // Минимальное расстояние между башнями

        for (const tower of this.towers) {
            const dist = tower.position.distanceTo(position);
            if (dist < minDistance) return false;
        }

        // Проверка расстояния до пути
        const pathResult = this.terrain.getClosestPathPoint(position.x, position.z);
        if (pathResult.dist < 2.5) return false;

        // Проверка расстояния до реки
        const riverResult = this.terrain.getClosestPathPoint(position.x + 4, position.z + 4);
        if (riverResult.dist < 3) return false;

        return true;
    }

    placeTower() {
        if (!this.selectedTowerType || !this.placementValid) return;

        const config = TOWER_CONFIG[this.selectedTowerType];
        if (this.gold < config.cost) return;

        // Получаем позицию
        const rect = this.renderer.domElement.getBoundingClientRect();
        const x = ((this.mouseX || 0) / rect.width) * 2 - 1;
        const y = -((this.mouseY || 0) / rect.height) * 2 + 1;

        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);
        const intersects = raycaster.intersectObject(this.terrain.terrainMesh);

        if (intersects.length === 0) return;

        const position = intersects[0].point;

        // Удалить превью
        if (this.previewTower) {
            this.scene.remove(this.previewTower);
            this.previewTower = null;
        }

        // Создать башню
        const tower = Models.createTower(this.selectedTowerType, 1);
        tower.position.set(position.x, position.y, position.z);

        // Установить userData
        tower.userData = {
            type: this.selectedTowerType,
            config: config,
            level: 1,
            fireTimer: 0,
            target: null,
            update: (delta) => this.updateTower(tower, delta),
            rangeIndicator: null
        };

        this.scene.add(tower);
        this.towers.push(tower);
        this.gold -= config.cost;

        this.audio.playBuild();

        // Добавить индикатор дальности
        this.addRangeIndicator(tower);

        this.ui.updateDisplay();
    }

    addRangeIndicator(tower) {
        const config = tower.userData.config;
        const range = config.range;

        const indicator = new THREE.Mesh(
            new THREE.RingGeometry(range - 0.1, range, 32),
            new THREE.MeshBasicMaterial({
                color: 0x4a9c4a,
                transparent: true,
                opacity: 0.2,
                side: THREE.DoubleSide,
                depthWrite: false,
                blending: THREE.AdditiveBlending
            })
        );
        indicator.rotation.x = -Math.PI / 2;
        indicator.position.y = tower.position.y + 0.1;

        tower.userData.rangeIndicator = indicator;
        tower.add(indicator);
    }

    updateTower(tower, delta) {
        const config = tower.userData.config;
        const effectiveConfig = tower.userData.level === 2
            ? config.upgrade2 || config.upgrade
            : tower.userData.level === 3
            ? config.upgrade2
            : config;

        tower.userData.fireTimer -= delta;

        if (tower.userData.fireTimer <= 0) {
            // Поиск цели
            const target = this.findTarget(tower, effectiveConfig);

            if (target) {
                tower.userData.target = target;
                tower.userData.fireTimer = 1 / effectiveConfig.fireRate;

                // Создание снаряда
                this.fireProjectile(tower, target, effectiveConfig);
                this.audio.playShoot(tower.userData.type);
            }
        }
    }

    findTarget(tower, config) {
        let closest = null;
        let closestDist = Infinity;

        for (const enemy of this.enemies) {
            if (enemy.userData.reachedEnd) continue;

            const dist = tower.position.distanceTo(enemy.position);
            if (dist <= config.range && dist < closestDist) {
                closest = enemy;
                closestDist = dist;
            }
        }

        return closest;
    }

    fireProjectile(tower, target, config) {
        let projectileType;
        if (tower.userData.type === 'arrow') {
            projectileType = tower.userData.level >= 2 ? 'fire_arrow' : 'arrow';
        } else if (tower.userData.type === 'crossbow') {
            projectileType = 'bolt';
        } else {
            projectileType = 'stone';
        }

        const proj = Models.createProjectile(projectileType);
        proj.position.copy(tower.position);
        proj.position.y += 0.5;

        const velocity = new THREE.Vector3();
        velocity.subVectors(target.position, proj.position);
        velocity.normalize();
        velocity.multiplyScalar(config.projectileSpeed);

        proj.userData = {
            type: projectileType,
            damage: config.damage,
            velocity: velocity,
            target: target,
            lifetime: 10,
            speed: config.projectileSpeed,
            burning: config.burningDamage || 0,
            burningDuration: config.burningDuration || 0,
            splashRadius: config.splashRadius || 0,
            update: (delta) => this.updateProjectile(proj, delta)
        };

        this.scene.add(proj);
        this.projectiles.push(proj);
    }

    updateProjectile(proj, delta) {
        // Движение к цели
        const target = proj.userData.target;
        if (!target || target.userData.health <= 0) {
            // Удаляем снаряд
            const index = this.projectiles.indexOf(proj);
            if (index !== -1) {
                this.scene.remove(proj);
                this.projectiles.splice(index, 1);
            }
            return;
        }

        const dir = new THREE.Vector3();
        dir.subVectors(target.position, proj.position);
        const dist = dir.length();

        if (dist < 1.0) {
            // Попадание
            this.damageEnemy(target, proj);

            // Эффект
            const effect = Models.createDamageEffect(proj.position, 0.5);
            effect.userData.life = 0.5;
            this.scene.add(effect);
            this.effects.push(effect);

            // Удаление снаряда
            const index = this.projectiles.indexOf(proj);
            if (index !== -1) {
                this.scene.remove(proj);
                this.projectiles.splice(index, 1);
            }
            return;
        }

        dir.normalize();
        dir.multiplyScalar(proj.userData.speed * delta);
        proj.position.add(dir);

        // Поворот снаряда в направлении полёта
        const angle = Math.atan2(dir.x, dir.z);
        if (proj.userData.type === 'arrow' || proj.userData.type === 'fire_arrow' || proj.userData.type === 'bolt') {
            proj.rotation.z = Math.atan2(dir.y, Math.sqrt(dir.x * dir.x + dir.z * dir.z));
        }
    }

    damageEnemy(enemy, proj) {
        enemy.userData.health -= proj.userData.damage;

        // Показать урон
        this.ui.createFloatingDamage(enemy.position, proj.userData.damage);

        // Огненный урон
        if (proj.userData.burning > 0) {
            enemy.userData.burning = (enemy.userData.burning || 0) + proj.userData.burning;
            enemy.userData.burningDuration = Math.max(
                enemy.userData.burningDuration || 0,
                proj.userData.burningDuration
            );
        }

        // Сplash damage (для катапульты)
        if (proj.userData.splashRadius > 0) {
            for (const other of this.enemies) {
                if (other === enemy) continue;
                const dist = other.position.distanceTo(enemy.position);
                if (dist <= proj.userData.splashRadius) {
                    const splashDamage = Math.max(1, proj.userData.damage * 0.5);
                    other.userData.health -= splashDamage;
                    this.ui.createFloatingDamage(other.position, splashDamage);
                }
            }
        }
    }

    upgradeTower(tower) {
        if (!tower) return;

        const config = tower.userData.config;
        const currentLevel = tower.userData.level;

        if (currentLevel >= 3) return; // Максимум 3 уровня

        let upgradeCost, upgrades;
        if (currentLevel === 1) {
            upgradeCost = config.upgrade.cost;
            upgrades = config.upgrade;
        } else {
            upgradeCost = config.upgrade2.cost;
            upgrades = config.upgrade2;
        }

        if (this.gold < upgradeCost) return;

        this.gold -= upgradeCost;
        tower.userData.level = currentLevel + 1;
        tower.userData.config = { ...config, ...upgrades };

        // Визуальное обновление
        this.updateTowerVisual(tower);

        // Обновление индикатора
        this.ui.updateTowerInfo(tower);

        this.audio.playUpgrade();
    }

    updateTowerVisual(tower) {
        // Добавляем визуальные эффекты для улучшений
        const level = tower.userData.level;

        if (level === 2) {
            // Золотая окантовка
            const stripeGeo = new THREE.CylinderGeometry(1.9, 1.9, 0.1, 16);
            const stripe = new THREE.Mesh(stripeGeo, Models.Materials.gold);
            stripe.position.y = 2;
            tower.add(stripe);
        }

        if (level === 3) {
            // Добавляем светящиеся кристаллы
            for (let i = 0; i < 4; i++) {
                const crystalGeo = new THREE.OctahedronGeometry(0.15, 0);
                const crystal = new THREE.Mesh(crystalGeo, new THREE.MeshStandardMaterial({
                    color: 0x44aaff,
                    emissive: 0x44aaff,
                    emissiveIntensity: 0.5
                }));
                const angle = (i / 4) * Math.PI * 2;
                crystal.position.set(
                    Math.sin(angle) * 2,
                    3,
                    Math.cos(angle) * 2
                );
                tower.add(crystal);
            }
        }
    }

    sellTower(tower) {
        if (!tower) return;

        const refund = Math.floor(tower.userData.config.cost * 0.7);
        this.gold += refund;

        // Удаление индикатора дальности
        if (tower.userData.rangeIndicator) {
            tower.remove(tower.userData.rangeIndicator);
        }

        const index = this.towers.indexOf(tower);
        if (index !== -1) {
            this.scene.remove(tower);
            this.towers.splice(index, 1);
        }

        this.selectedTower = null;
        this.hideTowerInfo();

        this.ui.updateDisplay();
        this.audio.playSell();
    }

    // ===== Ввод =====
    onPointerDown(event) {
        if (this.state !== 'playing') return;

        this.mouseX = event.clientX;
        this.mouseY = event.clientY;

        // Проверка клика по индикатору UI
        if (this.ui.isPointerOverUI) return;

        if (this.paused) return; // В игру можно ставить на паузу только через кнопку

        const rect = this.renderer.domElement.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        const y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);

        // Проверка клика по башне
        const towerIntersects = raycaster.intersectObjects(this.towers, true);
        if (towerIntersects.length > 0) {
            let tower = towerIntersects[0].object;
            while (tower.parent && !tower.userData.type) {
                tower = tower.parent;
            }
            if (tower.userData && tower.userData.type) {
                this.selectTower(tower);
                return;
            }
        }

        // Проверка клика по terrain для размещения
        if (this.selectedTowerType && !this.selectedTower) {
            this.placeTower();
        }
    }

    selectTower(tower) {
        this.selectedTower = tower;
        this.selectedTowerType = null;

        // Удалить превью
        if (this.previewTower) {
            this.scene.remove(this.previewTower);
            this.previewTower = null;
        }

        this.showTowerInfo(tower);
    }

    hideTowerInfo() {
        document.getElementById('towerInfoPanel')?.classList.add('hidden');
        this.selectedTower = null;
    }

    showTowerInfo(tower) {
        const panel = document.getElementById('towerInfoPanel');
        panel.classList.remove('hidden');

        const config = tower.userData.config;
        const level = tower.userData.level;
        const effectiveConfig = level === 2 ? config.upgrade || config :
                                level === 3 ? config.upgrade2 : config;

        document.getElementById('towerInfoTitle').textContent = config.name;
        document.getElementById('towerInfoDamage').textContent = effectiveConfig.damage;
        document.getElementById('towerInfoRange').textContent = config.range;
        document.getElementById('towerInfoSpeed').textContent = effectiveConfig.fireRate.toFixed(1) + '/сек';
        document.getElementById('towerInfoLevel').textContent = `${level}/3`;

        // Кнопка улучшения
        const upgradeBtn = document.getElementById('btnUpgradeTower');
        if (level < 3) {
            const nextUpgrade = level === 1 ? config.upgrade : config.upgrade2;
            upgradeBtn.textContent = `Улучшить (${nextUpgrade.cost})`;
            upgradeBtn.disabled = this.gold < nextUpgrade.cost;
            upgradeBtn.onclick = () => this.upgradeTower(tower);
        } else {
            upgradeBtn.textContent = 'Максимум';
            upgradeBtn.disabled = true;
        }

        // Кнопка продажи
        const sellBtn = document.getElementById('btnSellTower');
        const refund = Math.floor(config.cost * 0.7 * (1 + level * 0.3));
        sellBtn.textContent = `Продать (${refund})`;
        sellBtn.onclick = () => this.sellTower(tower);
    }

    onKeyDown(event) {
        if (event.code === 'Space') {
            event.preventDefault();
            this.togglePause();
        }
    }

    togglePause() {
        if (this.state !== 'playing') return;

        this.paused = !this.paused;
        document.getElementById('btnPause').textContent = this.paused ? '▶ Продолжить' : '⏸ Пауза';

        if (this.paused) {
            this.audio.playPause();
        }
    }

    // ===== Сообщения =====
    showMessage(title, text, callback) {
        const overlay = document.getElementById('messageOverlay');
        const titleEl = document.getElementById('messageTitle');
        const textEl = document.getElementById('messageText');
        const okBtn = document.getElementById('btnMessageOk');

        titleEl.textContent = title;
        textEl.textContent = text;

        okBtn.onclick = () => {
            overlay.classList.add('hidden');
            if (callback) callback();
        };

        overlay.classList.remove('hidden');
    }

    // ===== Обновление UI =====
    updateDisplay() {
        this.ui.updateDisplay();
    }

    cycleGameSpeed() {
        const speeds = [1, 1.5, 2];
        const currentIndex = speeds.indexOf(this.gameSpeed);
        this.gameSpeed = speeds[(currentIndex + 1) % speeds.length];
        document.getElementById('btnSpeed').textContent = `Скорость ${this.gameSpeed}x`;
    }

    showSettings() {
        document.getElementById('settingsMenu').classList.remove('hidden');
        document.getElementById('mainMenu').classList.add('hidden');

        document.getElementById('toggleSound').addEventListener('change', () => {
            this.soundEnabled = document.getElementById('toggleSound').checked;
            this.audio.setEnabled(this.soundEnabled);
        }, { once: true });

        document.getElementById('toggleMusic').addEventListener('change', () => {
            // Без музыки согласно требованиям
        }, { once: true });

        document.getElementById('volumeSlider').addEventListener('input', (e) => {
            this.audio.setVolume(e.target.value / 100);
        }, { once: true });

        document.getElementById('cameraSensitivity').addEventListener('input', (e) => {
            this.controls.rotateSpeed = e.target.value / 50;
        }, { once: true });
    }

    showInstructions() {
        document.getElementById('instructionsMenu').classList.remove('hidden');
        document.getElementById('mainMenu').classList.add('hidden');
    }

}

window.Game = Game;

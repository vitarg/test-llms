// ===== Пользовательский интерфейс =====
import { TOWER_CONFIG, ENEMY_CONFIG } from './Campaign.js';

export class UI {
    constructor(game) {
        this.game = game;
        this.isPointerOverUI = false;
        this.floatingDamages = [];
        this.damageId = 0;

        this.init();
    }

    init() {
        // Обработчики кнопок
        this.setupTowerButtons();
        this.setupControlButtons();
        this.setupMenuButtons();
        this.setupWavePreviewButton();

        // Отслеживание наведения курсора на UI
        this.setupPointerTracking();
    }

    setupTowerButtons() {
        const towerButtons = document.querySelectorAll('.tower-btn');
        towerButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const type = btn.dataset.tower;
                this.game.selectTowerType(type);
                this.updateTowerPaletteSelection(btn);
            });
        });
    }

    setupControlButtons() {
        const btnWave = document.getElementById('btnWave');
        btnWave.addEventListener('click', (e) => {
            e.stopPropagation();
            this.game.startNextWave();
        });

        const btnPause = document.getElementById('btnPause');
        btnPause.addEventListener('click', (e) => {
            e.stopPropagation();
            this.game.togglePause();
        });

        const btnSpeed = document.getElementById('btnSpeed');
        btnSpeed.addEventListener('click', (e) => {
            e.stopPropagation();
            this.game.cycleGameSpeed();
        });

        const btnUpgrade = document.getElementById('btnUpgradeTower');
        btnUpgrade.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.game.selectedTower) {
                this.game.upgradeTower(this.game.selectedTower);
            }
        });

        const btnSell = document.getElementById('btnSellTower');
        btnSell.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.game.selectedTower) {
                this.game.sellTower(this.game.selectedTower);
            }
        });
    }

    setupMenuButtons() {
        // Campaign
        const btnCampaign = document.getElementById('btnCampaign');
        btnCampaign.addEventListener('click', () => this.game.showCampaignMenu());

        // Level select
        const btnLevelSelect = document.getElementById('btnLevelSelect');
        btnLevelSelect.addEventListener('click', () => this.game.showLevelSelect());

        // Settings
        const btnSettings = document.getElementById('btnSettings');
        btnSettings.addEventListener('click', () => this.game.showSettings());

        // Instructions
        const btnInstructions = document.getElementById('btnInstructions');
        btnInstructions.addEventListener('click', () => this.game.showInstructions());

        // Back buttons
        document.getElementById('btnBackToMain').addEventListener('click', () => this.backToMainMenu());
        document.getElementById('btnBackToMain2').addEventListener('click', () => this.backToMainMenu());
        document.getElementById('btnBackToMain3').addEventListener('click', () => this.backToMainMenu());
        document.getElementById('btnBackToMain4').addEventListener('click', () => this.backToMainMenu());

        // Message button
        document.getElementById('btnMessageOk').addEventListener('click', () => {
            document.getElementById('messageOverlay').classList.add('hidden');
        });

        // Wave preview close
        document.getElementById('btnCloseWavePreview').addEventListener('click', () => {
            document.getElementById('wavePreview').classList.add('hidden');
        });
    }

    setupWavePreviewButton() {
        // Отображение информации о волне при наведении
    }

    setupPointerTracking() {
        const canvas = document.getElementById('threeCanvas');

        canvas.addEventListener('mouseenter', () => {
            this.isPointerOverUI = false;
        });

        // Отслеживание движения мыши для превью башни
        canvas.addEventListener('mousemove', (e) => {
            this.game.mouseX = e.clientX;
            this.game.mouseY = e.clientY;

            if (this.game.selectedTowerType && this.game.previewTower && !this.game.paused) {
                this.game.updatePlacementPreview();
            }
        });

        // Проверка наведения на UI элементы
        const uiElements = [
            'hud', 'towerPalette', 'hudControls', 'hudTop',
            'towerInfoPanel', 'wavePreview', 'messageOverlay',
            'menuOverlay', 'levelList'
        ];

        uiElements.forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('mouseenter', () => {
                    this.isPointerOverUI = true;
                });
                el.addEventListener('mouseleave', () => {
                    this.isPointerOverUI = false;
                });
            }
        });
    }

    backToMainMenu() {
        this.game.showMainMenu();
    }

    // ===== Обновление дисплеев =====
    updateDisplay() {
        document.getElementById('goldDisplay').textContent = this.game.gold;

        const healthPercent = (this.game.currentHealth / this.game.maxHealth) * 100;
        document.getElementById('healthBarFill').style.width = `${healthPercent}%`;
        document.getElementById('healthDisplay').textContent =
            `${this.game.currentHealth}/${this.game.maxHealth}`;

        document.getElementById('waveDisplay').textContent =
            `${this.game.currentWave}/${this.game.totalWaves}`;
    }

    updateTowerPaletteSelection(selectedBtn) {
        // Сбросить все выделения
        document.querySelectorAll('.tower-btn').forEach(btn => {
            btn.classList.remove('selected');
        });

        // Выделить выбранную
        selectedBtn.classList.add('selected');
    }

    // ===== Инфо панель башни =====
    showTowerInfo(tower) {
        const panel = document.getElementById('towerInfoPanel');
        panel.classList.remove('hidden');

        const config = tower.userData.config;
        const level = tower.userData.level;
        const effectiveConfig = level === 2 ? config.upgrade : 
                                level === 3 ? config.upgrade2 : null;

        document.getElementById('towerInfoTitle').textContent = config.name;
        document.getElementById('towerInfoDamage').textContent =
            effectiveConfig ? effectiveConfig.damage : config.damage;
        document.getElementById('towerInfoRange').textContent = config.range;
        document.getElementById('towerInfoSpeed').textContent =
            `${effectiveConfig ? effectiveConfig.fireRate.toFixed(1) : config.fireRate.toFixed(1)}/сек`;
        document.getElementById('towerInfoLevel').textContent = `${level}/3`;
    }

    hideTowerInfo() {
        document.getElementById('towerInfoPanel').classList.add('hidden');
    }

    // ===== Wave preview =====
    updateWavePreview(wave) {
        const panel = document.getElementById('wavePreview');
        panel.classList.remove('hidden');

        document.getElementById('wavePreviewTitle').textContent = `${wave.name}`;

        const enemiesContainer = document.getElementById('wavePreviewEnemies');
        enemiesContainer.innerHTML = '';

        for (const group of wave.enemies) {
            const enemyConfig = ENEMY_CONFIG[group.type];
            if (!enemyConfig) continue;

            const enemyDiv = document.createElement('div');
            enemyDiv.className = 'enemy-preview';
            enemyDiv.innerHTML = `
                <div class="enemy-icon">${enemyConfig.icon}</div>
                <div class="enemy-info">
                    <div>${enemyConfig.name}</div>
                </div>
                <div class="enemy-count">${group.count} шт</div>
            `;
            enemiesContainer.appendChild(enemyDiv);
        }

        // Скрыть через несколько секунд
        setTimeout(() => {
            panel.classList.add('hidden');
        }, 8000);
    }

    // ===== Число урона (плавающий текст) =====
    createFloatingDamage(position, damage) {
        // Создаём элемент на экране
        const damageEl = document.createElement('div');
        damageEl.className = 'floating-damage';
        damageEl.textContent = `-${damage}`;
        damageEl.style.cssText = `
            position: fixed;
            color: #ff4444;
            font-weight: bold;
            font-size: 1.1rem;
            text-shadow: 1px 1px 2px rgba(0,0,0,0.8);
            pointer-events: none;
            z-index: 100;
            transition: transform 0.8s ease-out, opacity 0.8s ease-out;
        `;

        // Проекция 3D позиции на экран
        const screenPos = this.projectToScreen(position);
        damageEl.style.left = `${screenPos.x}px`;
        damageEl.style.top = `${screenPos.y}px`;

        document.body.appendChild(damageEl);

        // Анимация
        setTimeout(() => {
            damageEl.style.transform = 'translateY(-50px)';
            damageEl.style.opacity = '0';
        }, 10);

        // Удаление
        setTimeout(() => {
            if (damageEl.parentNode) {
                damageEl.parentNode.removeChild(damageEl);
            }
        }, 800);
    }

    createDamageNumber(position, damage) {
        this.createFloatingDamage(position, damage);
    }

    projectToScreen(position) {
        const game = this.game;
        const vector = new (window.THREE || {}).Vector3();

        // Используем Three.js для проекции
        if (window.THREE && game.camera) {
            vector.copy(position);
            vector.project(game.camera);
            return {
                x: (vector.x + 1) / 2 * window.innerWidth,
                y: (-(vector.y - 1) / 2) * window.innerHeight
            };
        }

        // Резервный вариант - возвращаем центр экрана
        return {
            x: window.innerWidth / 2,
            y: window.innerHeight / 2
        };
    }

    // ===== Уведомления =====
    showNotification(title, message, duration = 4000) {
        const notification = document.createElement('div');
        notification.className = 'notification';
        notification.innerHTML = `
            <div class="notification-title">${title}</div>
            <div class="notification-text">${message}</div>
        `;
        notification.style.cssText = `
            position: fixed;
            top: 70px;
            right: 20px;
            background: linear-gradient(145deg, #2a2a3a, #3a3a4a);
            border: 1px solid #8b7d6b;
            border-radius: 8px;
            padding: 12px 20px;
            max-width: 300px;
            z-index: 1000;
            box-shadow: 0 4px 20px rgba(0,0,0,0.4);
            animation: slideIn 0.3s ease;
        `;

        document.body.appendChild(notification);

        setTimeout(() => {
            notification.style.opacity = '0';
            notification.style.transition = 'opacity 0.5s ease';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 500);
        }, duration);
    }

    updateHUD() {
        this.updateDisplay();
    }

    showHUD() {
        document.getElementById('hud').classList.remove('hidden');
    }

    hideHUD() {
        document.getElementById('hud').classList.add('hidden');
    }
}

import * as THREE from 'three';
import { Engine } from './game/engine.js';
import { World } from './game/world.js';
import { Economy } from './game/economy.js';
import { UI } from './game/ui.js';
import { AudioManager } from './game/audio.js';
import { Enemy, Tower, Projectile } from './game/entities.js';

class Game {
    constructor() {
        this.canvas = document.getElementById('canvas');
        this.engine = new Engine(this.canvas);
        this.world = new World(this.engine);
        this.economy = new Economy(() => this.ui.update(this.economy, this.currentWave));
        this.audio = new AudioManager();
        this.ui = new UI(this);

        this.towers = [];
        this.enemies = [];
        this.projectiles = [];
        this.currentWave = 0;
        this.isPaused = false;
        this.placementMode = null; 
        this.isCampaignComplete = false;
        this.isWaveInProgress = false;

        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        this.setupEventListeners();
        this.world.loadLevel(0);
        this.ui.setHUDVisible(true);
        this.ui.update(this.economy, this.currentWave);

        this.lastTime = performance.now();
    }

    setupEventListeners() {
        window.addEventListener('mousedown', (e) => this.onMouseDown(e));
        window.addEventListener('mousemove', (e) => this.onMouseMove(e));
        window.addEventListener('wheel', (e) => this.onMouseWheel(e), { passive: true });
        window.addEventListener('contextmenu', (e) => e.preventDefault());

        window.addEventListener('keydown', (e) => {
            if (e.code === 'Space') this.togglePause();
        });

        // Audio initialization on first click
        window.addEventListener('click', () => {
            this.audio.init();
        }, { once: true });
    }

    onMouseDown(e) {
        if (e.target.closest('#ui-layer') || e.target.closest('#modal-overlay')) return;

        this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

        this.raycaster.setFromCamera(this.mouse, this.engine.camera);

        if (this.placementMode) {
            this.handlePlacement();
        } else {
            this.handleSelection();
        }
    }

    onMouseMove(e) {
        if (e.buttons === 2) { 
            this.engine.controls.rotation -= e.movementX * 0.005;
        }
    }

    onMouseWheel(e) {
        this.engine.controls.zoom = Math.max(0.5, Math.min(3, this.engine.controls.zoom + e.deltaY * 0.001));
    }

    handlePlacement() {
        const intersects = this.raycaster.intersectObjects(this.engine.scene.children, true);
        const groundIntersect = intersects.find(i => 
            i.object.geometry.type === 'PlaneGeometry' || 
            i.object.geometry.type === 'TubeGeometry'
        );

        if (groundIntersect) {
            const pos = groundIntersect.point.clone();
            pos.y = 0.5; 

            const cost = this.getTowerCost(this.placementMode);
            if (this.economy.spendGold(cost)) {
                const tower = new Tower(this.engine.scene, this.placementMode, pos, this);
                this.towers.push(tower);
                this.placementMode = null;
                this.ui.setBuildMenuVisible(false);
                this.audio.playHit();
            }
        }
    }

    handleSelection() {
        const intersects = this.raycaster.intersectObjects(this.towers.map(t => t.group), true);
        if (intersects.length > 0) {
            let obj = intersects[0].object;
            while (obj.parent && !this.towers.find(t => t.group === obj)) {
                obj = obj.parent;
            }
            const tower = this.towers.find(t => t.group === obj);
            if (tower) {
                this.upgradeTower(tower);
            }
        }
    }

    getTowerCost(type) {
        if (type === 'archer') return 50;
        if (type === 'musket') return 120;
        if (type === 'cannon') return 250;
        return 0;
    }

    setPlacementMode(type) {
        this.placementMode = type;
        this.ui.setBuildMenuVisible(false);
    }

    togglePause() {
        this.isPaused = !this.isPaused;
        this.ui.elements.btnPause.textContent = this.isPaused ? "Resume" : "Pause";
    }

    async startWave() {
        if (this.isPaused || this.isWaveInProgress) return;
        this.isWaveInProgress = true;
        this.currentWave++;
        this.ui.update(this.economy, this.currentWave);
        
        const waveData = this.world.currentLevel.waves[this.currentWave - 1];
        if (!waveData) {
            this.isWaveInProgress = false;
            this.finishLevel();
            return;
        }

        for (let i = 0; i < waveData.count; i++) {
            if (this.isPaused) {
                while(this.isPaused) await new Promise(r => setTimeout(r, 100));
            }
            const enemy = new Enemy(
                this.engine.scene, 
                waveData.enemyType, 
                this.world.currentLevel.path,
                this.settlement,
                50
            );
            enemy.onReached = () => {
                this.economy.addGold(enemy.reward);
                this.audio.playHit();
            };
            this.enemies.push(enemy);
            await new Promise(r => setTimeout(r, waveData.interval * 1000));
        }

        const checkInterval = setInterval(() => {
            if (this.enemies.length === 0) {
                this.isWaveInProgress = false;
                clearInterval(checkInterval);
                this.economy.addGold(30); 
                this.ui.update(this.economy, this.currentWave);
                
                if (this.currentWave >= this.world.currentLevel.waves.length) {
                    this.finishLevel();
                }
            }
        }, 1000);
    }

    spawnProjectile(startPos, target, damage, speed, color, onHit) {
        const p = new Projectile(this.engine.scene, startPos, target, damage, speed, color, onHit);
        this.projectiles.push(p);
        this.audio.playShot();
    }

    upgradeTower(tower) {
        const cost = 100; 
        if (this.economy.spendGold(cost)) {
            tower.upgrade();
            this.audio.playHit();
        }
    }

    finishLevel() {
        this.isCampaignComplete = true;
        this.ui.showModal("Victory!", "Level Complete!");
    }

    nextLevel() {
        if (this.world.currentLevelIndex < this.world.levels.length - 1) {
            this.world.loadLevel(this.world.currentLevelIndex + 1);
            this.resetGameState();
        }
    }

    restartLevel() {
        this.world.loadLevel(this.world.currentLevelIndex);
        this.resetGameState();
    }

    resetGameState() {
        this.towers = [];
        this.enemies = [];
        this.projectiles = [];
        this.currentWave = 0;
        this.isCampaignComplete = false;
        this.isWaveInProgress = false;
        this.economy = new Economy(() => this.ui.update(this.economy, this.currentWave));
        this.ui.update(this.economy, this.currentWave);
    }

    isCampaignComplete() {
        return this.isCampaignComplete;
    }

    get settlement() {
        if (!this.settlement) {
            this.settlement = {
                reduceHealth: (dmg) => {
                    const remaining = this.economy.reduceHealth(dmg);
                    if (remaining <= 0) {
                        this.ui.showModal("Defeat!", "The settlement has fallen.");
                    }
                }
            };
        }
        return this.settlement;
    }

    loop(now) {
        const delta = (now - this.lastTime) / 1000;
        this.lastTime = now;

        if (!this.isPaused) {
            this.update(delta, now);
        }

        this.engine.updateCamera();
        this.engine.render();

        requestAnimationFrame((t) => this.loop(t));
    }

    update(delta, now) {
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const enemy = this.enemies[i];
            enemy.update(delta);
            if (!enemy.alive) {
                this.enemies.splice(i, 1);
            }
        }

        for (const tower of this.towers) {
            tower.update(delta, now, this.enemies);
        }

        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            p.update(delta);
            if (p.isDead) {
                this.projectiles.splice(i, 1);
            }
        }
    }
}

const game = new Game();
game.loop(performance.now());

document.getElementById('btn-start-wave').addEventListener('click', () => game.startWave());
document.getElementById('btn-pause').addEventListener('click', () => game.togglePause());
document.getElementById('btn-next-level').addEventListener('click', () => game.nextLevel());
document.getElementById('btn-restart').addEventListener('click', () => game.restartLevel());

document.addEventListener('click', (e) => {
    const btn = e.target.closest('.build-btn');
    if (btn) {
        game.setPlacementMode(btn.dataset.type);
    }
});

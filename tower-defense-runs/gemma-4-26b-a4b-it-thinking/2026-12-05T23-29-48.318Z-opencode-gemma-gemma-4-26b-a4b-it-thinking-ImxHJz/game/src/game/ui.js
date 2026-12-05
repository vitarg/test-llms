import { Economy } from './economy.js';
import { AudioManager } from './audio.js';

export class UI {
    constructor(game) {
        this.game = game;
        this.elements = {
            gold: document.getElementById('gold-val'),
            hp: document.getElementById('hp-val'),
            wave: document.getElementById('wave-val'),
            hud: document.getElementById('hud'),
            buildMenu: document.getElementById('build-menu'),
            waveControl: document.getElementById('wave-control'),
            btnStartWave: document.getElementById('btn-start-wave'),
            btnPause: document.getElementById('btn-pause'),
            modalOverlay: document.getElementById('modal-overlay'),
            modalTitle: document.getElementById('modal-title'),
            modalText: document.getElementById('modal-text'),
            btnNextLevel: document.getElementById('btn-next-level'),
            btnRestart: document.getElementById('btn-restart')
        };

        this.setupEventListeners();
    }

    update(economy, wave) {
        this.elements.gold.textContent = Math.floor(economy.gold);
        this.elements.hp.textContent = Math.floor(economy.getHpPercentage());
        this.elements.wave.textContent = wave;

        if (economy.hp <= 0) {
            this.showModal("Defeat!", "The settlement has fallen.");
        } else if (this.game.isCampaignComplete()) {
            this.showModal("Victory!", "You have defended the settlement!");
        }
    }

    setupEventListeners() {
        this.elements.btnStartWave.addEventListener('click', () => this.game.startWave());
        this.elements.btnPause.addEventListener('click', () => this.game.togglePause());

        // Build buttons
        const buildButtons = document.querySelectorAll('.build-btn');
        buildButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                const type = btn.dataset.type;
                this.game.setPlacementMode(type);
            });
        });

        this.elements.btnNextLevel.addEventListener('click', () => {
            this.hideModal();
            this.game.nextLevel();
        });

        this.elements.btnRestart.addEventListener('click', () => {
            this.hideModal();
            this.game.restartLevel();
        });
    }

    showModal(title, text) {
        this.elements.modalTitle.textContent = title;
        this.elements.modalText.textContent = text;
        this.elements.modalOverlay.classList.remove('hidden');
        this.game.isPaused = true;
    }

    hideModal() {
        this.elements.modalOverlay.classList.add('hidden');
    }

    setHUDVisible(visible) {
        if (visible) this.elements.hud.classList.remove('hidden');
        else this.elements.hud.classList.add('hidden');
    }

    setBuildMenuVisible(visible) {
        if (visible) this.elements.buildMenu.classList.remove('hidden');
        else this.elements.buildMenu.classList.add('hidden');
    }
}

// ===== Точка входа =====
import * as THREE from '../lib/three.min.js';
import { Game } from './Game.js';

// Доступ для UI.js
window.THREE = THREE;

// Инициализация после загрузки DOM
document.addEventListener('DOMContentLoaded', () => {
    console.log('Инициализация игры...');

    // Создаём игру
    const game = new Game('gameContainer');

    // Сохраняем ссылку для доступа из UI
    window.gameInstance = game;
});

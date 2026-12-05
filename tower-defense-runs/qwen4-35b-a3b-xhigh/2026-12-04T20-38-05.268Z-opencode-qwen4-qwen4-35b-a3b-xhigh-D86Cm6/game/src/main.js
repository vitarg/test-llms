import { Game } from './game.js';

// Точка входа. Даём браузеру нарисовать экран загрузки, затем строим мир.
const app = document.getElementById('app');

setTimeout(() => {
  try {
    window.game = new Game(app);
  } catch (err) {
    console.error(err);
    const loading = document.getElementById('loading');
    if (loading) {
      loading.innerHTML = `<div style="max-width:520px;text-align:center;line-height:1.5">
        <b>Не удалось запустить игру.</b><br>${String(err && err.message ? err.message : err)}<br><br>
        Проверьте, что браузер поддерживает WebGL 2.</div>`;
    }
  }
}, 60);
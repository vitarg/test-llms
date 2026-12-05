import { TOWER_TYPES } from './towers.js';
import { ENEMY_TYPES } from './enemies.js';
import { waveComposition, waveSpawnPaths } from './levels.js';

// Весь DOM-интерфейс: верхняя панель, панель волны, стройка, башня, модалки, тосты.

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(game) {
    this.game = game;
    this.el = {
      topbar: $('topbar'),
      levelName: $('tb-level-name'),
      levelSub: $('tb-level-sub'),
      aulBar: $('aul-bar'),
      aulText: $('aul-text'),
      money: $('money-text'),
      wave: $('wave-text'),
      btnPause: $('btn-pause'),
      btnSpeed: $('btn-speed'),
      btnSound: $('btn-sound'),
      btnHelp: $('btn-help'),
      btnLevels: $('btn-levels'),
      wavePanel: $('wave-panel'),
      waveTitle: $('wave-title'),
      wavePreview: $('wave-preview'),
      waveSpawns: $('wave-spawns'),
      btnStart: $('btn-start-wave'),
      waveProgressWrap: $('wave-progress-wrap'),
      waveProgress: $('wave-progress'),
      waveProgressLabel: $('wave-progress-label'),
      buildbar: $('buildbar'),
      buildCards: $('build-cards'),
      towerPanel: $('tower-panel'),
      tpName: $('tp-name'),
      tpLevel: $('tp-level'),
      tpStats: $('tp-stats'),
      tpUpgrade: $('tp-upgrade'),
      tpSell: $('tp-sell'),
      tpClose: $('tp-close'),
      toasts: $('toasts'),
      floaters: $('floaters'),
      vignette: $('damage-vignette'),
      modalRoot: $('modal-root'),
      modalTitle: $('modal-title'),
      modalBody: $('modal-body'),
      modalButtons: $('modal-buttons'),
      loading: $('loading'),
      controlsHint: $('controls-hint')
    };

    this.el.btnPause.addEventListener('click', () => game.togglePause());
    this.el.btnSpeed.addEventListener('click', () => game.toggleSpeed());
    this.el.btnSound.addEventListener('click', () => game.toggleSound());
    this.el.btnHelp.addEventListener('click', () => this.showHelp());
    this.el.btnLevels.addEventListener('click', () => game.showLevelSelect());
    this.el.btnStart.addEventListener('click', () => game.startWave());
    this.el.tpClose.addEventListener('click', () => game.selectTower(null));
    this.el.tpSell.addEventListener('click', () => game.sellSelected());

    this._buildCards();
    this._pauseBanner = null;
  }

  // ---------- Верхняя панель ----------

  setLevelInfo(level) {
    this.el.levelName.textContent = `Уровень ${level.id}. ${level.name}`;
    this.el.levelSub.textContent = level.sub;
  }

  updateTopbar() {
    const g = this.game;
    this.el.money.textContent = Math.floor(g.money);
    const frac = Math.max(0, g.aulHp / g.aulMaxHp);
    this.el.aulBar.style.width = `${frac * 100}%`;
    this.el.aulBar.style.background = frac > 0.5
      ? 'linear-gradient(180deg,#8fce6a,#4f9138)'
      : frac > 0.25
        ? 'linear-gradient(180deg,#e8b45a,#b07a2a)'
        : 'linear-gradient(180deg,#e07a5a,#a33a2a)';
    this.el.aulText.textContent = `${Math.max(0, Math.ceil(g.aulHp))}/${g.aulMaxHp}`;
    this.el.wave.textContent = `${g.waveIndex}/${g.waveCount}`;
    this.el.btnPause.textContent = g.paused ? '▶' : '⏸';
    this.el.btnPause.classList.toggle('on', g.paused);
    this.el.btnSpeed.textContent = `${g.speed}×`;
    this.el.btnSpeed.classList.toggle('on', g.speed > 1);
    this.el.btnSound.textContent = g.soundOn ? '🔊' : '🔇';
    this.el.btnSound.classList.toggle('on', !g.soundOn);
  }

  setPaused(paused) {
    if (paused && !this._pauseBanner) {
      const d = document.createElement('div');
      d.id = 'pause-banner';
      d.className = 'panel';
      d.innerHTML = `<div class="pb-title">Пауза</div>
        <div class="pb-sub">Бой остановлен. Постройка и улучшение недоступны.<br>Пробел — продолжить.</div>`;
      document.body.appendChild(d);
      this._pauseBanner = d;
    } else if (!paused && this._pauseBanner) {
      this._pauseBanner.remove();
      this._pauseBanner = null;
    }
  }

  // ---------- Панель волны ----------

  renderWavePanel() {
    const g = this.game;
    const level = g.level;
    if (g.phase === 'intermission') {
      const next = g.waveIndex + 1;
      this.el.waveTitle.textContent = `Волна ${next} из ${g.waveCount}`;
      const wave = level.waves[g.waveIndex]; // waveIndex = уже пройдено
      const comp = waveComposition(wave);
      let rows = '';
      for (const [typeKey, count] of Object.entries(comp)) {
        const def = ENEMY_TYPES[typeKey];
        rows += `<div class="wave-row"><span class="w-ico">${def.icon}</span>
          <span>${def.name}</span><span class="w-cnt">×${count}</span></div>`;
      }
      this.el.wavePreview.innerHTML = rows;
      const pathIdx = waveSpawnPaths(wave);
      this.el.waveSpawns.innerHTML = 'Откуда: ' + pathIdx
        .map((i) => `<b>${level.paths[i].name}</b>`)
        .join(', ');
      this.el.btnStart.disabled = false;
      this.el.btnStart.classList.toggle('pulse', g.waveIndex === 0 && !g._wave1Started);
      this.el.waveProgressWrap.classList.add('hidden');
      this.el.wavePanel.classList.remove('hidden');
    } else {
      this.el.waveTitle.textContent = `Волна ${g.waveIndex} из ${g.waveCount}`;
      this.el.wavePreview.innerHTML = '';
      this.el.waveSpawns.innerHTML = '';
      this.el.btnStart.disabled = true;
      this.el.btnStart.classList.remove('pulse');
      this.el.waveProgressWrap.classList.remove('hidden');
    }
  }

  updateWaveProgress(done, total) {
    this.el.waveProgress.style.width = `${total ? (done / total) * 100 : 0}%`;
    this.el.waveProgressLabel.textContent = `Волна идёт… осталось ${Math.max(0, total - done)}`;
  }

  // ---------- Стройка ----------

  _buildCards() {
    this.el.buildCards.innerHTML = '';
    this._cardEls = {};
    for (const [key, def] of Object.entries(TOWER_TYPES)) {
      const card = document.createElement('div');
      card.className = 'build-card';
      card.innerHTML = `
        <div class="bc-key">${def.hotkey}</div>
        <div class="bc-ico">${def.icon}</div>
        <div class="bc-name">${def.name}</div>
        <div class="bc-cost">🪙 ${def.cost}</div>
        <div class="bc-desc">${def.desc}</div>`;
      card.addEventListener('click', () => this.game.selectBuildType(key));
      this.el.buildCards.appendChild(card);
      this._cardEls[key] = card;
    }
  }

  updateBuildCards() {
    const g = this.game;
    for (const [key, def] of Object.entries(TOWER_TYPES)) {
      const card = this._cardEls[key];
      card.classList.toggle('selected', g.buildType === key);
      card.classList.toggle('disabled', g.money < def.cost);
    }
    this.el.buildbar.classList.toggle('hidden', g.phase === 'victory' || g.phase === 'defeat');
  }

  // ---------- Панель башни ----------

  showTowerPanel(tower) {
    const def = TOWER_TYPES[tower.typeKey];
    const s = tower.stats;
    this.el.tpName.textContent = def.icon + ' ' + def.name;
    this.el.tpLevel.textContent = `ур. ${tower.level + 1}`;

    let stats = `Урон: <b>${s.dmg}</b>`;
    if (s.splash) stats += ` · взрыв <b>${s.splash}</b>`;
    if (s.cavMult) stats += ` · по коннице <b>×${s.cavMult}</b>`;
    stats += `<br>Темп: <b>${(1 / s.rate).toFixed(1)}</b> в сек · Дальность: <b>${s.range}</b>`;
    this.el.tpStats.innerHTML = stats;

    if (tower.canUpgrade) {
      const next = def.levels[tower.level + 1];
      this.el.tpUpgrade.innerHTML = `
        <div class="up-title">Улучшение: ${next.upName} — <span class="up-cost">🪙 ${next.upCost}</span></div>
        <div>${next.upDesc}</div>
        <div style="margin-top:6px"><button id="tp-upgrade-btn" style="width:100%;padding:7px;border-radius:7px;border:1px solid #8a6a24;background:linear-gradient(180deg,#ffd769,#d9a53c);color:#1c1608;font-weight:700;cursor:pointer">Улучшить</button></div>`;
      const btn = this.el.tpUpgrade.querySelector('#tp-upgrade-btn');
      btn.disabled = this.game.money < next.upCost || this.game.paused;
      btn.addEventListener('click', () => this.game.upgradeSelected());
    } else {
      this.el.tpUpgrade.innerHTML = `<div class="up-title">Башня улучшена до предела</div>`;
    }
    this.el.tpSell.textContent = `Продать +${tower.sellValue}`;
    this.el.towerPanel.classList.remove('hidden');
  }

  hideTowerPanel() {
    this.el.towerPanel.classList.add('hidden');
  }

  refreshTowerPanelButtons() {
    const g = this.game;
    const t = g.selectedTower;
    if (!t) return;
    const btn = this.el.tpUpgrade.querySelector('#tp-upgrade-btn');
    if (btn) btn.disabled = g.money < t.upgradeCost || g.paused;
  }

  // ---------- Тосты ----------

  toast(html, duration = 5000) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = html;
    this.el.toasts.appendChild(t);
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 420);
    }, duration);
    return t;
  }

  clearToasts() {
    this.el.toasts.innerHTML = '';
  }

  // ---------- Всплывающий текст ----------

  floater(screenX, screenY, text, cls = 'dmg') {
    const f = document.createElement('div');
    f.className = `floater ${cls}`;
    f.textContent = text;
    f.style.left = `${screenX}px`;
    f.style.top = `${screenY}px`;
    this.el.floaters.appendChild(f);
    setTimeout(() => f.remove(), 1350);
  }

  damageFlash() {
    this.el.vignette.classList.add('show');
    setTimeout(() => this.el.vignette.classList.remove('show'), 120);
  }

  // ---------- Модалки ----------

  modal({ title, body, buttons }) {
    this.el.modalTitle.innerHTML = title;
    this.el.modalBody.innerHTML = body;
    this.el.modalButtons.innerHTML = '';
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.textContent = b.label;
      if (b.primary) btn.className = 'primary';
      btn.addEventListener('click', () => {
        this.hideModal();
        if (b.onClick) b.onClick();
      });
      this.el.modalButtons.appendChild(btn);
    }
    this.el.modalRoot.classList.remove('hidden');
  }

  hideModal() {
    this.el.modalRoot.classList.add('hidden');
  }

  get modalOpen() {
    return !this.el.modalRoot.classList.contains('hidden');
  }

  showHelp() {
    this.game.audio.click();
    let towers = '';
    for (const def of Object.values(TOWER_TYPES)) {
      towers += `<li><b>${def.icon} ${def.name}</b> (🪙${def.cost}) — ${def.desc}</li>`;
    }
    let enemies = '';
    for (const def of Object.values(ENEMY_TYPES)) {
      enemies += `<li><b>${def.icon} ${def.name}</b> — ${def.desc}</li>`;
    }
    this.modal({
      title: 'Как играть',
      body: `
        <p><b>Цель:</b> защищать аул от отрядов Российской империи. Каждый прорвавшийся отряд снижает прочность аула. Если прочность упадёт до нуля — уровень можно переиграть сразу.</p>
        <p><b>Порядок:</b> выбираете башню внизу (или клавиши 1–3), кликаете по свободному месту близ дороги. Перед постройкой видно, достанет ли башня до дороги. Готовую волну можно посмотреть справа и запустить кнопкой «Начать волну». За убийства и за каждую выстоявшую волну дают деньги.</p>
        <p><b>Башни:</b></p><ul>${towers}</ul>
        <p><b>Противник:</b></p><ul>${enemies}</ul>
        <p><b>Управление:</b></p>
        <ul>
          <li>ЛКМ — выбрать башню/построить; ПКМ (удерживая) — вращение камеры</li>
          <li>Колесо — зум; WASD/стрелки — движение камеры; Q/E — поворот; средняя кнопка — панорама</li>
          <li>1–3 — выбор башни; Esc — отмена; Пробел — пауза; F — скорость 1×/2×; M — звук</li>
          <li>Строить и улучшать можно и во время боя, но не на паузе. Клик по готовой башне — её панель (улучшение, продажа, радиус).</li>
        </ul>`,
      buttons: [{ label: 'Понятно', primary: true }]
    });
  }

  loading(done) {
    if (done) this.el.loading.classList.add('done');
  }
}
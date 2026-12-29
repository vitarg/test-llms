// Интерфейс: верхняя панель, карточки башен, превью волн, панель башни,
// оверлеи (поражение/победа/кампания/справка), тосты и баннеры.
import { TOWER_TYPES } from './towers.js';
import { ENEMY_TYPES } from './enemies.js';
import { LEVELS, DEFEAT_HINTS } from './levels.js';

const $ = (id) => document.getElementById(id);

const ICONS = {
  archer: `<svg viewBox="0 0 40 40"><path d="M12 4 Q30 20 12 36" stroke="#8aa84e" stroke-width="3" fill="none"/><line x1="12" y1="4" x2="12" y2="36" stroke="#d8d2c0" stroke-width="1.5"/><line x1="6" y1="20" x2="30" y2="20" stroke="#c9a227" stroke-width="2"/><path d="M30 20 l-5 -3 v6 z" fill="#c9a227"/></svg>`,
  musket: `<svg viewBox="0 0 40 40"><line x1="6" y1="30" x2="34" y2="10" stroke="#5a3d22" stroke-width="4"/><line x1="14" y1="24" x2="36" y2="8" stroke="#3a3f45" stroke-width="2.5"/><rect x="10" y="24" width="7" height="5" rx="1" fill="#6b6f75" transform="rotate(-35 13 26)"/></svg>`,
  stone: `<svg viewBox="0 0 40 40"><path d="M10 30 h20 l-3 6 h-14 z" fill="#2e2a26"/><ellipse cx="20" cy="29" rx="10" ry="3.5" fill="#4a4440"/><path d="M20 8 q6 6 0 12 q-6 -6 0 -12" fill="#ff8c2a"/><path d="M20 14 q3.5 4 0 8 q-3.5 -4 0 -8" fill="#ffd76a"/></svg>`,
};

export class UI {
  constructor(game) {
    this.game = game;
    this.el = {
      levelName: $('level-name'), waveCounter: $('wave-counter'),
      silver: $('silver'),
      hpFill: $('village-hp-fill'), hpText: $('village-hp-text'), hpWrap: $('village-hp-wrap'),
      btnPause: $('btn-pause'), btnSound: $('btn-sound'), btnSpeed: $('btn-speed'),
      btnHelp: $('btn-help'), btnMenu: $('btn-menu'),
      buildCards: $('build-cards'),
      wavePanel: $('wave-panel'), wavePreview: $('wave-preview'), wavePanelTitle: $('wave-panel-title'),
      btnStart: $('btn-start-wave'), waveProgress: $('wave-progress'), waveProgressText: $('wave-progress-text'),
      towerPanel: $('tower-panel'),
      toasts: $('toasts'), banner: $('banner'),
      overlay: $('overlay'), overlayCard: $('overlay-card'),
      tooltip: $('tooltip'),
      loading: $('loading'),
    };
    this._buildCards();
    this.el.btnPause.onclick = () => game.togglePause();
    this.el.btnSound.onclick = () => game.toggleSound();
    this.el.btnSpeed.onclick = () => game.toggleSpeed();
    this.el.btnHelp.onclick = () => this.showHelp();
    this.el.btnMenu.onclick = () => this.showCampaign();
    this.el.btnStart.onclick = () => game.startWave();
    this._bannerTimer = null;
  }

  _buildCards() {
    this.el.buildCards.innerHTML = '';
    this.cards = {};
    let i = 1;
    for (const t of Object.values(TOWER_TYPES)) {
      const card = document.createElement('div');
      card.className = 'build-card';
      card.innerHTML = `
        <div class="card-key">${i}</div>
        <div class="card-icon">${ICONS[t.id]}</div>
        <div class="card-name">${t.name}</div>
        <div class="card-cost"><span class="coin"></span>${t.cost}</div>`;
      card.onclick = () => this.game.selectBuildType(t.id);
      card.onmouseenter = (e) => this.showTooltip(card, `
        <b>${t.name}</b> — <span class="gold">${t.cost} серебра</span><br>
        ${t.desc}<br>
        <span class="dim">Урон: ${t.dmg} · Дальность: ${t.range} · Темп: ${t.rate}/с${t.aoe ? ` · Площадь: ${t.aoe}` : ''}</span>
        ${t.upgrades.map((u, k) => `<br><span class="dim">Улучшение ${k + 1}: ${u.name} (${u.cost}) — ${u.desc}</span>`).join('')}`);
      card.onmouseleave = () => this.hideTooltip();
      this.el.buildCards.appendChild(card);
      this.cards[t.id] = card;
      i++;
    }
  }

  setBuildSelected(typeId) {
    for (const [id, card] of Object.entries(this.cards)) {
      card.classList.toggle('selected', id === typeId);
    }
  }

  setBuildAffordable(silver) {
    for (const [id, card] of Object.entries(this.cards)) {
      card.classList.toggle('disabled', silver < TOWER_TYPES[id].cost);
    }
  }

  setLevelInfo(level, waveNum, waveTotal) {
    this.el.levelName.textContent = `${level.name} · ${level.subtitle}`;
    this.el.waveCounter.textContent = `Волна ${Math.min(waveNum, waveTotal)} / ${waveTotal}`;
  }

  setSilver(n) {
    this.el.silver.textContent = Math.floor(n);
    this.setBuildAffordable(n);
  }

  setVillageHp(cur, max) {
    const frac = Math.max(0, cur / max);
    this.el.hpFill.style.width = `${frac * 100}%`;
    this.el.hpFill.style.background = frac > 0.5 ? '#7ac74f' : (frac > 0.25 ? '#e0a83c' : '#c0392b');
    this.el.hpText.textContent = `${Math.max(0, Math.ceil(cur))} / ${max}`;
    this.el.hpWrap.classList.toggle('hurt', frac < 0.35);
  }

  setWavePreview(wave, waveIndex, totalWaves, canStart) {
    this.el.wavePanelTitle.textContent = `Волна ${waveIndex + 1} из ${totalWaves} — чтойдёт`;
    this.el.wavePreview.innerHTML = '';
    if (wave) {
      for (const g of wave.groups) {
        const def = ENEMY_TYPES[g.type];
        const pathName = this.game.world ? this.game.world.paths.find(p => p.id === g.path)?.name : g.path;
        const chip = document.createElement('div');
        chip.className = 'wave-chip';
        chip.innerHTML = `<span class="chip-dot" style="background:${def.chip}"></span>
          <span class="chip-name">${def.name} ×${g.count}</span>
          <span class="chip-path">${pathName}${this.game.level.paths.find(p => p.id === g.path)?.footOnly ? ' · только пешие' : ''}</span>`;
        chip.title = def.desc;
        this.el.wavePreview.appendChild(chip);
      }
      if (wave.note) {
        const note = document.createElement('div');
        note.className = 'wave-note';
        note.textContent = wave.note;
        this.el.wavePreview.appendChild(note);
      }
    }
    this.el.btnStart.disabled = !canStart;
    this.el.btnStart.textContent = `Начать волну ${waveIndex + 1}`;
    this.el.wavePreview.classList.remove('hidden');
    this.el.btnStart.classList.remove('hidden');
    this.el.waveProgress.classList.add('hidden');
    this.el.wavePanel.classList.remove('hidden');
  }

  setWaveProgress(aliveCount, spawnedLeft) {
    this.el.wavePreview.classList.add('hidden');
    this.el.btnStart.classList.add('hidden');
    this.el.waveProgress.classList.remove('hidden');
    this.el.wavePanel.classList.remove('hidden');
    this.el.waveProgressText.textContent = `В бою: ${aliveCount} · не вышло: ${spawnedLeft}`;
  }

  setStartWaveVisible(v) {
    this.el.wavePanel.classList.toggle('hidden', !v);
  }

  showTowerPanel(tower, silver, paused) {
    const p = this.el.towerPanel;
    const t = TOWER_TYPES[tower.typeId];
    const s = tower.stats;
    const up = tower.nextUpgrade();
    const stars = '★'.repeat(tower.level) + '☆'.repeat(3 - tower.level);
    let upHtml = '';
    if (up) {
      const afford = silver >= up.cost;
      upHtml = `<button id="tp-upgrade" class="tp-btn ${afford && !paused ? '' : 'disabled'}">
        Улучшить: ${up.name} — <span class="gold">${up.cost}</span><br>
        <span class="tp-up-desc">${up.desc}</span></button>`;
    } else {
      upHtml = `<div class="tp-max">Максимальный уровень</div>`;
    }
    p.innerHTML = `
      <div class="tp-head"><b>${t.name}</b> <span class="tp-stars">${stars}</span>
        <button class="tp-close" id="tp-close">✕</button></div>
      <div class="tp-stats">
        <span>Урон: <b>${Math.round(s.dmg)}</b></span>
        <span>Дальность: <b>${s.range.toFixed(1)}</b></span>
        <span>Темп: <b>${s.rate.toFixed(2)}/с</b></span>
        ${s.aoe ? `<span>Площадь: <b>${s.aoe.toFixed(1)}</b></span>` : ''}
      </div>
      ${upHtml}
      <button id="tp-sell" class="tp-btn tp-sell">Разобрать: +<span class="gold">${tower.sellValue}</span></button>
      ${paused ? `<div class="tp-paused">Пауза: улучшения недоступны. Снимите паузу (Пробел).</div>` : ''}`;
    p.classList.remove('hidden');
    p.querySelector('#tp-close').onclick = () => this.game.deselect();
    const upBtn = p.querySelector('#tp-upgrade');
    if (upBtn && up) upBtn.onclick = () => this.game.upgradeTower(tower);
    p.querySelector('#tp-sell').onclick = () => this.game.sellTower(tower);
  }

  hideTowerPanel() {
    this.el.towerPanel.classList.add('hidden');
  }

  showTooltip(anchor, html) {
    const tt = this.el.tooltip;
    tt.innerHTML = html;
    tt.classList.remove('hidden');
    const r = anchor.getBoundingClientRect();
    tt.style.left = `${Math.min(window.innerWidth - 320, Math.max(8, r.left))}px`;
    tt.style.top = `${r.top - tt.offsetHeight - 10}px`;
  }

  hideTooltip() {
    this.el.tooltip.classList.add('hidden');
  }

  toast(text, ms = 3800) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = text;
    this.el.toasts.appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => {
      t.classList.remove('show');
      setTimeout(() => t.remove(), 400);
    }, ms);
  }

  banner(text, ms = 2600) {
    const b = this.el.banner;
    b.textContent = text;
    b.classList.remove('hidden');
    b.classList.add('show');
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => {
      b.classList.remove('show');
      setTimeout(() => b.classList.add('hidden'), 400);
    }, ms);
  }

  setPause(paused) {
    this.el.btnPause.textContent = paused ? '▶' : '⏸';
    this.el.btnPause.classList.toggle('active', paused);
    document.body.classList.toggle('paused', paused);
  }

  setSpeed(speed) {
    this.el.btnSpeed.textContent = speed === 2 ? '2×' : '1×';
    this.el.btnSpeed.classList.toggle('active', speed === 2);
  }

  setSound(on) {
    this.el.btnSound.textContent = on ? '♪' : '♪̶';
    this.el.btnSound.classList.toggle('muted', !on);
  }

  hideLoading() {
    this.el.loading.classList.add('done');
    setTimeout(() => this.el.loading.remove(), 600);
  }

  // ---------- Оверлеи ----------
  _overlay(html) {
    this.el.overlayCard.innerHTML = html;
    this.el.overlay.classList.remove('hidden');
  }

  _closeOverlay() {
    this.el.overlay.classList.add('hidden');
    this.game.onOverlayClosed?.();
  }

  showHelp() {
    this._overlay(`
      <h2>Как держать башни</h2>
      <div class="ov-cols">
        <div>
          <h3>Управление</h3>
          <ul>
            <li><b>ЛКМ</b> — выбрать башню / поставить / улучшить</li>
            <li><b>ПКМ (тянуть)</b> — вращать камеру</li>
            <li><b>Колесо</b> — приближение; <b>WASD/стрелки</b> — движение</li>
            <li><b>1–3</b> — выбор башни для постройки, <b>ESC</b> — отмена</li>
            <li><b>Пробел</b> — пауза (строить и улучшать можно только без паузы)</li>
            <li><b>F</b> — скорость 1×/2×, <b>M</b> — звук, <b>H</b> — справка</li>
          </ul>
          <h3>Порядок боя</h3>
          <ul>
            <li>Смотри превью волны: кто и откуда пойдёт.</li>
            <li>Ставь башни у дороги — кольцо покажет, какую часть дороги она достанет.</li>
            <li>Жми «Начать волну». За каждого врага — серебро, за пережитую волну — выплата.</li>
            <li>Прорвавшийся отряд бьёт по прочности селения. Ноль — карта переигрывается.</li>
          </ul>
        </div>
        <div>
          <h3>Башни</h3>
          <ul>
            <li><b>Лучники</b> — дёшево и скорострельно; против одиночек и на старте.</li>
            <li><b>Аркебузиры</b> — далеко и больно; против толстых, но медленные.</li>
            <li><b>Камнеметы</b> — урон по площади; лучший ответ коннице и толпе.</li>
          </ul>
          <h3>Враги</h3>
          <ul>
            <li><b>Егерь</b> — быстрый, хрупкий.</li>
            <li><b>Пехотинец</b> — основной строй.</li>
            <li><b>Гренадёр</b> — броня: стрелы рикошетят.</li>
            <li><b>Казак / Драгун</b> — конница: быстрая, проходит огонь медленных башен.</li>
            <li><b>Полковник</b> — командир отряда, идёт в последней волне.</li>
          </ul>
        </div>
      </div>
      <button class="ov-btn" id="ov-close">Понятно</button>`);
    this.el.overlayCard.querySelector('#ov-close').onclick = () => this._closeOverlay();
  }

  showBriefing(level, onClose) {
    this._overlay(`
      <h2>${level.name}</h2>
      <div class="ov-sub">${level.subtitle}</div>
      ${level.brief.map(p => `<p>${p}</p>`).join('')}
      <button class="ov-btn" id="ov-close">Принять</button>`);
    this.el.overlayCard.querySelector('#ov-close').onclick = () => {
      this._closeOverlay();
      onClose?.();
    };
  }

  showDefeat(level, breakthroughs, onRetry, onMenu) {
    const rows = Object.entries(breakthroughs).map(([type, info]) => {
      const def = ENEMY_TYPES[type];
      const paths = [...info.paths].map(pid => level.paths.find(p => p.id === pid)?.name || pid).join(', ');
      return `<div class="defeat-row"><span class="chip-dot" style="background:${def.chip}"></span>
        <b>${def.name} ×${info.count}</b> <span class="dim">(${paths})</span><br>
        <span class="defeat-hint">${DEFEAT_HINTS[type] || ''}</span></div>`;
    }).join('');
    this._overlay(`
      <h2 class="red">Селение пало</h2>
      <p>Отряд прорвался к стенам. Вот где оборона не справилась:</p>
      ${rows || '<p>Прорывов не зафиксировано — что-то пошло не так иначе. Попробуй иначе расставить огонь.</p>'}
      <div class="ov-row">
        <button class="ov-btn" id="ov-retry">Переиграть карту</button>
        <button class="ov-btn ghost" id="ov-menu">К кампании</button>
      </div>`);
    this.el.overlayCard.querySelector('#ov-retry').onclick = () => { this._closeOverlay(); onRetry(); };
    this.el.overlayCard.querySelector('#ov-menu').onclick = () => { this._closeOverlay(); onMenu(); };
  }

  showVictory(level, stats, onNext, onMenu, onRetry) {
    const last = level.id >= LEVELS.length;
    this._overlay(`
      <h2 class="gold">Селение выстояло!</h2>
      <p>Отряд империи отбит. ${last ? 'Кампания пройдена — горные башни выстояли… пока.' : 'Горы затихли. Но на перевалах уже собираются новые отряды.'}</p>
      <div class="victory-stats">
        <div>Прочность селения: <b>${stats.hp} / ${level.villageHp}</b></div>
        <div>Потрачено серебра: <b>${stats.spent}</b></div>
        <div>Башен построено: <b>${stats.built}</b></div>
      </div>
      ${last ? '' : `<p class="dim">Открыт уровень «${LEVELS[level.id]?.name}».</p>`}
      <div class="ov-row">
        ${last ? '' : '<button class="ov-btn" id="ov-next">Следующая карта</button>'}
        <button class="ov-btn ghost" id="ov-retry">Переиграть</button>
        <button class="ov-btn ghost" id="ov-menu">К кампании</button>
      </div>`);
    const next = this.el.overlayCard.querySelector('#ov-next');
    if (next) next.onclick = () => { this._closeOverlay(); onNext(); };
    this.el.overlayCard.querySelector('#ov-retry').onclick = () => { this._closeOverlay(); onRetry(); };
    this.el.overlayCard.querySelector('#ov-menu').onclick = () => { this._closeOverlay(); onMenu(); };
  }

  showCampaign(save, onPick) {
    const rows = LEVELS.map(l => {
      const unlocked = save.unlocked >= l.id;
      const best = save.best[l.id];
      return `<div class="camp-row ${unlocked ? '' : 'locked'}">
        <div>
          <b>${l.name}</b> <span class="dim">· ${l.subtitle}</span><br>
          <span class="dim">${unlocked
            ? (best ? `Лучшее: селение ${best.hp}/${l.villageHp} прочности` : 'Не пройдена')
            : 'Закрыта — пройди предыдущую карту'}</span>
        </div>
        <button class="ov-btn small" ${unlocked ? '' : 'disabled'} data-id="${l.id}">
          ${unlocked ? (best ? 'Переиграть' : 'Играть') : '🔒'}</button>
      </div>`;
    }).join('');
    this._overlay(`
      <h2>Кампания «Башни гор»</h2>
      <p class="dim">Вымышленный эпизод: горное селение XIX века держит удар отряда Российской империи. Пехота и конница, три карты.</p>
      ${rows}
      <button class="ov-btn ghost" id="ov-close">Закрыть</button>`);
    this.el.overlayCard.querySelectorAll('[data-id]').forEach(b => {
      b.onclick = () => { this._closeOverlay(); onPick(Number(b.dataset.id)); };
    });
    this.el.overlayCard.querySelector('#ov-close').onclick = () => this._closeOverlay();
  }
}

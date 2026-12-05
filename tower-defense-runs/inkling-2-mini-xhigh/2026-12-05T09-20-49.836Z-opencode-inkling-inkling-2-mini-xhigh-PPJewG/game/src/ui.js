// Интерфейс: HUD, титульный экран, оверлеи.
import { LEVELS, TOWER_TYPES, REWARD_PER_WAVE } from './levels.js';

const SAVE_KEY = 'gorny-rubezh-save-v1';

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw);
    return { ...defaultSave(), ...parsed };
  } catch { return defaultSave(); }
}
function defaultSave() {
  return { unlocked: 1, completed: {}, soundOn: true, seenIntro: false };
}
export function saveGame(state) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { /* не страшно */ }
}

function svgIcon(type) {
  const g = '#caa64f';
  if (type === 'sentry') {
    return `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path d="M17 8 h14 v4 h-2 v4 h2 v20 h-14 v-20 h2 v-4 h-2 z" fill="#5a5346" stroke="${g}" stroke-width="1.4"/><rect x="21.5" y="27" width="5" height="3" fill="${g}"/><line x1="24" y1="12" x2="24" y2="4" stroke="${g}" stroke-width="2.6" stroke-linecap="round"/></svg>`;
  }
  if (type === 'artillery') {
    return `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path d="M15 10 h18 v4 h-3 v5 h3 v19 h-18 v-19 h3 v-5 h-3 z" fill="#4d473c" stroke="${g}" stroke-width="1.4"/><circle cx="13" cy="36" r="3.4" fill="#3a352c" stroke="${g}" stroke-width="1.4"/><circle cx="35" cy="36" r="3.4" fill="#3a352c" stroke="${g}" stroke-width="1.4"/><rect x="14" y="15" width="26" height="5" rx="2" fill="#2a2620" transform="rotate(-18 27 18)"/></svg>`;
  }
  return `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path d="M17 10 h14 v4 h-2 v4 h2 v18 h-14 v-18 h2 v-4 h-2 z" fill="#4d473c" stroke="${g}" stroke-width="1.4"/><line x1="20" y1="9" x2="28" y2="2" stroke="${g}" stroke-width="2" stroke-linecap="round"/><line x1="25" y1="9" x2="33" y2="2.6" stroke="${g}" stroke-width="2" stroke-linecap="round"/><line x1="30" y1="9" x2="38" y2="3.2" stroke="${g}" stroke-width="2" stroke-linecap="round"/></svg>`;
}

export class UI {
  constructor() {
    this.el = (id) => document.getElementById(id);
    this.screenTitle = this.el('screen-title');
    this.screenLevels = this.el('screen-levels');
    this.screenGame = this.el('screen-game');
    this.overlay = this.el('overlay');
    this.overlayPanel = this.el('overlay-panel');
    this.save = loadSave();
    this.callbacks = {};
  }

  on(event, fn) { this.callbacks[event] = fn; }

  // ----- навигация -----
  showTitle() { this.screenTitle.hidden = false; this.screenLevels.hidden = true; this.screenGame.hidden = true; this.overlay.hidden = true; }
  showLevels() { this.screenLevels.hidden = false; this.screenTitle.hidden = true; this.screenGame.hidden = true; this.overlay.hidden = true; }
  showGame() { this.screenTitle.hidden = true; this.screenLevels.hidden = true; this.overlay.hidden = true; this.screenGame.hidden = false; }

  init() {
    this.el('btn-start').addEventListener('click', () => this.callbacks.start?.());
    this.el('btn-continue').addEventListener('click', () => this.callbacks.continue?.());
    this.el('btn-levels').addEventListener('click', () => this.callbacks.levels?.());
    this.el('btn-levels-back').addEventListener('click', () => this.callbacks.levelsBack?.());
    this.el('btn-pause').addEventListener('click', () => this.callbacks.togglePause?.());
    this.el('btn-sound').addEventListener('click', () => this.callbacks.toggleSound?.());
    this.el('btn-menu').addEventListener('click', () => this.callbacks.menu?.());
  }

  refreshTitle() {
    const hasProgress = this.save.unlocked > 1 || Object.keys(this.save.completed).length > 0;
    this.el('btn-continue').hidden = !hasProgress;
  }

  // ----- уровни -----
  refreshLevelsScreen() {
    const container = this.el('level-cards');
    container.innerHTML = '';
    LEVELS.forEach((lv, i) => {
      const unlocked = i < this.save.unlocked;
      const best = this.save.completed[lv.id];
      const card = document.createElement('button');
      card.className = 'level-card' + (unlocked ? '' : ' locked');
      card.innerHTML = `
        <div class="level-badge">${unlocked ? '♜' : '🔒'}</div>
        <div class="level-meta">
          <h3>${i + 1}. ${lv.name}</h3>
          <p>${lv.village} · ${lv.subtitle}</p>
        </div>
        <div class="level-best">${best ? `★ пройти · ${best.hpPct}%` : (unlocked ? 'новый' : 'заперт')}</div>`;
      card.addEventListener('click', () => {
        if (!unlocked) return;
        this.callbacks.selectLevel?.(i);
      });
      container.appendChild(card);
    });
  }

  // ----- HUD состояний -----
  setLevelInfo(level, index, totalWaves) {
    this.el('hud-level').innerHTML = `
      <h2>${index + 1}. ${level.name}</h2>
      <p>${level.village} · волны ${totalWaves}</p>`;
  }
  setFunds(n) { this.el('funds').textContent = n; }
  setHp(cur, max) {
    const pct = Math.max(0, Math.round((cur / max) * 100));
    this.el('hp-text').textContent = `${Math.ceil(cur)} / ${max}`;
    const fill = this.el('hp-fill');
    fill.style.width = pct + '%';
    fill.className = 'hp-fill' + (pct < 30 ? ' low' : pct < 60 ? ' mid' : '');
  }

  setPalette(selectedId, funds) {
    const container = this.el('tower-palette');
    container.innerHTML = '';
    Object.values(TOWER_TYPES).forEach((t, idx) => {
      const card = document.createElement('button');
      card.className = 'tower-card' + (selectedId === t.id ? ' selected' : '') + (funds < t.cost ? ' disabled' : '');
      card.innerHTML = `
        <span class="hotkey">${idx + 1}</span>
        ${svgIcon(t.id)}
        <h3>${t.name}</h3>
        <div class="cost">${t.cost} унц.</div>
        <div class="stats">${t.id === 'sentry' ? 'Средняя дальность' : t.id === 'artillery' ? 'Бьёт по площади' : 'Огневая скорострельность'}</div>`;
      card.addEventListener('click', () => this.callbacks.selectTower?.(t.id));
      container.appendChild(card);
    });
  }

  setWavePanel({ waveIndex, totalWaves, preview, running, afterLast }) {
    const el = this.el('wave-panel');
    if (afterLast) {
      el.innerHTML = `<h3>Кампания</h3><div class="wave-info">Последняя волна завершена.</div>`;
      return;
    }
    const chips = [];
    for (const g of preview.groups) {
      const name = g.type === 'cavalry' ? 'Конница' : 'Пехота';
      chips.push(`<span class="chip"><span class="dot ${g.type === 'cavalry' ? 'cav' : 'inf'}"></span>${g.count} ${name}</span>`);
    }
    const entryLabels = preview.entries.map(e => `Вход ${e + 1}`);
    const entryText = preview.entries.length > 1 ? ` · 2 входа` : ` · вход №${preview.entries[0] + 1}`;
    el.innerHTML = `
      <h3>Волна ${waveIndex + 1} / ${totalWaves}</h3>
      <div class="wave-info">${running ? 'Бой идёт… Можно построить или улучшить башню.' : 'Следующая волна:'} ${!running ? entryText : ''}</div>
      <div class="wave-chips">${running ? '' : chips.join('')}</div>
      <button id="btn-wave-start" class="btn btn-gold btn-wide" ${running ? 'disabled' : ''}>${running ? 'Идёт бой…' : 'Запустить волну ▶'}</button>`;
    const btn = el.querySelector('#btn-wave-start');
    if (btn && !running) btn.addEventListener('click', () => this.callbacks.startWave?.());
  }

  setSelectionPanel(tower, nextUpg, funds) {
    const el = this.el('hud-selection');
    if (!tower) { el.hidden = true; el.innerHTML = ''; return; }
    const t = TOWER_TYPES[tower.type];
    const s = tower.level === 0
      ? { range: t.range, damage: t.damage, rate: t.rate }
      : { range: tower.range, damage: tower.damage, rate: tower.rate };
    const isMax = tower.level >= t.upgrades.length;
    const upBtn = isMax ? '' : `<button id="btn-upg" class="btn btn-gold" ${funds < nextUpg.price ? 'disabled' : ''}>Улучшить · ${nextUpg.price} унц.</button>`;
    const preview = isMax ? `<div class="upg-preview">На уровне ${tower.level} — максимум.</div>` : `<div class="upg-preview">→ Ур.${tower.level + 1}: урон ${s.damage}→${nextUpg.damage} · дальность ${s.range}→${nextUpg.range} · скорость ${s.rate}→${nextUpg.rate}/с</div>`;
    el.innerHTML = `
      <h3>${t.name} · ур. ${tower.level + 1}</h3>
      <div class="sel-stats">Дальность ${s.range.toFixed(1)} · Урон ${s.damage} · Темп ${s.rate.toFixed(1)}/с · Стрелять ${tower.shots} раз · Нанесено ${Math.round(tower.damageDealt)}</div>
      <div class="sel-actions">${upBtn}<button id="btn-sell" class="btn btn-ghost">Снести · +${Math.round(t.cost * 0.5)}</button></div>
      ${preview}`;
    el.hidden = false;
    const btn = el.querySelector('#btn-upg');
    if (btn) btn.addEventListener('click', () => this.callbacks.upgrade?.(tower));
    const sell = el.querySelector('#btn-sell');
    if (sell) sell.addEventListener('click', () => this.callbacks.sell?.(tower));
  }

  hideSelection() { this.el('hud-selection').hidden = true; this.el('hud-selection').innerHTML = ''; }

  setHint(step) {
    const el = this.el('hud-hint');
    if (!step) { el.classList.add('hidden'); el.innerHTML = ''; return; }
    el.classList.remove('hidden');
    el.innerHTML = `<span class="hint-step">${step.label}</span><span class="hint-close" id="hint-close">✕</span><div>${step.text}</div>`;
    this.el('hint-close')?.addEventListener('click', () => this.callbacks.hideHint?.());
  }
  hideHint() { const el = this.el('hud-hint'); el.classList.add('hidden'); el.innerHTML = ''; }

  setSoundIcon(on) {
    this.el('btn-sound').textContent = on ? '🔊' : '🔇';
    this.el('btn-sound').classList.toggle('active', on);
  }
  setPauseIcon(paused) {
    this.el('btn-pause').textContent = paused ? '▶' : '⏸';
    this.el('btn-pause').classList.toggle('active', paused);
  }

  toast(text) {
    const wrap = this.el('toasts');
    const div = document.createElement('div');
    div.className = 'toast';
    div.textContent = text;
    wrap.appendChild(div);
    setTimeout(() => div.remove(), 2600);
    while (wrap.children.length > 3) wrap.firstChild.remove();
  }

  // ----- оверлеи -----
  showOverlayHTML(html) {
    this.overlayPanel.innerHTML = html;
    this.overlay.hidden = false;
  }
  hideOverlay() { this.overlay.hidden = true; this.overlayPanel.innerHTML = ''; }

  pauseOverlay() {
    this.showOverlayHTML(`
      <h1>Пауза</h1>
      <div class="overlay-sub">Бой заморожен. Строительство и улучшения недоступны на паузе.</div>
      <div class="overlay-actions">
        <button class="btn btn-gold" id="ov-resume">Продолжить</button>
        <button class="btn btn-ghost" id="ov-quit">К выбору уровней</button>
      </div>`);
    this.bindOverlayButtons();
  }

  victoryOverlay({ levelIndex, hpPct, kills, wavesCleared, totalWaves }) {
    this.showOverlayHTML(`
      <h1 class="win">Уровень пройден</h1>
      <div class="overlay-sub">${LEVELS[levelIndex].village} выстоял.</div>
      <div class="stats-grid">
        <div class="stat-cell"><div class="v">${wavesCleared}/${totalWaves}</div><div class="k">Волны</div></div>
        <div class="stat-cell"><div class="v">${kills}</div><div class="k">Врагов</div></div>
        <div class="stat-cell"><div class="v">${hpPct}%</div><div class="k">Прочность</div></div>
        <div class="stat-cell"><div class="v">${LEVELS[levelIndex + 1] ? '+1' : '—'}</div><div class="k">Новый уровень</div></div>
      </div>
      <div class="overlay-actions">
        ${LEVELS[levelIndex + 1] ? `<button class="btn btn-gold" id="ov-next">Дальше →</button>` : `<button class="btn btn-gold" id="ov-finish">Кампания завершена</button>`}
        <button class="btn btn-ghost" id="ov-retry">Переиграть</button>
      </div>`);
    this.bindOverlayButtons();
  }

  defeatOverlay({ levelIndex, title, parts, kills, reward, wave }) {
    this.showOverlayHTML(`
      <h1 class="lose">Поселение взято</h1>
      <div class="overlay-sub">${title}</div>
      <div class="diag-list">${parts.map(p => `<div class="diag-item"><div class="ttl">${p.ttl}</div>${p.text}</div>`).join('')}</div>
      <div class="stats-grid">
        <div class="stat-cell"><div class="v">${kills}</div><div class="k">Убито врагов</div></div>
        <div class="stat-cell"><div class="v">${wave} / ${LEVELS[levelIndex].waves.length}</div><div class="k">Волна</div></div>
      </div>
      <div class="overlay-actions">
        <button class="btn btn-gold" id="ov-retry">Переиграть карту</button>
        <button class="btn btn-ghost" id="ov-quit">К выбору уровней</button>
      </div>`);
    this.bindOverlayButtons();
  }

  bindOverlayButtons() {
    const resume = this.overlayPanel.querySelector('#ov-resume');
    if (resume) resume.addEventListener('click', () => this.callbacks.resume?.());
    const quit = this.overlayPanel.querySelector('#ov-quit');
    if (quit) quit.addEventListener('click', () => this.callbacks.menu?.());
    const retry = this.overlayPanel.querySelector('#ov-retry');
    if (retry) retry.addEventListener('click', () => this.callbacks.retry?.());
    const next = this.overlayPanel.querySelector('#ov-next');
    if (next) next.addEventListener('click', () => this.callbacks.nextLevel?.());
    const finish = this.overlayPanel.querySelector('#ov-finish');
    if (finish) finish.addEventListener('click', () => this.callbacks.finishCampaign?.());
  }
}

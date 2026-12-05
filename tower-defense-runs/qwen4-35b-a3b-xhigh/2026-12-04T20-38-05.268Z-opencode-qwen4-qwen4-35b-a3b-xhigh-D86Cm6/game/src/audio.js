// Весь звук синтезируется через Web Audio API — файлы не нужны, игра работает офлайн.
// Музыки нет: только природа (ветер, река, птицы) и звуки боя/интерфейса.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.started = false;
    this.birdTimer = 4;
    this.hoofTimer = 0;
  }

  // Создаётся по первому жесту пользователя (требование браузеров).
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    } catch {
      return false;
    }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.enabled ? 0.9 : 0;
    this.master.connect(ctx.destination);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(this.master);

    this.ambBus = ctx.createGain();
    this.ambBus.gain.value = 0.55;
    this.ambBus.connect(this.master);

    // Белый шум для всех «шумовых» источников.
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02; // розоватый шум
      data[i] = last * 3.5;
    }
    this._startAmbient();
    this.started = true;
    return true;
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(on ? 0.9 : 0, this.ctx.currentTime + 0.15);
    }
  }

  _noiseSource(loop = true) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = loop;
    return s;
  }

  _startAmbient() {
    const ctx = this.ctx;

    // Ветер: шум через низкочастотный фильтр + медленное «дыхание».
    const wind = this._noiseSource();
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.16;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.09;
    lfo.connect(lfoGain).connect(windGain.gain);
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.045;
    const lfo2g = ctx.createGain();
    lfo2g.gain.value = 160;
    lfo2.connect(lfo2g).connect(windFilter.frequency);
    wind.connect(windFilter).connect(windGain).connect(this.ambBus);
    wind.start(); lfo.start(); lfo2.start();

    // Река: шум через полосу, чуть «булькающий».
    const river = this._noiseSource();
    const rf = ctx.createBiquadFilter();
    rf.type = 'bandpass';
    rf.frequency.value = 900;
    rf.Q.value = 0.5;
    const rg = ctx.createGain();
    rg.gain.value = 0.10;
    const rlfo = ctx.createOscillator();
    rlfo.frequency.value = 0.9;
    const rlfoG = ctx.createGain();
    rlfoG.gain.value = 0.035;
    rlfo.connect(rlfoG).connect(rg.gain);
    river.connect(rf).connect(rg).connect(this.ambBus);
    river.start(); rlfo.start();
  }

  // Вызывается каждый кадр из игрового цикла.
  update(dt, gameState) {
    if (!this.ctx || !this.enabled) return;
    // Птицы: редкие свисты в случайные моменты.
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 5 + Math.random() * 9;
      this._bird();
    }
    // Копыта: если рядом галопирует кавалерия.
    if (gameState && gameState.cavalryNear && gameState.cavalryNear > 0) {
      this.hoofTimer -= dt;
      if (this.hoofTimer <= 0) {
        this.hoofTimer = 0.24 + Math.random() * 0.1;
        this._hoof(gameState.cavalryNear);
      }
    }
  }

  _bird() {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const n = 2 + (Math.random() * 3) | 0;
    const base = 2400 + Math.random() * 1400;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const st = t + i * (0.09 + Math.random() * 0.05);
      o.type = 'sine';
      o.frequency.setValueAtTime(base, st);
      o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), st + 0.05);
      o.frequency.exponentialRampToValueAtTime(base * 0.8, st + 0.12);
      g.gain.setValueAtTime(0, st);
      g.gain.linearRampToValueAtTime(0.05, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.14);
      o.connect(g).connect(this.ambBus);
      o.start(st); o.stop(st + 0.16);
    }
  }

  _hoof(strength) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = this._noiseSource(false);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 240 + Math.random() * 80;
    const g = ctx.createGain();
    const vol = 0.05 + 0.05 * Math.min(1, strength);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    s.connect(f).connect(g).connect(this.sfxBus);
    s.start(t, Math.random(), 0.1);
  }

  _burst({ dur = 0.2, type = 'lowpass', freq = 1000, q = 1, vol = 0.3, decay = null }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = this._noiseSource(false);
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (decay ?? dur));
    s.connect(f).connect(g).connect(this.sfxBus);
    s.start(t, Math.random() * 1.5, dur + 0.05);
  }

  _tone({ freq = 440, freqEnd = null, dur = 0.2, type = 'sine', vol = 0.2, delay = 0 }) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // ---- Игровые звуки ----

  musket() {
    this._burst({ dur: 0.22, freq: 1400, vol: 0.34, decay: 0.16 });
    this._tone({ freq: 160, freqEnd: 50, dur: 0.12, type: 'triangle', vol: 0.22 });
  }

  cannon() {
    this._burst({ dur: 0.7, freq: 500, vol: 0.5, decay: 0.55 });
    this._tone({ freq: 90, freqEnd: 28, dur: 0.5, type: 'sine', vol: 0.5 });
  }

  stoneThrow() {
    this._burst({ dur: 0.18, type: 'bandpass', freq: 700, q: 2, vol: 0.14 });
  }

  stoneHit() {
    this._burst({ dur: 0.15, freq: 500, vol: 0.2, decay: 0.1 });
    this._tone({ freq: 120, freqEnd: 60, dur: 0.1, type: 'triangle', vol: 0.15 });
  }

  explosion() {
    this._burst({ dur: 0.8, freq: 700, vol: 0.42, decay: 0.6 });
    this._tone({ freq: 70, freqEnd: 24, dur: 0.6, type: 'sine', vol: 0.45 });
  }

  hit() {
    this._burst({ dur: 0.08, freq: 2200, type: 'highpass', vol: 0.08 });
  }

  enemyDie() {
    this._tone({ freq: 220, freqEnd: 70, dur: 0.35, type: 'sawtooth', vol: 0.06 });
    this._burst({ dur: 0.2, freq: 400, vol: 0.12, decay: 0.15 });
  }

  aulHit() {
    this._tone({ freq: 110, freqEnd: 45, dur: 0.5, type: 'sine', vol: 0.4 });
    this._burst({ dur: 0.4, freq: 300, vol: 0.25, decay: 0.3 });
  }

  build() {
    this._tone({ freq: 180, freqEnd: 90, dur: 0.18, type: 'triangle', vol: 0.25 });
    this._burst({ dur: 0.12, freq: 800, vol: 0.12 });
  }

  upgrade() {
    this._tone({ freq: 330, dur: 0.12, type: 'triangle', vol: 0.16 });
    this._tone({ freq: 440, dur: 0.14, type: 'triangle', vol: 0.16, delay: 0.09 });
    this._tone({ freq: 660, dur: 0.2, type: 'triangle', vol: 0.14, delay: 0.18 });
  }

  sell() {
    this._tone({ freq: 500, freqEnd: 250, dur: 0.18, type: 'triangle', vol: 0.14 });
  }

  error() {
    this._tone({ freq: 160, freqEnd: 110, dur: 0.16, type: 'square', vol: 0.08 });
  }

  click() {
    this._tone({ freq: 700, dur: 0.04, type: 'triangle', vol: 0.07 });
  }

  waveHorn() {
    // Низкий горный рог: две ноты.
    this._tone({ freq: 98, dur: 0.9, type: 'sawtooth', vol: 0.12 });
    this._tone({ freq: 147, dur: 0.7, type: 'sawtooth', vol: 0.1, delay: 0.55 });
    this._tone({ freq: 98, dur: 0.5, type: 'sawtooth', vol: 0.1, delay: 1.1 });
  }

  waveDone() {
    const notes = [392, 494, 587];
    notes.forEach((f, i) => this._tone({ freq: f, dur: 0.25, type: 'triangle', vol: 0.12, delay: i * 0.11 }));
  }

  victory() {
    const notes = [392, 494, 587, 784];
    notes.forEach((f, i) => this._tone({ freq: f, dur: 0.4, type: 'triangle', vol: 0.14, delay: i * 0.16 }));
  }

  defeat() {
    const notes = [330, 262, 208, 165];
    notes.forEach((f, i) => this._tone({ freq: f, dur: 0.5, type: 'triangle', vol: 0.12, delay: i * 0.22 }));
  }
}
// Полностью синтезированный звук на Web Audio API: без внешних файлов.
// Ветер, река, птицы, выстрелы, камни, барабаны рога. Музыки нет.

class AudioSys {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.started = false;
    this._birdTimer = null;
    this._hoof = { active: false, gain: null, timer: null };
  }

  // Ленивая инициализация по первому жесту пользователя
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.9 : 0;
      this.master.connect(this.ctx.destination);

      this.sfx = this.ctx.createGain();
      this.sfx.gain.value = 1;
      this.sfx.connect(this.master);

      this.amb = this.ctx.createGain();
      this.amb.gain.value = 0.9;
      this.amb.connect(this.master);

      // Эхо гор для выстрелов
      this.delay = this.ctx.createDelay(1.0);
      this.delay.delayTime.value = 0.21;
      this.delayFb = this.ctx.createGain();
      this.delayFb.gain.value = 0.3;
      this.delayWet = this.ctx.createGain();
      this.delayWet.gain.value = 0.35;
      this.delay.connect(this.delayFb);
      this.delayFb.connect(this.delay);
      this.delay.connect(this.delayWet);
      this.delayWet.connect(this.sfx);

      // Буфер белого шума
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      this._buildAmbient();
      this.started = true;
      return true;
    } catch (e) {
      console.warn('Audio unavailable', e);
      return false;
    }
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) {
      this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.05);
    }
    if (on) this.ensure();
  }

  _noiseSource(loop = true) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = loop;
    return src;
  }

  _buildAmbient() {
    const ctx = this.ctx;
    // Ветер: шум через полосу с медленным «дыханием»
    const wind = this._noiseSource();
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 380;
    windFilter.Q.value = 0.4;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.16;
    wind.connect(windFilter).connect(windGain).connect(this.amb);
    wind.start();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.09;
    lfo.connect(lfoGain).connect(windGain.gain);
    lfo.start();
    const lfo2 = ctx.createOscillator();
    lfo2.frequency.value = 0.043;
    const lfo2Gain = ctx.createGain();
    lfo2Gain.gain.value = 140;
    lfo2.connect(lfo2Gain).connect(windFilter.frequency);
    lfo2.start();

    // Река: более высокий шелест
    const river = this._noiseSource();
    const rivF1 = ctx.createBiquadFilter();
    rivF1.type = 'highpass'; rivF1.frequency.value = 500;
    const rivF2 = ctx.createBiquadFilter();
    rivF2.type = 'bandpass'; rivF2.frequency.value = 1600; rivF2.Q.value = 0.6;
    const rivGain = ctx.createGain();
    rivGain.gain.value = 0.05;
    river.connect(rivF1).connect(rivF2).connect(rivGain).connect(this.amb);
    river.start();
    const rlfo = ctx.createOscillator();
    rlfo.frequency.value = 0.9;
    const rlfoG = ctx.createGain();
    rlfoG.gain.value = 0.015;
    rlfo.connect(rlfoG).connect(rivGain.gain);
    rlfo.start();

    // Птицы: случайные щебетания
    const bird = () => {
      if (!this.enabled || !this.ctx) return;
      if (Math.random() < 0.75) this._chirp();
      this._birdTimer = setTimeout(bird, 2500 + Math.random() * 6500);
    };
    this._birdTimer = setTimeout(bird, 2000);
  }

  _chirp() {
    const ctx = this.ctx, t = ctx.currentTime;
    const n = 2 + Math.floor(Math.random() * 3);
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; g.connect(pan); pan.connect(this.amb); }
    else g.connect(this.amb);
    for (let i = 0; i < n; i++) {
      const t0 = t + i * (0.09 + Math.random() * 0.05);
      const o = ctx.createOscillator();
      o.type = 'sine';
      const f0 = 2100 + Math.random() * 900;
      o.frequency.setValueAtTime(f0, t0);
      o.frequency.exponentialRampToValueAtTime(f0 + 700 + Math.random() * 500, t0 + 0.05);
      o.frequency.exponentialRampToValueAtTime(f0 - 300, t0 + 0.1);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0, t0);
      og.gain.linearRampToValueAtTime(0.5, t0 + 0.015);
      og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
      o.connect(og).connect(g);
      o.start(t0); o.stop(t0 + 0.14);
    }
  }

  _burst({ dur = 0.1, type = 'bandpass', freq = 1000, Q = 1, gain = 0.4, decay = null, echo = false }) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = this._noiseSource(false);
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = Q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (decay || dur));
    src.connect(f).connect(g);
    g.connect(echo ? this.delay : this.sfx);
    g.connect(this.sfx);
    src.start(t); src.stop(t + dur + 0.05);
  }

  _tone({ type = 'sine', f0 = 200, f1 = null, dur = 0.2, gain = 0.3, attack = 0.005, echo = false }) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(echo ? this.delay : this.sfx);
    g.connect(this.sfx);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // ---- Игровые звуки ----

  uiClick() { this._burst({ dur: 0.05, freq: 1600, Q: 2, gain: 0.15 }); }
  uiError() { this._tone({ type: 'square', f0: 160, f1: 110, dur: 0.18, gain: 0.12 }); }

  place() {
    this._burst({ dur: 0.16, type: 'lowpass', freq: 500, gain: 0.5 });
    this._tone({ type: 'sine', f0: 90, f1: 55, dur: 0.25, gain: 0.4 });
  }

  upgrade() {
    this._tone({ type: 'triangle', f0: 330, f1: 660, dur: 0.22, gain: 0.2 });
    setTimeout(() => this._burst({ dur: 0.1, freq: 2200, Q: 3, gain: 0.2 }), 90);
  }

  sell() { this._tone({ type: 'triangle', f0: 500, f1: 220, dur: 0.2, gain: 0.18 }); }

  bowShot() {
    this._burst({ dur: 0.07, freq: 2600, Q: 1.4, gain: 0.22 });
    this._tone({ type: 'triangle', f0: 420, f1: 160, dur: 0.09, gain: 0.12 });
  }

  musketShot() {
    this._burst({ dur: 0.22, type: 'highpass', freq: 700, gain: 0.55, echo: true });
    this._burst({ dur: 0.08, type: 'lowpass', freq: 300, gain: 0.5 });
    this._tone({ type: 'sine', f0: 110, f1: 45, dur: 0.18, gain: 0.45 });
  }

  stoneLaunch() {
    this._burst({ dur: 0.3, freq: 500, Q: 0.8, gain: 0.25 });
  }

  stoneImpact() {
    this._tone({ type: 'sine', f0: 75, f1: 38, dur: 0.4, gain: 0.55 });
    this._burst({ dur: 0.3, type: 'lowpass', freq: 600, gain: 0.45 });
    for (let i = 0; i < 3; i++) {
      setTimeout(() => this._burst({ dur: 0.05, freq: 900 + Math.random() * 800, Q: 2, gain: 0.12 }), 60 + i * 55);
    }
  }

  hit() { this._burst({ dur: 0.05, type: 'lowpass', freq: 900, gain: 0.18 }); }

  death() {
    this._tone({ type: 'sawtooth', f0: 190, f1: 70, dur: 0.22, gain: 0.07 });
    this._burst({ dur: 0.12, type: 'lowpass', freq: 500, gain: 0.15 });
  }

  villageHit() {
    this._burst({ dur: 0.14, freq: 1700, Q: 2.5, gain: 0.4 });
    this._tone({ type: 'sine', f0: 70, f1: 40, dur: 0.35, gain: 0.5 });
    this._tone({ type: 'sawtooth', f0: 240, f1: 180, dur: 0.3, gain: 0.08 });
  }

  waveHorn() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx, t = ctx.currentTime;
    [110, 165].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const vib = ctx.createOscillator();
      vib.frequency.value = 5.5;
      const vg = ctx.createGain(); vg.gain.value = 3;
      vib.connect(vg).connect(o.frequency);
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass'; flt.frequency.value = 900;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.12);
      g.gain.setValueAtTime(0.16, t + 0.7);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
      o.connect(flt).connect(g).connect(this.sfx);
      o.start(t); o.stop(t + 1.2);
      vib.start(t); vib.stop(t + 1.2);
      if (i === 0) g.connect(this.delay);
    });
  }

  victory() {
    const notes = [220, 277, 330, 440];
    notes.forEach((f, i) => setTimeout(() => this._tone({ type: 'triangle', f0: f, dur: 0.5, gain: 0.16, echo: true }), i * 180));
  }

  defeat() {
    this._tone({ type: 'sine', f0: 65, f1: 40, dur: 1.2, gain: 0.4 });
    setTimeout(() => this._tone({ type: 'sawtooth', f0: 150, f1: 70, dur: 1.0, gain: 0.1, echo: true }), 250);
  }

  coin() { this._tone({ type: 'triangle', f0: 1200, f1: 1800, dur: 0.09, gain: 0.1 }); }

  // Копыта: фоновый цикл, пока на карте есть конница
  setHoofActive(count) {
    if (count > 0 && !this._hoof.active) {
      this._hoof.active = true;
      const tick = () => {
        if (!this._hoof.active) return;
        if (this.enabled && this.ctx) {
          this._burst({ dur: 0.045, type: 'lowpass', freq: 350, gain: 0.06 + Math.min(0.1, count * 0.012) });
        }
        this._hoof.timer = setTimeout(tick, 240 + Math.random() * 120);
      };
      tick();
    } else if (count === 0 && this._hoof.active) {
      this._hoof.active = false;
      clearTimeout(this._hoof.timer);
    }
  }
}

export const audio = new AudioSys();

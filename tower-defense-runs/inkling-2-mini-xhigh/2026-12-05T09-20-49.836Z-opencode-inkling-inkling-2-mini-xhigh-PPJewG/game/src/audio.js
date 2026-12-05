// Процедурный звук: ветер, река, птицы, бой. Никаких внешних файлов.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.loops = [];
    this.birdTimer = null;
    this.killThrottle = 0;
  }

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(this.ctx.destination);
    this.startLoops();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.85;
  }

  // ---------- фоновые шумы ----------
  startLoops() {
    const ctx = this.ctx;
    // ветер
    const wind = this.noiseBuffer();
    const windSrc = ctx.createBufferSource(); windSrc.buffer = wind; windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = 480; windFilter.Q.value = 0.4;
    const windGain = ctx.createGain(); windGain.gain.value = 0.055;
    windSrc.connect(windFilter).connect(windGain).connect(this.master);
    windSrc.start();
    // LFO ветра
    const windLFO = ctx.createOscillator(); windLFO.frequency.value = 0.13;
    const windLFOGain = ctx.createGain(); windLFOGain.gain.value = 0.028;
    windLFO.connect(windLFOGain).connect(windGain.gain);
    windLFO.start();
    this.loops.push(windSrc, windLFO);

    // река (мягкий шум, чуть выше частота)
    const flow = ctx.createBufferSource(); flow.buffer = this.noiseBuffer(2.2); flow.loop = true;
    const flowFilter = ctx.createBiquadFilter(); flowFilter.type = 'bandpass'; flowFilter.frequency.value = 1800; flowFilter.Q.value = 0.55;
    const flowGain = ctx.createGain(); flowGain.gain.value = 0.028;
    flow.connect(flowFilter).connect(flowGain).connect(this.master);
    flow.start();
    const flowLFO = ctx.createOscillator(); flowLFO.frequency.value = 0.21;
    const flowLFOGain = ctx.createGain(); flowLFOGain.gain.value = 0.012;
    flowLFO.connect(flowLFOGain).connect(flowGain.gain);
    flowLFO.start();
    this.loops.push(flow, flowLFO);

    // птицы
    this.scheduleBird();
  }

  scheduleBird() {
    if (!this.ctx) return;
    const delay = 1800 + Math.random() * 5200;
    this.birdTimer = setTimeout(() => {
      if (!this.muted && this.ctx) this.chirp();
      this.scheduleBird();
    }, delay);
  }

  noiseBuffer(duration = 1.2) {
    const len = Math.floor(this.ctx.sampleRate * duration);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len * 0.15);
    return buf;
  }

  chirp() {
    const ctx = this.ctx;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t0 = ctx.currentTime + i * 0.16 + Math.random() * 0.05;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const f = 1750 + Math.random() * 1100;
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * (1.25 + Math.random() * 0.3), t0 + 0.07);
      osc.frequency.exponentialRampToValueAtTime(f * 0.75, t0 + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.028, t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
      osc.connect(g).connect(this.master);
      osc.start(t0); osc.stop(t0 + 0.2);
    }
  }

  // ---------- эффекты боя ----------
  shot(kind) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (kind === 'cannon' || kind === 'mortar' || kind === 'boom') {
      // глухой взрыв
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(96, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.42);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.5, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(og).connect(this.master);
      osc.start(t); osc.stop(t + 0.55);
      const noise = ctx.createBufferSource(); noise.buffer = this.noiseBuffer(0.3);
      const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 420;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.5, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      noise.connect(nf).connect(ng).connect(this.master);
      noise.start(t);
      return;
    }
    // ружейный выстрел
    const noise = ctx.createBufferSource(); noise.buffer = this.noiseBuffer(0.18);
    const nf = ctx.createBiquadFilter(); nf.type = 'highpass'; nf.frequency.value = 1100;
    const ng = ctx.createGain();
    const vol = kind === 'repeat' ? 0.12 : 0.2;
    ng.gain.setValueAtTime(vol, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'repeat' ? 0.09 : 0.16));
    noise.connect(nf).connect(ng).connect(this.master);
    noise.start(t);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.09);
    const og = ctx.createGain();
    og.gain.setValueAtTime(vol * 0.5, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(og).connect(this.master);
    osc.start(t); osc.stop(t + 0.12);
  }

  hit() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource(); noise.buffer = this.noiseBuffer(0.08);
    const nf = this.ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 700; nf.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    noise.connect(nf).connect(g).connect(this.master);
    noise.start(t);
  }

  thud() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.3);
  }

  horn() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (const [freq, dur, gain] of [[98, 1.5, 0.16], [147, 1.1, 0.1]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq / 2, t);
      osc.frequency.linearRampToValueAtTime(freq, t + 0.12);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 620;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.22);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(f).connect(g).connect(this.master);
      osc.start(t); osc.stop(t + dur + 0.1);
    }
  }

  chime() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [392, 523.25].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      const t0 = t + i * 0.16;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
      osc.connect(g).connect(this.master);
      osc.start(t0); osc.stop(t0 + 0.65);
    });
  }

  defeat() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [220, 185, 147].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      const t0 = t + i * 0.42;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
      osc.connect(g).connect(this.master);
      osc.start(t0); osc.stop(t0 + 1.0);
    });
  }

  victory() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    [392, 523.25, 659.25, 783.99].forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = ctx.createGain();
      const t0 = t + i * 0.16;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.11, t0 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
      osc.connect(g).connect(this.master);
      osc.start(t0); osc.stop(t0 + 0.75);
    });
  }

  click() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 660;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.06);
  }

  build() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.25);
  }

  clink() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (const f of [1240, 1750]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(g).connect(this.master);
      osc.start(t); osc.stop(t + 0.3);
    }
  }
}

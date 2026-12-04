// All sounds are generated locally. The audio graph starts on a user gesture.
export class Sound {
  constructor() {
    this.enabled = true;
    this.last = new Map();
  }

  unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio || !this.enabled) return;
    if (!this.ctx) {
      this.ctx = new Audio();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.42;
      this.master.connect(this.ctx.destination);

      const length = this.ctx.sampleRate * 3;
      this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
      const wind = this.ctx.createBufferSource();
      wind.buffer = this.noise;
      wind.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 550;
      const breeze = this.ctx.createGain();
      breeze.gain.value = 0.05;
      const lfo = this.ctx.createOscillator();
      const depth = this.ctx.createGain();
      lfo.frequency.value = 0.09;
      depth.gain.value = 0.026;
      lfo.connect(depth).connect(breeze.gain);
      wind.connect(filter).connect(breeze).connect(this.master);
      wind.start();
      lfo.start();
      this.birds = globalThis.setInterval(() => {
        if (!this.enabled || this.ctx.state !== 'running' || globalThis.document?.hidden || Math.random() > 0.6) return;
        const pitch = 1850 + Math.random() * 550;
        this.tone('sine', pitch, pitch * 1.32, 0.10, 0.035);
        this.tone('sine', pitch * 1.18, pitch * 0.87, 0.15, 0.029, 0.13);
      }, 5200);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.enabled) this.unlock();
    else if (this.ctx) this.ctx.suspend().catch(() => {});
  }

  tone(wave, from, to, duration, volume, delay = 0) {
    const start = this.ctx.currentTime + delay;
    const oscillator = this.ctx.createOscillator();
    const envelope = this.ctx.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + 0.007);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope).connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.01);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
  }

  burst(frequency, duration, volume) {
    const start = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const envelope = this.ctx.createGain();
    source.buffer = this.noise;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(frequency, start);
    filter.frequency.exponentialRampToValueAtTime(150, start + duration);
    envelope.gain.setValueAtTime(volume, start);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(envelope).connect(this.master);
    source.start(start, Math.random());
    source.stop(start + duration);
    source.onended = () => { source.disconnect(); filter.disconnect(); envelope.disconnect(); };
  }

  play(event, type) {
    if (!this.enabled || this.ctx?.state !== 'running') return;
    const key = event === 'fire' ? event + type : event;
    const now = this.ctx.currentTime;
    if (now - (this.last.get(key) ?? -1) < 0.07) return;
    this.last.set(key, now);
    if (event === 'fire') {
      if (type === 2) {
        this.burst(1300, 0.34, 0.36);
        this.tone('sine', 105, 34, 0.3, 0.38);
      } else {
        this.burst(type === 1 ? 3000 : 2100, type === 1 ? 0.17 : 0.09, type === 1 ? 0.26 : 0.2);
      }
    } else if (event === 'build' || event === 'upgrade') {
      this.tone('triangle', 270, 210, 0.12, 0.19);
      this.tone('sine', 590, event === 'upgrade' ? 920 : 660, 0.18, 0.13, 0.08);
    } else if (event === 'leak' || event === 'loss' || (event === 'finish' && type === 'loss')) {
      this.tone('triangle', 186, 94, 0.45, 0.21);
    } else if (event === 'waveStart') {
      this.tone('triangle', 220, 220, 0.24, 0.14);
      this.tone('triangle', 330, 330, 0.48, 0.18, 0.22);
    } else if (event === 'waveEnd' || event === 'win' || event === 'finish') {
      [392, 494, 587].forEach((pitch, i) => this.tone('sine', pitch, pitch, 0.42, 0.12, i * 0.14));
    } else if (event === 'kill') {
      this.burst(620, 0.1, 0.08);
    }
  }
}

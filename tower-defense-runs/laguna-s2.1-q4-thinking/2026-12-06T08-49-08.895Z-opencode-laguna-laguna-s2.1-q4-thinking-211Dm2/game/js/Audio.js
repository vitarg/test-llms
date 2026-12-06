// ===== Звуковая система =====

export class AudioManager {
    constructor(enabled = true) {
        this.enabled = enabled;
        this.volume = 0.7;
        this.audioContext = null;
        this.masterGain = null;

        this.sounds = new Map();
        this.ambientSources = [];

        this.init();
    }

    init() {
        try {
            // Создание аудиоконтекста (требует взаимодействия пользователя)
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.masterGain = this.audioContext.createGain();
            this.masterGain.gain.value = this.volume;
            this.masterGain.connect(this.audioContext.destination);
        } catch (e) {
            console.warn('Аудио недоступен:', e);
            this.enabled = false;
        }
    }

    setEnabled(enabled) {
        this.enabled = enabled;
        if (this.masterGain) {
            this.masterGain.gain.value = enabled ? this.volume : 0;
        }
    }

    setVolume(vol) {
        this.volume = vol;
        if (this.masterGain) {
            this.masterGain.gain.value = this.enabled ? this.volume : 0;
        }
    }

    // Создание синтетических звуков с помощью Web Audio API
    createSound(frequency, duration, type = 'sine', envelope = null) {
        if (!this.enabled || !this.audioContext) return null;

        try {
            const oscillator = this.audioContext.createOscillator();
            const gainNode = this.audioContext.createGain();

            oscillator.type = type;
            oscillator.frequency.setValueAtTime(frequency, this.audioContext.currentTime);

            oscillator.connect(gainNode);
            gainNode.connect(this.masterGain);

            const now = this.audioContext.currentTime;

            if (envelope) {
                gainNode.gain.setValueAtTime(0, now);
                gainNode.gain.linearRampToValueAtTime(envelope.attackLevel || 0.3, now + (envelope.attack || 0.01));
                gainNode.gain.linearRampToValueAtTime(0, now + duration);
            } else {
                gainNode.gain.setValueAtTime(0.3, now);
                gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);
            }

            oscillator.start(now);
            oscillator.stop(now + duration);

            return { oscillator, gainNode };
        } catch (e) {
            return null;
        }
    }

    // ===== Звуки боя =====
    playShoot(towerType) {
        if (!this.enabled) return;

        if (towerType === 'arrow') {
            // Звук выстрела лука
            this.createSound(660, 0.05, 'sine');
            this.createSound(440, 0.03, 'square', { attack: 0.001, attackLevel: 0.2 });
        } else if (towerType === 'crossbow') {
            // Звук арбалета
            this.createSound(220, 0.08, 'sine');
            this.createSound(110, 0.05, 'square', { attack: 0.001, attackLevel: 0.15 });
        } else {
            // Звук катапульты
            this.createSound(146, 0.3, 'sine');
            this.createSound(87, 0.2, 'sine', { attack: 0.01, attackLevel: 0.3 });
        }
    }

    playEnemyDie() {
        if (!this.enabled) return;
        // Звук смерти врага
        this.createSound(200, 0.1, 'sawtooth', { attack: 0.001, attackLevel: 0.2 });
        this.createSound(150, 0.1, 'sawtooth', { attack: 0.01, attackLevel: 0.15 });
    }

    playEnemySpawn() {
        if (!this.enabled) return;
        // Звук появления врага
        this.createSound(300, 0.1, 'triangle');
    }

    playEnemyReached() {
        if (!this.enabled) return;
        // Звук достижения поселения
        this.createSound(100, 0.5, 'sine');
    }

    playBuild() {
        if (!this.enabled) return;
        // Звук строительства
        this.createSound(200, 0.1, 'sine');
        this.createSound(400, 0.15, 'triangle', { attack: 0.01, attackLevel: 0.1 });
    }

    playUpgrade() {
        if (!this.enabled) return;
        // Звук улучшения
        this.createSound(300, 0.1, 'sine');
        this.createSound(600, 0.1, 'sine');
        this.createSound(900, 0.1, 'sine');
    }

    playSell() {
        if (!this.enabled) return;
        // Звук продажи
        this.createSound(400, 0.15, 'sawtooth');
        this.createSound(200, 0.15, 'sawtooth');
    }

    playWaveStart() {
        if (!this.enabled) return;
        // Звук начала волны
        this.createSound(200, 0.2, 'sine');
        this.createSound(400, 0.2, 'sine');
        this.createSound(600, 0.2, 'sine');
    }

    playWaveComplete() {
        if (!this.enabled) return;
        // Позитивный звук
        this.createSound(500, 0.15, 'sine');
        this.createSound(700, 0.15, 'sine');
        this.createSound(900, 0.2, 'sine');
    }

    playPause() {
        if (!this.enabled) return;
        // Звук паузы
        this.createSound(400, 0.1, 'sine');
    }

    // ===== Амбиентные звуки =====
    async loadForLevel(levelId) {
        // Синтетические амбиентные звуки для каждого уровня
        // Без необходимости загрузки файлов

        // Останавливаем предыдущие амбиенты
        this.stopAllAmbient();
    }

    playAmbient() {
        if (!this.enabled) return;

        try {
            // Ветер в горах
            const windOsc = this.audioContext.createOscillator();
            const windFilter = this.audioContext.createBiquadFilter();
            const windGain = this.audioContext.createGain();

            windOsc.type = 'pink';
            windFilter.type = 'lowpass';
            windFilter.frequency.setValueAtTime(800 + Math.random() * 200, this.audioContext.currentTime);
            windGain.gain.value = 0.15;

            windOsc.connect(windFilter);
            windFilter.connect(windGain);
            windGain.connect(this.masterGain);

            windOsc.start();
            this.ambientSources.push({
                type: 'wind',
                node: windOsc,
                gain: windGain,
                filter: windFilter
            });

            // Речь реки
            const riverOsc = this.audioContext.createOscillator();
            const riverGain = this.audioContext.createGain();

            riverOsc.type = 'sine';
            riverOsc.frequency.setValueAtTime(120 + Math.random() * 30, this.audioContext.currentTime);
            riverGain.gain.value = 0.2;

            riverOsc.connect(riverGain);
            riverGain.connect(this.masterGain);

            riverOsc.start();
            this.ambientSources.push({
                type: 'river',
                node: riverOsc,
                gain: riverGain
            });

            // Динамическая частота для реакции на действия
            this.ambientInterval = setInterval(() => {
                if (!this.enabled) return;

                // Меняем частоту ветра слегка
                if (windFilter) {
                    windFilter.frequency.setValueAtTime(
                        800 + Math.random() * 200,
                        this.audioContext.currentTime + 0.5
                    );
                }
            }, 2000);

        } catch (e) {
            console.warn('Не удалось создать амбиент:', e);
        }
    }

    stopAllAmbient() {
        for (const source of this.ambientSources) {
            try {
                if (source.gain) {
                    source.gain.gain.setValueAtTime(0, this.audioContext.currentTime);
                    source.gain.gain.exponentialRampToValueAtTime(0.001, this.audioContext.currentTime + 0.5);
                }
                setTimeout(() => {
                    if (source.node) {
                        source.node.stop();
                    }
                }, 500);
            } catch (e) {}
        }
        this.ambientSources = [];

        if (this.ambientInterval) {
            clearInterval(this.ambientInterval);
            this.ambientInterval = null;
        }
    }

    resume() {
        if (this.audioContext && this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }
    }
}

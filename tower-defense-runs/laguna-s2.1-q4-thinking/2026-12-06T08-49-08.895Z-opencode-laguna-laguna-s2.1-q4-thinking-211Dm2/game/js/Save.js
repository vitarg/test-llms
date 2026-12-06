// ===== Система сохранения в localStorage =====

const SAVE_KEY = 'chechen_towers_save';

export class SaveManager {
    constructor() {
        this.saveData = this.load();
    }

    load() {
        try {
            const data = localStorage.getItem(SAVE_KEY);
            if (data) {
                return JSON.parse(data);
            }
        } catch (e) {
            console.warn('Ошибка загрузки сохранения:', e);
        }

        // Возвращаем начальные данные
        return {
            version: 1,
            levels: [
                { unlocked: true, completed: false, stars: 0 },
                { unlocked: false, completed: false, stars: 0 },
                { unlocked: false, completed: false, stars: 0 }
            ],
            settings: {
                soundEnabled: true,
                musicEnabled: false,
                volume: 0.7
            }
        };
    }

    save() {
        try {
            localStorage.setItem(SAVE_KEY, JSON.stringify(this.saveData));
        } catch (e) {
            console.warn('Ошибка сохранения:', e);
        }
    }

    isLevelUnlocked(index) {
        return this.saveData.levels[index]?.unlocked || false;
    }

    isLevelCompleted(index) {
        return this.saveData.levels[index]?.completed || false;
    }

    unlockLevel(index) {
        if (this.saveData.levels[index]) {
            this.saveData.levels[index].unlocked = true;
            this.save();
        }
    }

    saveLevelCompletion(index, result) {
        if (this.saveData.levels[index]) {
            this.saveData.levels[index].completed = true;
            this.saveData.levels[index].stars = Math.max(
                this.saveData.levels[index].stars,
                result.stars
            );
            this.save();
        }
    }

    getCompletedCount() {
        return this.saveData.levels.filter(l => l.completed).length;
    }

    getSettings() {
        return this.saveData.settings;
    }

    saveSettings(settings) {
        this.saveData.settings = settings;
        this.save();
    }

    reset() {
        this.saveData = {
            version: 1,
            levels: [
                { unlocked: true, completed: false, stars: 0 },
                { unlocked: false, completed: false, stars: 0 },
                { unlocked: false, completed: false, stars: 0 }
            ],
            settings: {
                soundEnabled: true,
                musicEnabled: false,
                volume: 0.7
            }
        };
        this.save();
    }
}

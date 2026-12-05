// Прогресс кампании в localStorage.

const KEY = 'bashi-gor-save-v1';

const defaults = { unlocked: 1, completed: [false, false, false], sound: true };

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...defaults };
    const s = JSON.parse(raw);
    return {
      unlocked: Math.max(1, Math.min(3, s.unlocked | 0 || 1)),
      completed: Array.isArray(s.completed) ? s.completed.slice(0, 3) : [false, false, false],
      sound: s.sound !== false
    };
  } catch {
    return { ...defaults };
  }
}

export function writeSave(save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* приватный режим */ }
}

export function markCompleted(save, levelIndex) {
  save.completed[levelIndex] = true;
  save.unlocked = Math.max(save.unlocked, Math.min(3, levelIndex + 2));
  writeSave(save);
}
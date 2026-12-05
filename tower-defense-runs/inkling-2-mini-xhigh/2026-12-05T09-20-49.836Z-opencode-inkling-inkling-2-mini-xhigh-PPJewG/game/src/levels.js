// Определения кампании: башни, враги, три уровня со всеми волнами.
// Все имена — вымышленные. Положение поселений, дорог и рек придуманы для кампании.

export const TOWER_TYPES = {
  sentry: {
    id: 'sentry',
    name: 'Караульная башня',
    desc: 'Стрелок с ружьём; быстрый огонь на средней дальности.',
    cost: 60,
    range: 8.5,
    damage: 8,
    rate: 1.1,       // выстрелов в секунду
    splash: 0,
    cavMul: 1.0,
    upgrades: [
      { price: 50, damage: 12, rate: 1.3, range: 9.6, label: 'Длинные прицельные заряды' },
      { price: 85, damage: 17, rate: 1.5, range: 10.6, label: 'Короткая гончая стволов' },
    ],
  },
  artillery: {
    id: 'artillery',
    name: 'Артиллерийская башня',
    desc: 'Пушка тяжёлого калибра; бьёт по площади, результативна против конницы.',
    cost: 95,
    range: 7.6,
    damage: 34,
    rate: 0.36,
    splash: 2.3,
    cavMul: 1.6,
    upgrades: [
      { price: 65, damage: 47, rate: 0.4, range: 8.6, splash: 2.6, label: 'Усиленный ствол' },
      { price: 95, damage: 64, rate: 0.44, range: 9.6, splash: 3.0, label: 'Ламповая оснастка' },
    ],
  },
  repeating: {
    id: 'repeating',
    name: 'Повторнозарядная башня',
    desc: 'Быстроналаживающееся ружьё; частая стрельба, короткая дальность.',
    cost: 105,
    range: 7.2,
    damage: 4.6,
    rate: 3.5,
    splash: 0,
    cavMul: 1.0,
    upgrades: [
      { price: 70, damage: 6.2, rate: 4.3, range: 8.1, label: 'Усиленная пружина' },
      { price: 95, damage: 8.2, rate: 5.3, range: 8.9, label: 'Двойная подача патронов' },
    ],
  },
};

export const ENEMY_TYPES = {
  infantry: { id: 'infantry', name: 'Пехота', hp: 26, speed: 1.05, reward: 9, attackDmg: 2.2, attackRate: 2.4, height: 1.0 },
  cavalry:  { id: 'cavalry',  name: 'Конница', hp: 54, speed: 2.55, reward: 22, attackDmg: 4.5, attackRate: 1.9, height: 1.5 },
};

export const REWARD_PER_WAVE = 30; // гарантия за пройденную волну
export const STARTING_HP = 100;

export const LEVELS = [
  {
    id: 0,
    name: 'Ущелье Сталкента',
    village: 'Аул Кир',
    subtitle: 'Тренировочное ущелье — одна дорога, короткая оборона',
    seed: 11,
    snowLine: 6.0,
    mountainScale: 1.0,
    villagePos: [0, 13],
    villageRadius: 5.4,
    paths: [
      [[-22, -42], [-14, -24], [-4, -14], [2, -4], [3, 6], [0, 12]],
    ],
    river: [[26, -42], [24, -20], [28, 2], [26, 22], [30, 38]],
    bridge: null,
    trees: 110,
    rocks: 55,
    funds: 175,
    hp: 100,
    enemyScale: 1.0,
    waves: [
      [ { path: 0, type: 'infantry', count: 8 } ],
      [ { path: 0, type: 'infantry', count: 11 } ],
      [ { path: 0, type: 'infantry', count: 7 }, { path: 0, type: 'cavalry', count: 3, delay: 3 } ],
      [ { path: 0, type: 'infantry', count: 9 }, { path: 0, type: 'cavalry', count: 6, delay: 4 } ],
    ],
  },
  {
    id: 1,
    name: 'Брод у реки',
    village: 'Аул Джат',
    subtitle: 'Две дороги — один брод. Конница приходит вверх по долине',
    seed: 23,
    snowLine: 6.2,
    mountainScale: 1.15,
    villagePos: [2, 15],
    villageRadius: 5.4,
    paths: [
      [[-22, -42], [-10, -24], [0, -11], [1.4, -6.2], [2, 0], [2, 13]],   // северо-запад
      [[26, -40], [14, -23], [6, -12], [2.8, -6.4], [2, 0], [2, 13]],    // северо-восток
    ],
    river: [[-42, -4.4], [-14, -7.2], [2, -7.6], [16, -8.6], [42, -5.4]],
    bridge: { x: 2, z: -7.1, angle: 1.35 },
    trees: 92,
    rocks: 62,
    funds: 195,
    hp: 110,
    enemyScale: 1.3,
    waves: [
      [ { path: 0, type: 'infantry', count: 9 } ],
      [ { path: 1, type: 'infantry', count: 9 } ],
      [ { path: 0, type: 'infantry', count: 7 }, { path: 1, type: 'cavalry', count: 5, delay: 3.5 } ],
      [ { path: 1, type: 'infantry', count: 9 }, { path: 0, type: 'cavalry', count: 6, delay: 4 } ],
      [ { path: 0, type: 'infantry', count: 8 }, { path: 1, type: 'cavalry', count: 8, delay: 2.5 } ],
    ],
  },
  {
    id: 2,
    name: 'Кровавый хребет',
    village: 'Аул Сах',
    subtitle: 'Два ущелья сходятся в одно кольцо — оборона ключевая',
    seed: 37,
    snowLine: 5.6,
    mountainScale: 1.4,
    villagePos: [0, 13],
    villageRadius: 5.6,
    paths: [
      [[-40, -26], [-20, -14], [-8, -4], [-1.5, 2], [0, 8], [0, 12]],    // запад
      [[36, -28], [18, -12], [7, -3], [1.5, 2], [0, 8], [0, 12]],       // восток
    ],
    river: [[-42, 27], [-12, 24], [14, 25], [42, 22]],
    bridge: null,
    trees: 96,
    rocks: 78,
    funds: 235,
    hp: 120,
    enemyScale: 1.6,
    waves: [
      [ { path: 0, type: 'infantry', count: 9 } ],
      [ { path: 1, type: 'infantry', count: 8 }, { path: 1, type: 'cavalry', count: 2, delay: 3 } ],
      [ { path: 0, type: 'infantry', count: 9 }, { path: 0, type: 'cavalry', count: 3, delay: 4 } ],
      [ { path: 1, type: 'infantry', count: 9 }, { path: 1, type: 'cavalry', count: 3, delay: 3 }, { path: 0, type: 'infantry', count: 5, delay: 8 } ],
      [ { path: 0, type: 'cavalry', count: 7 }, { path: 1, type: 'cavalry', count: 7, delay: 4 } ],
      [ { path: 0, type: 'infantry', count: 10 }, { path: 1, type: 'infantry', count: 8, delay: 3 }, { path: 0, type: 'cavalry', count: 2, delay: 8 }, { path: 1, type: 'cavalry', count: 4, delay: 8 } ],
    ],
  },
];

export function enemyStats(level, waveIndex, type) {
  const base = ENEMY_TYPES[type];
  const waveHpMul = 1 + waveIndex * 0.07;
  return {
    ...base,
    hp: Math.round(base.hp * level.enemyScale * waveHpMul),
  };
}

export function towerStats(type, level = 0) {
  const t = TOWER_TYPES[type];
  const base = { range: t.range, damage: t.damage, rate: t.rate, splash: t.splash, cavMul: t.cavMul, cost: t.cost };
  if (level === 0) return base;
  const u = t.upgrades[level - 1];
  return { ...base, ...u, cost: t.cost };
}

export function towerLevelLabel(type, level = 0) {
  if (level === 0) return 'Новая';
  const t = TOWER_TYPES[type];
  const label = t.upgrades[level - 1].label;
  return `Зам. ${level}: ${label}`;
}

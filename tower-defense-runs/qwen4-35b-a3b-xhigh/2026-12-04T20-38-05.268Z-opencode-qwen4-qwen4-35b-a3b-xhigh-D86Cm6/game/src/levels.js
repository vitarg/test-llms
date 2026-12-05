// Три уровня кампании. Маршруты отрядов, волны, экономика.
// Waypoints дорог: [x, z, x, z, ...] — сглаживаются сплайном в Path.

export const LEVELS = [
  {
    id: 1,
    name: 'Аул у подножия',
    sub: 'Уровень 1 · знакомство с башнями',
    seed: 1207,
    size: 170,
    aul: { x: 0, z: 30, y: 3 },
    aulHp: 20,
    money: 260,
    hpMult: 1,
    intro: 'Это ваш аул. Имперские отряды идут с Северного перевала. Поставьте башни вдоль дороги и запустите волну.',
    paths: [
      {
        name: 'Северный перевал',
        waypoints: [0, -78, -16, -58, 12, -40, -10, -18, 16, 2, 2, 18, 0, 30],
        startY: 10.5, endY: 3
      }
    ],
    river: {
      width: 6, waterY: 1.1,
      points: [
        { x: -85, z: 55 }, { x: -45, z: 50 }, { x: -10, z: 56 },
        { x: 30, z: 49 }, { x: 65, z: 55 }, { x: 85, z: 52 }
      ]
    },
    waves: [
      [{ type: 'line', count: 6, path: 0, interval: 1.4, delay: 0 }],
      [{ type: 'line', count: 8, path: 0, interval: 1.1, delay: 0 }],
      [
        { type: 'line', count: 10, path: 0, interval: 0.85, delay: 0 },
        { type: 'skirmisher', count: 3, path: 0, interval: 1.2, delay: 6 }
      ],
      [
        { type: 'line', count: 6, path: 0, interval: 1.0, delay: 0 },
        { type: 'cossack', count: 3, path: 0, interval: 2.0, delay: 4 }
      ],
      [
        { type: 'skirmisher', count: 9, path: 0, interval: 0.7, delay: 0 },
        { type: 'line', count: 8, path: 0, interval: 1.0, delay: 5 }
      ],
      [
        { type: 'line', count: 12, path: 0, interval: 0.8, delay: 0 },
        { type: 'cossack', count: 5, path: 0, interval: 1.6, delay: 6 }
      ]
    ]
  },

  {
    id: 2,
    name: 'Два ущелья',
    sub: 'Уровень 2 · враг идёт с двух сторон',
    seed: 8841,
    size: 170,
    aul: { x: 0, z: 20, y: 3 },
    aulHp: 25,
    money: 330,
    hpMult: 1.15,
    intro: 'Теперь отряды империи идут с двух ущелий сразу. Одна мощная куча башен больше не спасёт — растяните оборону на обе дороги.',
    paths: [
      {
        name: 'Западное ущелье',
        waypoints: [-72, -62, -48, -42, -32, -16, -20, 4, 0, 20],
        startY: 10.5, endY: 3
      },
      {
        name: 'Восточное ущелье',
        waypoints: [66, -56, 42, -36, 30, -10, 18, 8, 0, 20],
        startY: 10.5, endY: 3
      }
    ],
    river: {
      width: 5.5, waterY: 1.0,
      points: [
        { x: 2, z: -80 }, { x: -6, z: -55 }, { x: 2, z: -35 },
        { x: -4, z: -15 }, { x: 0, z: 0 }
      ]
    },
    waves: [
      [{ type: 'line', count: 8, path: 0, interval: 1.1, delay: 0 }],
      [
        { type: 'line', count: 6, path: 0, interval: 1.1, delay: 0 },
        { type: 'cossack', count: 2, path: 1, interval: 2.2, delay: 3 }
      ],
      [
        { type: 'skirmisher', count: 6, path: 0, interval: 0.8, delay: 0 },
        { type: 'skirmisher', count: 6, path: 1, interval: 0.8, delay: 1 }
      ],
      [
        { type: 'cossack', count: 5, path: 1, interval: 1.8, delay: 0 },
        { type: 'line', count: 8, path: 0, interval: 1.0, delay: 2 }
      ],
      [
        { type: 'line', count: 10, path: 1, interval: 0.9, delay: 0 },
        { type: 'cossack', count: 4, path: 0, interval: 1.8, delay: 4 }
      ],
      [
        { type: 'skirmisher', count: 12, path: 0, interval: 0.6, delay: 0 },
        { type: 'skirmisher', count: 8, path: 1, interval: 0.8, delay: 2 },
        { type: 'cossack', count: 4, path: 1, interval: 1.6, delay: 8 }
      ],
      [
        { type: 'line', count: 12, path: 0, interval: 0.8, delay: 0 },
        { type: 'line', count: 8, path: 1, interval: 1.0, delay: 2 },
        { type: 'cossack', count: 6, path: 0, interval: 1.5, delay: 6 }
      ]
    ]
  },

  {
    id: 3,
    name: 'Звёздный перевал',
    sub: 'Уровень 3 · три дороги и тяжёлая конница',
    seed: 5150,
    size: 170,
    aul: { x: 0, z: 10, y: 3 },
    aulHp: 30,
    money: 420,
    hpMult: 1.3,
    intro: 'Три перевала, налёты конницы и тяжёлые драгуны. Медленные пушки не успевают доворачивать на три стороны — держите у аула скорострельных защитников и оставляйте казну в резерве.',
    paths: [
      {
        name: 'Северный перевал',
        waypoints: [0, -80, -12, -56, 10, -36, -8, -14, 0, 10],
        startY: 11, endY: 3
      },
      {
        name: 'Западный перевал',
        waypoints: [-80, 12, -56, 0, -36, 14, -16, 2, 0, 10],
        startY: 10, endY: 3
      },
      {
        name: 'Восточный перевал',
        waypoints: [80, 6, 56, 16, 36, 0, 16, 14, 0, 10],
        startY: 10, endY: 3
      }
    ],
    river: {
      width: 6, waterY: 1.0,
      points: [
        { x: -85, z: 48 }, { x: -45, z: 54 }, { x: -5, z: 46 },
        { x: 35, z: 55 }, { x: 85, z: 48 }
      ]
    },
    waves: [
      [{ type: 'line', count: 8, path: 0, interval: 1.0, delay: 0 }],
      [
        { type: 'line', count: 6, path: 0, interval: 1.0, delay: 0 },
        { type: 'cossack', count: 4, path: 1, interval: 1.8, delay: 2 }
      ],
      [
        { type: 'skirmisher', count: 7, path: 2, interval: 0.7, delay: 0 },
        { type: 'skirmisher', count: 7, path: 0, interval: 0.7, delay: 1 },
        { type: 'line', count: 6, path: 1, interval: 1.0, delay: 4 }
      ],
      [
        { type: 'cossack', count: 4, path: 0, interval: 1.5, delay: 0 },
        { type: 'cossack', count: 4, path: 1, interval: 1.5, delay: 1 },
        { type: 'cossack', count: 4, path: 2, interval: 1.5, delay: 2 }
      ],
      [
        { type: 'line', count: 14, path: 1, interval: 0.7, delay: 0 },
        { type: 'dragoon', count: 2, path: 0, interval: 3.0, delay: 5 }
      ],
      [
        { type: 'skirmisher', count: 10, path: 2, interval: 0.6, delay: 0 },
        { type: 'cossack', count: 6, path: 0, interval: 1.4, delay: 3 },
        { type: 'line', count: 8, path: 1, interval: 0.9, delay: 5 }
      ],
      [
        { type: 'dragoon', count: 3, path: 2, interval: 2.5, delay: 0 },
        { type: 'dragoon', count: 2, path: 0, interval: 3.0, delay: 4 },
        { type: 'line', count: 12, path: 1, interval: 0.8, delay: 2 }
      ],
      [
        { type: 'line', count: 10, path: 0, interval: 0.8, delay: 0 },
        { type: 'cossack', count: 8, path: 1, interval: 1.2, delay: 2 },
        { type: 'dragoon', count: 3, path: 2, interval: 2.2, delay: 5 },
        { type: 'ataman', count: 1, path: 0, interval: 1, delay: 12 }
      ]
    ]
  }
];

export function waveComposition(wave) {
  // Сводка волны для превью: {typeKey: count}
  const comp = {};
  for (const g of wave) comp[g.type] = (comp[g.type] || 0) + g.count;
  return comp;
}

export function waveSpawnPaths(wave) {
  const set = new Set(wave.map((g) => g.path));
  return [...set];
}
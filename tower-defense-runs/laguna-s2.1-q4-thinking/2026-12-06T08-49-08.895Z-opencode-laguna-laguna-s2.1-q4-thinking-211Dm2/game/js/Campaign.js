// ===== Данные кампании: уровни, волны, пути =====

export const CAMPAIGN = {
    title: "Горы Чечни",
    levels: [
        {
            id: 'dargo_valley',
            name: 'Даргинская долина',
            description: 'Узкая горная долина в окрестностях Дарги. Первая линия обороны от русского наступления.',
            difficulty: 'easy',
            startingGold: 150,
            settlementHP: 100,
            music: false,
            // Путь: простой изгиб с одной точкой спауна
            pathPoints: [
                { x: -40, z: 35, y: 2 },
                { x: -25, z: 25, y: 3 },
                { x: -10, z: 15, y: 4 },
                { x: 5, z: 8, y: 3 },
                { x: 20, z: 0, y: 2 },
                { x: 35, z: -8, y: 1 },
                { x: 45, z: -15, y: 0 } // конец у поселения
            ],
            waves: [
                {
                    name: "Первая пробежка",
                    description: "Немногие всадники проверяют оборону.",
                    enemies: [
                        { type: 'cavalry', count: 3, interval: 1.5 }
                    ],
                    reward: 30
                },
                {
                    name: "Пехотный отряд",
                    description: "Русская пехота выходит из окрестных ущелей.",
                    enemies: [
                        { type: 'infantry', count: 8, interval: 1.2, delay: 2 }
                    ],
                    reward: 50
                },
                {
                    name: "Полба",
                    description: "Кавалерия и пехота одновременно атакуют.",
                    enemies: [
                        { type: 'cavalry', count: 4, interval: 2.0 },
                        { type: 'infantry', count: 10, interval: 0.8, delay: 5 }
                    ],
                    reward: 60
                },
                {
                    name: "Полный отряд",
                    description: "Полк наступает на ваши позиции!",
                    enemies: [
                        { type: 'infantry', count: 12, interval: 0.7, delay: 1 },
                        { type: 'cavalry', count: 6, interval: 1.5, delay: 6 },
                        { type: 'infantry', count: 8, interval: 0.8, delay: 10 }
                    ],
                    reward: 80
                },
                {
                    name: "Марш на поселение",
                    description: "Последняя попытка прорвать оборону.",
                    enemies: [
                        { type: 'cavalry', count: 8, interval: 1.0 },
                        { type: 'infantry', count: 15, interval: 0.6, delay: 3 },
                        { type: 'cavalry', count: 5, interval: 1.2, delay: 8 }
                    ],
                    reward: 100
                }
            ]
        },
        {
            id: 'akhoull_pass',
            name: 'Ахуллийский проход',
            description: 'Узкий горный проход с крутыми склонами. Здесь кавалерия становится опаснее.',
            difficulty: 'medium',
            startingGold: 180,
            settlementHP: 120,
            music: false,
            // Путь: разветвлённый, с обходным путём
            pathPoints: [
                { x: -45, z: 30, y: 4 },
                { x: -30, z: 22, y: 5 },
                { x: -18, z: 12, y: 6 },
                { x: -5, z: 4, y: 5 },
                { x: 12, z: -2, y: 4 },
                { x: 25, z: -10, y: 3 },
                { x: 38, z: -18, y: 2 },
                { x: 48, z: -25, y: 0 }
            ],
            waves: [
                {
                    name: "Разведка",
                    description: "Вражеская разведка проверяет ваши позиции.",
                    enemies: [
                        { type: 'cavalry', count: 4, interval: 2.0 }
                    ],
                    reward: 40
                },
                {
                    name: "Пехотная атака",
                    description: "Пехота пытается прорвать оборону в узком месте.",
                    enemies: [
                        { type: 'infantry', count: 10, interval: 1.0, delay: 2 }
                    ],
                    reward: 55
                },
                {
                    name: "Конницкой атака",
                    description: "В месте узкого прохода кавалерия атакует с фланга!",
                    enemies: [
                        { type: 'cavalry', count: 6, interval: 1.8, delay: 1 },
                        { type: 'infantry', count: 8, interval: 0.9, delay: 5 }
                    ],
                    reward: 65
                },
                {
                    name: "Двойной фронт",
                    description: "Враги атакуют с двух сторон одновременно.",
                    enemies: [
                        { type: 'cavalry', count: 5, interval: 1.5 },
                        { type: 'infantry', count: 10, interval: 0.7, delay: 3 },
                        { type: 'cavalry', count: 5, interval: 1.5, delay: 7 }
                    ],
                    reward: 85
                },
                {
                    name: "Штурм",
                    description: "Полный штурм их лучших частей.",
                    enemies: [
                        { type: 'infantry', count: 15, interval: 0.6, delay: 1 },
                        { type: 'cavalry', count: 8, interval: 1.2, delay: 5 },
                        { type: 'infantry', count: 10, interval: 0.7, delay: 10 }
                    ],
                    reward: 110
                }
            ]
        },
        {
            id: 'vainakh_fortress',
            name: 'Вайнахский укреплённый пункт',
            description: 'Сердце Чечни. Самая тяжёлая оборона с самым решающим сражением.',
            difficulty: 'hard',
            startingGold: 200,
            settlementHP: 150,
            music: false,
            // Путь: сложный с несколькими изгибами и высокими участками
            pathPoints: [
                { x: -48, z: 32, y: 5 },
                { x: -35, z: 24, y: 6 },
                { x: -20, z: 14, y: 7 },
                { x: -5, z: 5, y: 6 },
                { x: 15, z: -3, y: 5 },
                { x: 30, z: -12, y: 4 },
                { x: 42, z: -20, y: 3 },
                { x: 52, z: -28, y: 1 },
                { x: 60, z: -35, y: 0 }
            ],
            waves: [
                {
                    name: "Прелюдия",
                    description: "Начальное наступление для проверки обороны.",
                    enemies: [
                        { type: 'cavalry', count: 5, interval: 1.5 },
                        { type: 'infantry', count: 6, interval: 1.2, delay: 3 }
                    ],
                    reward: 45
                },
                {
                    name: "Огненная стена",
                    description: "Пехота пытается прорваться сквозь оборону.",
                    enemies: [
                        { type: 'infantry', count: 12, interval: 0.8, delay: 1 },
                        { type: 'cavalry', count: 6, interval: 1.5, delay: 5 }
                    ],
                    reward: 60
                },
                {
                    name: "Переломить оборону",
                    description: "Враги атакуют с максимальной силой.",
                    enemies: [
                        { type: 'cavalry', count: 8, interval: 1.2, delay: 1 },
                        { type: 'infantry', count: 14, interval: 0.6, delay: 4 },
                        { type: 'cavalry', count: 6, interval: 1.3, delay: 9 }
                    ],
                    reward: 75
                },
                {
                    name: "Последний рубеж",
                    description: "Их лучшие части бросаются в атаку.",
                    enemies: [
                        { type: 'infantry', count: 16, interval: 0.5, delay: 1 },
                        { type: 'cavalry', count: 10, interval: 1.0, delay: 5 },
                        { type: 'infantry', count: 12, interval: 0.6, delay: 10 }
                    ],
                    reward: 95
                },
                {
                    name: "Генеральный штурм",
                    description: "Всё, что у них есть — бросается в атаку.",
                    enemies: [
                        { type: 'cavalry', count: 10, interval: 0.8 },
                        { type: 'infantry', count: 20, interval: 0.4, delay: 3 },
                        { type: 'cavalry', count: 8, interval: 1.0, delay: 8 },
                        { type: 'infantry', count: 10, interval: 0.5, delay: 14 }
                    ],
                    reward: 130
                }
            ]
        }
    ]
};

// Конфигурация башень
export const TOWER_CONFIG = {
    arrow: {
        name: 'Муром',
        nameEn: 'Arrow Tower',
        cost: 50,
        description: 'С kуклечей быстро стреляют. Хороша против пехоты.',
        damage: 15,
        fireRate: 1.2, // выстрелов в секунду
        range: 8,
        projectileSpeed: 25,
        targetType: 'ground',
        upgrade: {
            cost: 40,
            name: 'Огненные стрелы',
            description: 'Стрелы зажигаются, нанося урон over time.',
            damage: 25,
            fireRate: 1.5,
            burningDamage: 5,
            burningDuration: 3
        },
        upgrade2: {
            cost: 60,
            name: 'Мастер-лучник',
            description: 'Ещё больше урона и более быстрая стрельба.',
            damage: 35,
            fireRate: 1.8,
            burningDamage: 8,
            burningDuration: 3
        }
    },
    crossbow: {
        name: 'Арбалетня',
        nameEn: 'Crossbow Tower',
        cost: 75,
        description: 'Мощные арбалеты с бронебойными болтами. Хороша против кавалерии.',
        damage: 40,
        fireRate: 0.6,
        range: 10,
        projectileSpeed: 20,
        targetType: 'ground',
        upgrade: {
            cost: 60,
            name: 'Тяжёлые болты',
            description: 'Болты пробивают броню и причиняют большой урон.',
            damage: 65,
            fireRate: 0.7,
            armorPierce: true,
            stunChance: 0.2
        },
        upgrade2: {
            cost: 90,
            name: 'Гарпунная арбалетня',
            description: 'Очень мощные выстрелы с высоким пробиванием брони.',
            damage: 90,
            fireRate: 0.75,
            armorPierce: true,
            stunChance: 0.3
        }
    },
    catapult: {
        name: 'Катапульта',
        nameEn: 'Catapult Tower',
        cost: 100,
        description: 'Бросает камни с разбросом. Хороша против группы врагов.',
        damage: 30,
        fireRate: 0.4,
        range: 12,
        projectileSpeed: 12,
        targetType: 'ground',
        splashRadius: 3,
        upgrade: {
            cost: 80,
            name: 'Масляные горшки',
            description: 'Взрывные горшики с маслом наносят урон over time.',
            damage: 45,
            fireRate: 0.5,
            splashRadius: 4,
            burningDamage: 8,
            burningDuration: 2
        },
        upgrade2: {
            cost: 120,
            name: 'Бомбардира',
            description: 'Ещё больший разброс и урон от взрыва.',
            damage: 70,
            fireRate: 0.55,
            splashRadius: 5,
            burningDamage: 12,
            burningDuration: 3
        }
    }
};

// Конфигурация врагов
export const ENEMY_CONFIG = {
    infantry: {
        name: 'Русская пехота',
        nameEn: 'Infantry',
        health: 80,
        speed: 1.5,
        reward: 12,
        damage: 10,
        armor: 2,
        icon: '🪖'
    },
    cavalry: {
        name: 'Кавалерия',
        nameEn: 'Cavalry',
        health: 60,
        speed: 3.2,
        reward: 18,
        damage: 15,
        armor: 1,
        icon: '🐎'
    }
};

// Цвета для визуальных эффектов
export const EFFECT_COLORS = {
    damage: 0xff4444,
    heal: 0x44ff44,
    gold: 0xffd700,
    xp: 0x44aaff
};

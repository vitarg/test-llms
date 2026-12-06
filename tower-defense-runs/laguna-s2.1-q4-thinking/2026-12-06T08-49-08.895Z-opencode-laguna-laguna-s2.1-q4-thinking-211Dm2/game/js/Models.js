// ===== Фабрика 3D моделей =====
import * as THREE from '../lib/three.min.js';

// ===== Материалы =====
const Materials = {
    stone: new THREE.MeshStandardMaterial({
        color: 0x8b7d6b,
        roughness: 0.8,
        metalness: 0.2,
        flatShading: true
    }),
    darkStone: new THREE.MeshStandardMaterial({
        color: 0x5a5a5a,
        roughness: 0.9,
        metalness: 0.1
    }),
    wood: new THREE.MeshStandardMaterial({
        color: 0x5d4037,
        roughness: 0.7,
        metalness: 0.1
    }),
    woodDark: new THREE.MeshStandardMaterial({
        color: 0x3e2723,
        roughness: 0.8,
        metalness: 0.0
    }),
    roof: new THREE.MeshStandardMaterial({
        color: 0x3a2a1a,
        roughness: 0.8
    }),
    metal: new THREE.MeshStandardMaterial({
        color: 0x5a5a6a,
        roughness: 0.3,
        metalness: 0.8
    }),
    green: new THREE.MeshStandardMaterial({
        color: 0x2d5a2d,
        roughness: 0.8
    }),
    pineGreen: new THREE.MeshStandardMaterial({
        color: 0x1a4a1a,
        roughness: 0.7
    }),
    snow: new THREE.MeshStandardMaterial({
        color: 0xf0f0f0,
        roughness: 0.5,
        metalness: 0.1
    }),
    russianCoat: new THREE.MeshStandardMaterial({
        color: 0x2a3a5a,
        roughness: 0.8
    }),
    russianCoatDark: new THREE.MeshStandardMaterial({
        color: 0x1a2a4a,
        roughness: 0.9
    }),
    skin: new THREE.MeshStandardMaterial({
        color: 0xc4a484,
        roughness: 0.6
    }),
    leather: new THREE.MeshStandardMaterial({
        color: 0x4a2c1a,
        roughness: 0.7
    }),
    gold: new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        roughness: 0.2,
        metalness: 0.9
    }),
    water: new THREE.MeshStandardMaterial({
        color: 0x2a5a7a,
        roughness: 0.1,
        metalness: 0.5,
        transparent: true,
        opacity: 0.8
    })
};

// ===== Глобальные настройки =====
let _scene = null;

export function setScene(scene) {
    _scene = scene;
}

// ===== Вспомогательные функции =====
function createGroup() {
    return new THREE.Group();
}

function addDamageNumbers(position, damage, scene) {
    // Эффекты урона соз количество в UI
    if (window.gameInstance && window.gameInstance.ui) {
        window.gameInstance.ui.createDamageNumber(position, damage);
    }
}

// ===== Башни =====
export function createTower(type, level = 1, scene) {
    const group = new THREE.Group();
    group.userData = { type, level };

    if (type === 'arrow') {
        createArrowTower(group, type, level);
    } else if (type === 'crossbow') {
        createCrossbowTower(group, type, level);
    } else if (type === 'catapult') {
        createCatapultTower(group, type, level);
    }

    // Добавить индикатор уровня
    addTowerLevelIndicator(group, type, level);

    return group;
}

function createArrowTower(group, type, level) {
    // Каменная башня-корпус
    const height = 6 + level * 0.5;
    const baseRadius = 1.8;
    const topRadius = 1.2;

    const towerGeometry = new THREE.CylinderGeometry(
        topRadius, baseRadius, height, 12, 1, true
    );
    towerGeometry.translate(0, height / 2, 0);

    const tower = new THREE.Mesh(towerGeometry, Materials.stone);
    tower.castShadow = true;
    tower.receiveShadow = true;
    tower.name = 'body';
    group.add(tower);

    // Каменная кладка - бороздки
    for (let i = 0; i < height; i += 1.0) {
        const band = new THREE.Mesh(
            new THREE.CylinderGeometry(topRadius + 0.02, baseRadius + 0.02, 0.15, 12),
            Materials.darkStone
        );
        band.position.y = i + 0.5;
        group.add(band);
    }

    // Верхняя платформа
    const platformGeo = new THREE.CylinderGeometry(baseRadius + 0.3, baseRadius + 0.3, 0.5, 12);
    platformGeo.translate(0, height, 0);
    const platform = new THREE.Mesh(platformGeo, Materials.darkStone);
    group.add(platform);

    // Верхняя крыша (навес)
    const roofGeo = new THREE.ConeGeometry(baseRadius + 0.5, 0.8, 12);
    roofGeo.translate(0, height + 0.6, 0);
    const roof = new THREE.Mesh(roofGeo, Materials.roof);
    group.add(roof);

    // Арбалеты/лук - воики на платформе
    const defenderCount = 2 + level;
    for (let i = 0; i < defenderCount; i++) {
        const angle = (i / defenderCount) * Math.PI * 2;
        const radius = baseRadius - 0.3;
        const x = Math.sin(angle) * radius;
        const z = Math.cos(angle) * radius;

        const defender = createArrowDefender(level);
        defender.position.set(x, height + 0.3, z);
        defender.rotation.y = angle;
        group.add(defender);
    }

    // Индикатор дальности
    addRangeIndicator(group, type, level);
}

function createArrowDefender(level) {
    const group = new THREE.Group();

    // Тело
    const bodyGeo = new THREE.BoxGeometry(0.3, 0.8, 0.2);
    bodyGeo.translate(0, -0.4, 0);
    const body = new THREE.Mesh(bodyGeo, Materials.russianCoat);
    group.add(body);

    // Голова
    const headGeo = new THREE.SphereGeometry(0.18, 8, 8);
    headGeo.translate(0, -0.2, 0);
    const head = new THREE.Mesh(headGeo, Materials.skin);
    group.add(head);

    // Руки (высажены для стрельбы)
    const armGeo = new THREE.BoxGeometry(0.1, 0.7, 0.1);
    armGeo.translate(-0.25, -0.3, 0);
    const arm1 = new THREE.Mesh(armGeo, Materials.russianCoat);
    group.add(arm1);

    armGeo.translate(0.5, 0, 0);
    const arm2 = new THREE.Mesh(armGeo, Materials.russianCoat);
    group.add(arm2);

    // Ноги
    const legGeo = new THREE.BoxGeometry(0.12, 0.6, 0.12);
    legGeo.translate(-0.06, -0.8, 0);
    const leg1 = new THREE.Mesh(legGeo, Materials.russianCoatDark);
    group.add(leg1);

    legGeo.translate(0.12, 0, 0);
    const leg2 = new THREE.Mesh(legGeo, Materials.russianCoatDark);
    group.add(leg2);

    // Лук или арбалет (z-axis forward)
    const weaponLength = 1.0 + level * 0.2;
    const isFire = level >= 1;

    if (isFire && Math.random() > 0.5) {
        // Огненный лук
        const bowGeo = new THREE.BoxGeometry(0.08, weaponLength, 0.08);
        bowGeo.translate(0, -weaponLength / 2 - 0.2, 0.15);
        const bow = new THREE.Mesh(bowGeo, Materials.woodDark);
        group.add(bow);

        // Стрела
        const arrowGeo = new THREE.ConeGeometry(0.03, 0.6, 4);
        arrowGeo.translate(0, -0.5, 0.18);
        const arrow = new THREE.Mesh(arrowGeo, Materials.metal);
        group.add(arrow);

        if (level >= 2) {
            // Огненный индикатор
            const fireGeo = new THREE.SphereGeometry(0.08, 6, 6);
            fireGeo.translate(0, -0.5, 0.2);
            const fire = new THREE.Mesh(fireGeo, new THREE.MeshStandardMaterial({
                color: 0xff6600,
                emissive: 0xff4400,
                emissiveIntensity: 0.5
            }));
            group.add(fire);
        }
    } else {
        // Лук
        const bowGeo = new THREE.BoxGeometry(0.08, weaponLength, 0.08);
        bowGeo.translate(0, -weaponLength / 2 - 0.2, 0.15);
        const bow = new THREE.Mesh(bowGeo, Materials.woodDark);
        group.add(bow);

        // Стрелы
        const arrowGeo = new THREE.ConeGeometry(0.03, 0.6, 4);
        arrowGeo.translate(0, -0.5, 0.18);
        const arrow = new THREE.Mesh(arrowGeo, Materials.metal);
        group.add(arrow);
    }

    return group;
}

function createCrossbowTower(group, type, level) {
    // Каменная башня
    const height = 7 + level * 0.4;
    const baseRadius = 1.6;
    const topRadius = 1.0;

    const towerGeometry = new THREE.CylinderGeometry(
        topRadius, baseRadius, height, 14, 1, true
    );
    towerGeometry.translate(0, height / 2, 0);

    const tower = new THREE.Mesh(towerGeometry, Materials.stone);
    tower.castShadow = true;
    tower.receiveShadow = true;
    tower.name = 'body';
    group.add(tower);

    // Бороздки
    for (let i = 0; i < height; i += 1.0) {
        const band = new THREE.Mesh(
            new THREE.CylinderGeometry(topRadius + 0.02, baseRadius + 0.02, 0.15, 14),
            Materials.darkStone
        );
        band.position.y = i + 0.5;
        group.add(band);
    }

    // Платформа
    const platformGeo = new THREE.CylinderGeometry(baseRadius + 0.3, baseRadius + 0.3, 0.5, 14);
    platformGeo.translate(0, height, 0);
    const platform = new THREE.Mesh(platformGeo, Materials.darkStone);
    group.add(platform);

    // Крыша
    const roofGeo = new THREE.ConeGeometry(baseRadius + 0.5, 0.8, 14);
    roofGeo.translate(0, height + 0.6, 0);
    const roof = new THREE.Mesh(roofGeo, Materials.roof);
    group.add(roof);

    // Арбалеты (более массивные)
    const defenderCount = 1 + level;
    for (let i = 0; i < defenderCount; i++) {
        const angle = (i / defenderCount) * Math.PI * 2;
        const x = Math.sin(angle) * (baseRadius - 0.4);
        const z = Math.cos(angle) * (baseRadius - 0.4);

        const defender = createCrossbowDefender(level);
        defender.position.set(x, height + 0.3, z);
        defender.rotation.y = angle;
        group.add(defender);
    }

    addRangeIndicator(group, type, level);
}

function createCrossbowDefender(level) {
    const group = new THREE.Group();

    // Тело
    const bodyGeo = new THREE.BoxGeometry(0.3, 0.8, 0.2);
    bodyGeo.translate(0, -0.4, 0);
    const body = new THREE.Mesh(bodyGeo, Materials.russianCoat);
    group.add(body);

    // Голова
    const headGeo = new THREE.SphereGeometry(0.18, 8, 8);
    headGeo.translate(0, -0.2, 0);
    const head = new THREE.Mesh(headGeo, Materials.skin);
    group.add(head);

    // Руки
    const armGeo = new THREE.BoxGeometry(0.1, 0.7, 0.1);
    armGeo.translate(-0.25, -0.3, 0);
    const arm1 = new THREE.Mesh(armGeo, Materials.russianCoat);
    group.add(arm1);

    armGeo.translate(0.5, 0, 0);
    const arm2 = new THREE.Mesh(armGeo, Materials.russianCoat);
    group.add(arm2);

    // Ноги
    const legGeo = new THREE.BoxGeometry(0.12, 0.6, 0.12);
    legGeo.translate(-0.06, -0.8, 0);
    const leg1 = new THREE.Mesh(legGeo, Materials.russianCoatDark);
    group.add(leg1);

    legGeo.translate(0.12, 0, 0);
    const leg2 = new THREE.Mesh(legGeo, Materials.russianCoatDark);
    group.add(leg2);

    // Арбалет
    const stockLength = 0.8 + level * 0.1;
    const stockGeo = new THREE.BoxGeometry(0.1, stockLength, 0.08);
    stockGeo.translate(0, -stockLength / 2 - 0.1, 0.18);
    const stock = new THREE.Mesh(stockGeo, Materials.woodDark);
    group.add(stock);

    // Прутки арбалета (две поперечные полоски)
    const prodGeo = new THREE.BoxGeometry(0.5, 0.08, 0.08);
    prodGeo.translate(0, -0.3, 0.18);
    const prod1 = new THREE.Mesh(prodGeo, Materials.woodDark);
    group.add(prod1);

    prodGeo.translate(0, 0.2, 0);
    const prod2 = new THREE.Mesh(prodGeo, Materials.woodDark);
    group.add(prod2);

    // Болт
    const boltGeo = new THREE.ConeGeometry(0.02, 0.8, 4);
    boltGeo.translate(0, 0.1, 0.2);
    const bolt = new THREE.Mesh(boltGeo, Materials.metal);
    group.add(bolt);

    if (level >= 1) {
        // Индикатор бронебойного болта
        const tipGeo = new THREE.SphereGeometry(0.05, 6, 6);
        tipGeo.translate(0, 0.25, 0.22);
        const tip = new THREE.Mesh(tipGeo, Materials.gold);
        group.add(tip);
    }

    return group;
}

function createCatapultTower(group, type, level) {
    // Каменная башня
    const height = 8 + level * 0.3;
    const baseRadius = 1.5;
    const topRadius = 0.9;

    const towerGeometry = new THREE.CylinderGeometry(
        topRadius, baseRadius, height, 16, 1, true
    );
    towerGeometry.translate(0, height / 2, 0);

    const tower = new THREE.Mesh(towerGeometry, Materials.stone);
    tower.castShadow = true;
    tower.receiveShadow = true;
    tower.name = 'body';
    group.add(tower);

    // Бороздки
    for (let i = 0; i < height; i += 1.0) {
        const band = new THREE.Mesh(
            new THREE.CylinderGeometry(topRadius + 0.02, baseRadius + 0.02, 0.15, 16),
            Materials.darkStone
        );
        band.position.y = i + 0.5;
        group.add(band);
    }

    // Платформа
    const platformGeo = new THREE.CylinderGeometry(baseRadius + 0.3, baseRadius + 0.3, 0.5, 16);
    platformGeo.translate(0, height, 0);
    const platform = new THREE.Mesh(platformGeo, Materials.darkStone);
    group.add(platform);

    // Крыша
    const roofGeo = new THREE.ConeGeometry(baseRadius + 0.5, 0.8, 16);
    roofGeo.translate(0, height + 0.6, 0);
    const roof = new THREE.Mesh(roofGeo, Materials.roof);
    group.add(roof);

    // Катапульта
    const catapultY = height + 0.8;
    const catapult = createCatapultModel(level);
    catapult.position.set(0, catapultY, 0);
    group.add(catapult);

    addRangeIndicator(group, type, level);
}

function createCatapultModel(level) {
    const group = new THREE.Group();

    // Основа (подставка)
    const baseGeo = new THREE.BoxGeometry(1.2, 0.3, 0.5);
    const base = new THREE.Mesh(baseGeo, Materials.woodDark);
    group.add(base);

    // Опоры
    const supportGeo = new THREE.BoxGeometry(0.15, 0.8, 0.15);
    supportGeo.translate(-0.45, 0.4, 0);
    const support1 = new THREE.Mesh(supportGeo, Materials.woodDark);
    group.add(support1);

    supportGeo.translate(0.9, 0, 0);
    const support2 = new THREE.Mesh(supportGeo, Materials.woodDark);
    group.add(support2);

    // Рычаг
    const armGeo = new THREE.BoxGeometry(0.15, 1.8, 0.15);
    armGeo.translate(0, 0.9, 0);
    const arm = new THREE.Mesh(armGeo, Materials.woodDark);
    arm.rotation.z = Math.PI / 8;
    group.add(arm);

    if (level >= 2) {
        // Масляные горшки на платформе
        const potGeo = new THREE.SphereGeometry(0.15, 8, 8);
        potGeo.translate(-0.2, 1.2, 0);
        const pot1 = new THREE.Mesh(potGeo, new THREE.MeshStandardMaterial({
            color: 0x654321
        }));
        group.add(pot1);

        potGeo.translate(0.4, 0, 0);
        const pot2 = new THREE.Mesh(potGeo, new THREE.MeshStandardMaterial({
            color: 0x654321
        }));
        group.add(pot2);
    }

    return group;
}

// Индикатор дальности башни (не видимый, используется для UI)
function addRangeIndicator(group, type, level) {
    // Индикатор дальности добавляется в Game.js
}

function addTowerLevelIndicator(group, type, level) {
    // Добавляем визуальную разницу между уровнями
    if (level >= 2) {
        // Добавляем золотую окантовку
        const visConfig = TOWER_VISUAL_CONFIG[type];
        const body = group.getObjectByName('body');
        if (body && visConfig) {
            const stripeGeo = new THREE.CylinderGeometry(
                visConfig.baseR * 1.02, visConfig.baseR * 1.02, 0.1, 16
            );
            const stripe = new THREE.Mesh(stripeGeo, Materials.gold);
            stripe.position.y = visConfig.height * 0.3;
            group.add(stripe);
        }
    }
}

// ===== Враги =====
export function createEnemy(type, scene) {
    if (type === 'infantry') {
        return createInfantry();
    } else if (type === 'cavalry') {
        return createCavalry();
    }
    return null;
}

function createInfantry() {
    const group = new THREE.Group();
    group.name = 'enemy';

    // Тело
    const bodyGeo = new THREE.BoxGeometry(0.3, 0.7, 0.2);
    bodyGeo.translate(0, -0.35, 0);
    const body = new THREE.Mesh(bodyGeo, Materials.russianCoat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    body.name = 'body';

    // Голова
    const headGeo = new THREE.SphereGeometry(0.18, 8, 8);
    headGeo.translate(0, -0.35, 0);
    const head = new THREE.Mesh(headGeo, Materials.skin);
    group.add(head);
    head.name = 'head';

    // Шапка (каска)
    const helmetGeo = new THREE.ConeGeometry(0.22, 0.3, 6);
    helmetGeo.translate(0, -0.25, 0);
    const helmet = new THREE.Mesh(helmetGeo, Materials.metal);
    group.add(helmet);

    // Руки
    const armGeo = new THREE.BoxGeometry(0.1, 0.5, 0.1);
    armGeo.translate(-0.2, -0.3, 0);
    const arm1 = new THREE.Mesh(armGeo, Materials.russianCoat);
    group.add(arm1);

    armGeo.translate(0.4, 0, 0);
    const arm2 = new THREE.Mesh(armGeo, Materials.russianCoat);
    group.add(arm2);

    // Ноги
    const legGeo = new THREE.BoxGeometry(0.12, 0.6, 0.12);
    legGeo.translate(-0.06, -0.7, 0);
    const leg1 = new THREE.Mesh(legGeo, Materials.russianCoatDark);
    group.add(leg1);

    legGeo.translate(0.12, 0, 0);
    const leg2 = new THREE.Mesh(legGeo, Materials.russianCoatDark);
    group.add(leg2);

    // Оружие (штык)
    const bayonetGeo = new THREE.BoxGeometry(0.08, 0.08, 2.0);
    bayonetGeo.translate(0, -0.1, 1.0);
    const bayonet = new THREE.Mesh(bayonetGeo, Materials.metal);
    group.add(bayonet);

    return group;
}

function createCavalry() {
    const group = new THREE.Group();
    group.name = 'enemy';

    // === Лошадь ===
    const horse = createHorse();
    horse.position.y = 0.5;
    group.add(horse);
    horse.name = 'horse';

    // === Всадник ===
    const rider = createRider();
    rider.position.y = 1.2;
    group.add(rider);
    rider.name = 'rider';

    return group;
}

function createHorse() {
    const group = new THREE.Group();

    // Цвета лошади (бурый/коричневый)
    const horseMat = new THREE.MeshStandardMaterial({
        color: 0x8b6f4e,
        roughness: 0.7
    });

    // Туловище
    const bodyGeo = new THREE.SphereGeometry(0.4, 12, 12);
    bodyGeo.scale(1.5, 0.8, 0.6);
    bodyGeo.translate(0, 0.3, 0);
    const body = new THREE.Mesh(bodyGeo, horseMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    body.name = 'body';

    // Голова
    const neckGeo = new THREE.CylinderGeometry(0.12, 0.15, 1.0, 8);
    neckGeo.translate(0, 0.7, -0.6);
    const neck = new THREE.Mesh(neckGeo, horseMat);
    group.add(neck);

    const headGeo = new THREE.SphereGeometry(0.25, 8, 8);
    headGeo.translate(0, 1.1, -0.9);
    const head = new THREE.Mesh(headGeo, horseMat);
    group.add(head);
    head.name = 'head';

    // Рот (ротовина)
    const mouthGeo = new THREE.SphereGeometry(0.15, 6, 6);
    mouthGeo.translate(0, 1.05, -0.95);
    const mouth = new THREE.Mesh(mouthGeo, Materials.skin);
    mouth.scale.x = 1.5;
    group.add(mouth);

    // Уши
    const earGeo = new THREE.ConeGeometry(0.08, 0.3, 4);
    earGeo.translate(-0.12, 1.25, -0.9);
    const ear1 = new THREE.Mesh(earGeo, horseMat);
    group.add(ear1);

    earGeo.translate(0.24, 0, 0);
    const ear2 = new THREE.Mesh(earGeo, horseMat);
    group.add(ear2);

    // Ноги (4)
    const legGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.8, 6);
    const legPositions = [
        [-0.35, -0.1, 0.3],
        [0.35, -0.1, 0.3],
        [-0.35, -0.1, -0.3],
        [0.35, -0.1, -0.3]
    ];
    for (const [x, y, z] of legPositions) {
        legGeo.translate(x, y, z);
        const leg = new THREE.Mesh(legGeo, horseMat);
        leg.castShadow = true;
        group.add(leg);
        legGeo.translate(-x, -y, -z);
    }

    // Хвост
    const tailGeo = new THREE.CylinderGeometry(0.05, 0.03, 0.7, 4);
    tailGeo.translate(0, 0.3, 0.55);
    const tail = new THREE.Mesh(tailGeo, horseMat);
    tail.rotation.z = Math.PI / 6;
    group.add(tail);

    return group;
}

function createRider() {
    const group = new THREE.Group();

    // Туловище
    const bodyGeo = new THREE.BoxGeometry(0.3, 0.7, 0.2);
    bodyGeo.translate(0, -0.35, 0);
    const body = new THREE.Mesh(bodyGeo, Materials.russianCoat);
    group.add(body);

    // Голова
    const headGeo = new THREE.SphereGeometry(0.18, 8, 8);
    headGeo.translate(0, -0.35, 0);
    const head = new THREE.Mesh(headGeo, Materials.skin);
    group.add(head);

    // Шлем
    const helmetGeo = new THREE.SphereGeometry(0.2, 8, 8);
    helmetGeo.translate(0, -0.28, 0);
    const helmet = new THREE.Mesh(helmetGeo, Materials.metal);
    group.add(helmet);

    // Руки (держат оружие)
    const armGeo = new THREE.BoxGeometry(0.1, 0.6, 0.1);
    armGeo.translate(-0.2, -0.2, 0.15);
    const arm1 = new THREE.Mesh(armGeo, Materials.russianCoat);
    group.add(arm1);

    armGeo.translate(0.4, 0, 0);
    const arm2 = new THREE.Mesh(armGeo, Materials.russianCoat);
    group.add(arm2);

    // Связка ног
    const legGeo = new THREE.BoxGeometry(0.12, 0.5, 0.12);
    legGeo.translate(-0.06, -0.65, 0);
    const leg1 = new THREE.Mesh(legGeo, Materials.russianCoatDark);
    group.add(leg1);

    legGeo.translate(0.12, 0, 0);
    const leg2 = new THREE.Mesh(legGeo, Materials.russianCoatDark);
    group.add(leg2);

    // Копьё (перед ним)
    const spearGeo = new THREE.BoxGeometry(0.06, 0.06, 2.2);
    spearGeo.translate(0, -0.1, 1.1);
    const spear = new THREE.Mesh(spearGeo, Materials.woodDark);
    group.add(spear);

    const spearTipGeo = new THREE.ConeGeometry(0.08, 0.4, 4);
    spearTipGeo.translate(0, -0.1, 2.2);
    const spearTip = new THREE.Mesh(spearTipGeo, Materials.metal);
    group.add(spearTip);

    return group;
}

// ===== Снаряды =====
export function createProjectile(type, scene) {
    if (type === 'arrow') {
        const geo = new THREE.ConeGeometry(0.03, 0.6, 6);
        const mesh = new THREE.Mesh(geo, Materials.metal);
        mesh.rotation.z = Math.PI; // указываем вперёд
        return mesh;
    } else if (type === 'bolt') {
        const geo = new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6);
        const mesh = new THREE.Mesh(geo, Materials.metal);
        mesh.rotation.z = Math.PI / 2;
        return mesh;
    } else if (type === 'stone') {
        const geo = new THREE.SphereGeometry(0.25, 8, 8);
        const mesh = new THREE.Mesh(geo, Materials.stone);
        return mesh;
    } else if (type === 'fire_arrow') {
        const geo = new THREE.ConeGeometry(0.04, 0.6, 6);
        const mesh = new THREE.Mesh(geo, Materials.metal);
        mesh.rotation.z = Math.PI;

        // Добавляем огонь
        const fireGeo = new THREE.SphereGeometry(0.1, 6, 6);
        const fireMesh = new THREE.Mesh(fireGeo, new THREE.MeshStandardMaterial({
            color: 0xff6600,
            emissive: 0xff4400,
            emissiveIntensity: 0.8
        }));
        mesh.add(fireMesh);

        return mesh;
    }
    return null;
}

// ===== Ландшафт и декорации =====
export function createTree(type = 'pine', scale = 1) {
    const group = new THREE.Group();

    // Ствол
    const trunkHeight = 0.8 * scale;
    const trunkRadius = 0.15 * scale;
    const trunkGeo = new THREE.CylinderGeometry(trunkRadius, trunkRadius * 1.2, trunkHeight, 6);
    const trunk = new THREE.Mesh(trunkGeo, Materials.wood);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);

    if (type === 'pine') {
        // Елевые ветки (3-4 уровня)
        const levels = 4;
        for (let i = 0; i < levels; i++) {
            const size = (1.5 - i * 0.3) * scale;
            const y = trunkHeight / 2 + i * 0.4 * scale;
            const leafGeo = new THREE.ConeGeometry(size, 0.8 * scale, 6);
            leafGeo.translate(0, y, 0);
            const leaves = new THREE.Mesh(leafGeo, Materials.pineGreen);
            leaves.castShadow = true;
            leaves.receiveShadow = true;
            group.add(leaves);
        }
    } else {
        // Дуб (поверхностные листья)
        const leafGeo = new THREE.SphereGeometry(0.7 * scale, 8, 8);
        leafGeo.translate(0, trunkHeight + 0.3, 0);
        const leaves = new THREE.Mesh(leafGeo, Materials.green);
        leaves.castShadow = true;
        leaves.receiveShadow = true;
        group.add(leaves);
    }

    return group;
}

export function createRock(size = 1) {
    const geo = new THREE.DodecahedronGeometry(size * 0.5, 1);
    const mesh = new THREE.Mesh(geo, Materials.stone);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
    );
    return mesh;
}

export function createSnowCap(size) {
    const group = new THREE.Group();
    const geo = new THREE.ConeGeometry(size, size * 0.5, 8);
    const mesh = new THREE.Mesh(geo, Materials.snow);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return group;
}

// ===== Поселение (точка защиты) =====
export function createSettlement() {
    const group = new THREE.Group();
    group.name = 'settlement';

    // Центральное здание
    const centerGeo = new THREE.BoxGeometry(3, 2, 3);
    centerGeo.translate(0, 1, 0);
    const center = new THREE.Mesh(centerGeo, Materials.stone);
    center.castShadow = true;
    center.receiveShadow = true;
    group.add(center);
    center.name = 'core';

    // Крыша центрального здания
    const centerRoofGeo = new THREE.ConeGeometry(2.5, 1.5, 4);
    centerRoofGeo.translate(0, 2.75, 0);
    const centerRoof = new THREE.Mesh(centerRoofGeo, Materials.roof);
    group.add(centerRoof);

    // Вспомогательные постройки
    const buildingConfigs = [
        { pos: [4, 0.5, 2], size: [2, 1, 2], angle: 0.3 },
        { pos: [4, 0.5, -2], size: [2, 1, 2], angle: -0.3 },
        { pos: [-4, 0.5, 2], size: [2, 1, 2], angle: -0.3 },
        { pos: [-4, 0.5, -2], size: [2, 1, 2], angle: 0.3 },
        { pos: [0, 0.5, 4], size: [2, 1, 2], angle: 0 },
    ];

    for (const config of buildingConfigs) {
        const geo = new THREE.BoxGeometry(config.size[0], config.size[1], config.size[2]);
        geo.translate(config.pos[0], 1, config.pos[2]);
        const mesh = new THREE.Mesh(geo, Materials.stone);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.rotation.y = config.angle;
        group.add(mesh);

        // Крыша
        const roofGeo = new THREE.ConeGeometry(
            Math.max(config.size[0], config.size[2]) / 2 + 0.2,
            1, 4
        );
        roofGeo.translate(config.pos[0], 1.8, config.pos[2]);
        const roof = new THREE.Mesh(roofGeo, Materials.roof);
        roof.rotation.y = config.angle;
        group.add(roof);
    }

    // Стена вокруг поселения
    const wallHeight = 1.5;
    const wallThickness = 0.5;
    const wallSize = 8;

    const wallGeo1 = new THREE.BoxGeometry(wallSize, wallHeight, wallThickness);
    wallGeo1.translate(0, wallHeight / 2, wallSize / 2);
    const wall1 = new THREE.Mesh(wallGeo1, Materials.darkStone);
    wall1.castShadow = true;
    wall1.receiveShadow = true;
    group.add(wall1);

    const wallGeo2 = new THREE.BoxGeometry(wallThickness, wallHeight, wallSize);
    wallGeo2.translate(wallSize / 2, wallHeight / 2, 0);
    const wall2 = new THREE.Mesh(wallGeo2, Materials.darkStone);
    group.add(wall2);

    wallGeo2.translate(-wallSize, 0, 0);
    const wall3 = new THREE.Mesh(wallGeo2, Materials.darkStone);
    group.add(wall3);

    return group;
}

// ===== Визуальные эффекты =====
export function createDamageEffect(position, scale = 1) {
    const group = new THREE.Group();
    group.position.copy(position);

    const particles = 6;
    for (let i = 0; i < particles; i++) {
        const geo = new THREE.SphereGeometry(0.05 * scale, 4, 4);
        const mat = new THREE.MeshBasicMaterial({
            color: 0xff4444,
            transparent: true,
            opacity: 0.8
        });
        const particle = new THREE.Mesh(geo, mat);

        const angle = (i / particles) * Math.PI * 2;
        const distance = 0.3 * scale;
        particle.position.set(
            Math.cos(angle) * distance,
            0.2 * scale,
            Math.sin(angle) * distance
        );
        group.add(particle);
    }

    return group;
}

export function createBuildingMarker(position) {
    const group = new THREE.Group();
    group.position.copy(position);

    // Платформа для строительства
    const geo = new THREE.CylinderGeometry(0.8, 0.8, 0.1, 8);
    const mat = new THREE.MeshStandardMaterial({
        color: 0x4a9c4a,
        transparent: true,
        opacity: 0.7
    });
    const platform = new THREE.Mesh(geo, mat);
    group.add(platform);

    return group;
}

// ===== Конфигурация башен для моделей =====
// Используем данные из Campaign.js для визуальных характеристик
export const TOWER_VISUAL_CONFIG = {
    arrow: {
        baseR: 1.8,
        height: 6,
        color: 0x8b7d6b
    },
    crossbow: {
        baseR: 1.6,
        height: 7,
        color: 0x7a6b5a
    },
    catapult: {
        baseR: 1.5,
        height: 8,
        color: 0x6a5b4a
    }
};

export { Materials };

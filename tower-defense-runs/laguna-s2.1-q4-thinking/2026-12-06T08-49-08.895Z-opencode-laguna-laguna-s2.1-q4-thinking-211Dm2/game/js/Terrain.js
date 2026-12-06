// ===== Генерация ландшафта: горы, реки, леса, снег =====
import * as THREE from '../lib/three.min.js';
import * as Models from './Models.js';

export class Terrain {
    constructor(scene, levelData) {
        this.scene = scene;
        this.levelData = levelData;
        this.group = new THREE.Group();
        this.group.name = 'terrain';
        this.width = 80;
        this.depth = 80;

        this.generateTerrain();
        this.generateRiver();
        this.generateVegetation();
        this.generateSettlement();
        this.generateSpawnPoint();
        this.generateDecorations();

        scene.add(this.group);
    }

    generateTerrain() {
        // Создаём плоскость с деформацией для горного ландшафта
        const segments = 64;
        const geo = new THREE.PlaneGeometry(this.width, this.depth, segments, segments);
        geo.rotateX(-Math.PI / 2);

        // Применяем " шум " к вершинам для создания гор
        const vertices = geo.attributes.position;
        const heights = new Float32Array(vertices.count);

        for (let i = 0; i < vertices.count; i++) {
            const x = vertices.getX(i);
            const z = vertices.getZ(i);

            // Базовый шум для гор
            let height = this.noise(x * 0.05, z * 0.05) * 3;

            // Добавляем второй слой шума для деталей
            height += this.noise(x * 0.15, z * 0.15) * 1;

            // Уклоняемся от краёв (создаём центральную возвышенность)
            const distFromCenter = Math.sqrt(x * x + z * z) / (this.width / 2);
            height *= Math.max(0.3, 1 - distFromCenter * 0.3);

            // Вписываем путь (делаем долину по центру)
            const pathResult = this.getClosestPathPoint(x, z);
            if (pathResult.dist < 3.5) {
                // Долина
                height *= 0.3 + pathResult.dist / 3.5 * 0.7;
            }

            vertices.setY(i, height);
            heights[i] = height;
        }

        vertices.needsUpdate = true;
        geo.computeVertexNormals();

        // Материал terrain
        const mat = new THREE.MeshStandardMaterial({
            color: 0x2a5a2a,
            roughness: 0.9,
            metalness: 0.0,
            side: THREE.DoubleSide
        });

        this.terrainMesh = new THREE.Mesh(geo, mat);
        this.terrainMesh.receiveShadow = true;
        this.terrainMesh.name = 'terrain';
        this.group.add(this.terrainMesh);

        // Сохраняем высоты для позиционирования объектов
        this.heightData = heights;
        this.vertexCount = vertices.count;

        // Добавляем снег на высоких вершинах
        this.generateSnow();
    }

    // 2D шум (псевдо-Perlin)
    noise(x, y) {
        // Простая реализация шума
        const X = Math.floor(x) & 255;
        const Y = Math.floor(y) & 255;
        const xf = x - Math.floor(x);
        const yf = y - Math.floor(y);

        // Хэш
        const h = (X * 73856093) ^ (Y * 19349663);
        const h1 = (h << 13) | (h >> 19);
        const h2 = ((X + 1) * 73856093) ^ ((Y + 1) * 19349663);
        const h3 = (h2 << 13) | (h2 >> 19);

        // Интерполяция
        const u = this.fade(xf);
        const v = this.fade(yf);

        const a = this.lerp(
            ((h & 0x7fffffff) / 0x7fffffff) * 2 - 1,
            (((h1 & 0x7fffffff) / 0x7fffffff) * 2 - 1),
            u
        );
        const b = this.lerp(
            (((h & 0x7fffffff) / 0x7fffffff) * 2 - 1),
            (((h & 0x7fffffff) / 0x7fffffff) * 2 - 1),
            u
        );

        return this.lerp(a, b, v);
    }

    fade(t) {
        return t * t * t * (t * (t * 6 - 15) + 10);
    }

    lerp(a, b, t) {
        return a + (b - a) * t;
    }

    getClosestPathPoint(x, z) {
        const path = this.levelData.pathPoints;
        let minDist = Infinity;
        let closestPoint = { x: 0, z: 0 };

        // Используем сегменты пути
        for (let i = 0; i < path.length - 1; i++) {
            const p1 = path[i];
            const p2 = path[i + 1];

            // Вектор от p1 к p2
            const dx = p2.x - p1.x;
            const dz = p2.z - p1.z;
            const segLen = Math.sqrt(dx * dx + dz * dz);

            if (segLen === 0) continue;

            // Проекция точки на сегмент
            const t = Math.max(0, Math.min(1,
                ((x - p1.x) * dx + (z - p1.z) * dz) / (segLen * segLen)
            ));

            const projX = p1.x + t * dx;
            const projZ = p1.z + t * dz;

            const dist = Math.sqrt(
                (x - projX) ** 2 + (z - projZ) ** 2
            );

            if (dist < minDist) {
                minDist = dist;
                closestPoint = { x: projX, z: projZ };
            }
        }

        return { dist: minDist, point: closestPoint };
    }

    generateRiver() {
        // Река идёт вдоль долины, слегка отклоняясь
        const path = this.levelData.pathPoints;
        const curvePoints = [];

        for (let i = 0; i < path.length; i++) {
            const p = path[i];
            // Смещаем реку в сторону от пути
            const offset = i % 2 === 0 ? 4 : -4;
            curvePoints.push(new THREE.Vector3(p.x + offset, p.y, p.z));
        }

        // Создаём кривую для реки
        const curve = new THREE.CatmullRomCurve3(curvePoints, false);

        // Создаём геометрию реки
        const riverWidth = 2.5;
        const riverLength = curve.getLength();
        const segments = Math.ceil(riverLength);

        const points = curve.getPoints(segments * 2);

        const riverGroup = new THREE.Group();

        for (let i = 0; i < points.length - 1; i++) {
            const p1 = points[i];
            const p2 = points[i + 1];
            const midX = (p1.x + p2.x) / 2;
            const midZ = (p1.z + p2.z) / 2;

            // Высота реки - в долине
            const terrainHeight = this.getHeightAt(midX, midZ);
            const riverHeight = terrainHeight + 0.1;

            // Создаём планку воды
            const dir = Math.atan2(p2.z - p1.z, p2.x - p1.x);
            const length = Math.sqrt(
                (p2.x - p1.x) ** 2 + (p2.z - p1.z) ** 2
            ) + 0.5;

            const geo = new THREE.BoxGeometry(length, 0.4, riverWidth);
            const mesh = new THREE.Mesh(geo, Models.Materials.water);
            mesh.position.set(midX, riverHeight, midZ);
            mesh.rotation.y = dir;
            mesh.name = 'river';

            riverGroup.add(mesh);
        }

        this.group.add(riverGroup);
        this.river = riverGroup;
    }

    getHeightAt(x, z) {
        // Упрощённый расчёт высоты в точке
        const size = this.width / 2;

        if (x < -size || x > size || z < -size || z > size) {
            return 0;
        }

        x = (x + size) / this.width;
        z = (z + size) / this.width;

        x = Math.max(0, Math.min(1, x));
        z = Math.max(0, Math.min(1, z));

        const xPixel = x * 1000;
        const zPixel = z * 1000;

        const h = this.noise(x * 5, z * 5) * 3;
        const h2 = this.noise(x * 15, z * 15) * 1;
        return Math.max(0, h + h2);
    }

    generateVegetation() {
        const treeCount = 80;
        const treeGroup = new THREE.Group();

        // Позиции для деревьев (избегаем пути и реки)
        const path = this.levelData.pathPoints;

        for (let i = 0; i < treeCount; i++) {
            let x, z;
            let valid = false;
            let attempts = 0;

            while (!valid && attempts < 50) {
                x = (Math.random() - 0.5) * this.width * 0.8;
                z = (Math.random() - 0.5) * this.depth * 0.8;

                // Проверяем расстояние до пути
                const pathResult = this.getClosestPathPoint(x, z);
                if (pathResult.dist < 5) {
                    attempts++;
                    continue;
                }

                // Проверяем расстояние до реки (смещение ~4)
                const riverResult = this.getClosestPathPoint(x + 4, z + 4);
                if (riverResult.dist < 3.5) {
                    attempts++;
                    continue;
                }

                valid = true;
            }

            if (!valid) continue;

            const height = this.getHeightAt(x, z);

            // Случайный тип дерева
            const treeType = Math.random() > 0.3 ? 'pine' : 'oak';
            const treeScale = 0.8 + Math.random() * 0.4;

            const tree = Models.createTree(treeType, treeScale);
            tree.position.set(x, height, z);
            treeGroup.add(tree);
        }

        // Добавляем кусты
        const bushCount = 40;
        for (let i = 0; i < bushCount; i++) {
            let x, z;
            let valid = false;
            let attempts = 0;

            while (!valid && attempts < 30) {
                x = (Math.random() - 0.5) * this.width * 0.85;
                z = (Math.random() - 0.5) * this.depth * 0.85;

                const pathResult = this.getClosestPathPoint(x, z);
                if (pathResult.dist < 4) {
                    attempts++;
                    continue;
                }

                valid = true;
            }

            if (!valid) continue;

            const height = this.getHeightAt(x, z);

            // Кусты из нескольких сфер
            const bush = new THREE.Group();
            for (let j = 0; j < 3; j++) {
                const ballGeo = new THREE.SphereGeometry(0.3 + Math.random() * 0.2, 6, 6);
                const ball = new THREE.Mesh(ballGeo, Models.Materials.green);
                ball.position.set(
                    (Math.random() - 0.5) * 0.4,
                    0.25,
                    (Math.random() - 0.5) * 0.4
                );
                bush.add(ball);
            }

            bush.position.set(x, height + 0.1, z);
            treeGroup.add(bush);
        }

        this.group.add(treeGroup);
        this.vegetation = treeGroup;
    }

    generateSnow() {
        // Снег на высоких вершинах
        const snowParticles = 80;
        const snowGroup = new THREE.Group();

        for (let i = 0; i < snowParticles; i++) {
            const x = (Math.random() - 0.5) * this.width;
            const z = (Math.random() - 0.5) * this.depth;
            const height = this.getHeightAt(x, z);

            if (height > 4) {
                const size = 1 + Math.random() * 2;
                const snowCap = Models.createSnowCap(size);
                snowCap.position.set(x, height + size / 2, z);
                snowGroup.add(snowCap);
            }
        }

        // Добавляем снег на очень высокие точки terrain
        const vertices = this.terrainMesh.geometry.attributes.position;
        for (let i = 0; i < vertices.count; i++) {
            const y = vertices.getY(i);
            if (y > 5) {
                // Добавляем снежный материал в этой точке
                // (упрощённо: создаём небольшие снежные платформы)
            }
        }

        this.group.add(snowGroup);
        this.snow = snowGroup;
    }

    generateSettlement() {
        // Поселение на конце пути
        const endPoint = this.levelData.pathPoints[this.levelData.pathPoints.length - 1];
        const height = this.getHeightAt(endPoint.x, endPoint.z);

        this.settlement = Models.createSettlement();
        this.settlement.position.set(endPoint.x, height, endPoint.z);
        this.settlement.rotation.y = Math.atan2(
            this.levelData.pathPoints[this.levelData.pathPoints.length - 2].x - endPoint.x,
            this.levelData.pathPoints[this.levelData.pathPoints.length - 2].z - endPoint.z
        );

        this.group.add(this.settlement);
    }

    generateSpawnPoint() {
        // Точка спауна врагов
        const startPoint = this.levelData.pathPoints[0];
        const height = this.getHeightAt(startPoint.x, startPoint.z);

        const spawnGroup = new THREE.Group();
        spawnGroup.name = 'spawn_point';

        // Индикатор точки спауна
        const markerGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.2, 8);
        const markerMat = new THREE.MeshStandardMaterial({
            color: 0x8b4513,
            emissive: 0x442200,
            emissiveIntensity: 0.5
        });
        const marker = new THREE.Mesh(markerGeo, markerMat);
        marker.position.y = height + 0.15;
        spawnGroup.add(marker);

        // Иконка
        const flagGeo = new THREE.ConeGeometry(0.3, 0.8, 4);
        const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({
            color: 0x8b0000
        }));
        flag.position.y = height + 0.6;
        spawnGroup.add(flag);

        spawnGroup.position.set(startPoint.x, height, startPoint.z);
        this.group.add(spawnGroup);
        this.spawnPoint = spawnGroup;
    }

    generateDecorations() {
        // Добавляем крупные скалы на перевалы
        const rockCount = 20;
        for (let i = 0; i < rockCount; i++) {
            const x = (Math.random() - 0.5) * this.width * 0.7;
            const z = (Math.random() - 0.5) * this.depth * 0.7;
            const height = this.getHeightAt(x, z);

            if (height > 3 && height < 6) {
                const size = 0.8 + Math.random() * 0.7;
                const rock = Models.createRock(size);
                rock.position.set(x, height + 0.1, z);
                this.group.add(rock);
            }
        }

        // Добавляем детали поселения: кованые ограждения
        if (this.settlement) {
            const fenceHeight = 0.8;
            const fenceThickness = 0.1;
            const fenceSize = 8.5;

            for (let i = 0; i < 4; i++) {
                const angle = (i / 4) * Math.PI * 2;
                const x = Math.sin(angle) * fenceSize;
                const z = Math.cos(angle) * fenceSize;

                const fenceGeo = new THREE.BoxGeometry(
                    Math.abs(Math.sin(angle)) * fenceSize * 2 + fenceThickness,
                    fenceThickness,
                    Math.abs(Math.cos(angle)) * fenceSize * 2 + fenceThickness
                );

                const fence = new THREE.Mesh(fenceGeo, Models.Materials.woodDark);
                fence.position.set(
                    x / 2,
                    fenceHeight,
                    z / 2
                );
                this.settlement.add(fence);
            }
        }
    }

    getHeightAtSimple(x, z) {
        return this.getHeightAt(x, z);
    }

    getPathWorldPositions() {
        const positions = [];
        const path = this.levelData.pathPoints;

        for (const p of path) {
            const height = this.getHeightAt(p.x, p.z);
            positions.push(new THREE.Vector3(p.x, height, p.z));
        }

        return positions;
    }
}

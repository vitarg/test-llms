import * as THREE from 'three';
import { Assets } from './assets.js';

export class World {
    constructor(engine) {
        this.engine = engine;
        this.currentLevelIndex = 0;
        this.levels = [
            this.createLevel1(),
            this.createLevel2(),
            this.createLevel3()
        ];
        this.currentLevel = null;
        this.group = new THREE.Group();
        this.engine.scene.add(this.group);
    }

    createLevel1() {
        // Level 1: Green Valley
        const path = [
            new THREE.Vector3(-40, 0.1, -20),
            new THREE.Vector3(-10, 0.1, -20),
            new THREE.Vector3(10, 0.1, 0),
            new THREE.Vector3(-10, 0.1, 20),
            new THREE.Vector3(40, 0.1, 20)
        ];

        return {
            name: "Green Gorge",
            terrainType: 'grass',
            path,
            spawnPoint: path[0],
            settlementPoint: path[path.length - 1],
            towerSpots: [
                { pos: new THREE.Vector3(-25, 0, -30), type: 'tower' },
                { pos: new THREE.Vector3(0, 0, -10), type: 'tower' },
                { pos: new THREE.Vector3(25, 0, 30), type: 'tower' },
            ],
            waves: [
                { count: 5, interval: 2, enemyType: 'infantry' },
                { count: 10, interval: 1.5, enemyType: 'infantry' },
                { count: 3, interval: 3, enemyType: 'cavalry' }
            ]
        };
    }

    createLevel2() {
        // Level 2: River Crossing
        const path = [
            new THREE.Vector3(-40, 0.1, 0),
            new THREE.Vector3(-20, 0.1, 0),
            new THREE.Vector3(-20, 0.1, 15),
            new THREE.Vector3(0, 0.1, 15),
            new THREE.Vector3(0, 0.1, -15),
            new THREE.Vector3(20, 0.1, -15),
            new THREE.Vector3(40, 0.1, -15)
        ];

        return {
            name: "River Crossing",
            terrainType: 'grass',
            path,
            spawnPoint: path[0],
            settlementPoint: path[path.length - 1],
            towerSpots: [
                { pos: new THREE.Vector3(-30, 0, 10), type: 'tower' },
                { pos: new THREE.Vector3(0, 0, 0), type: 'tower' },
                { pos: new THREE.Vector3(20, 0, -10), type: 'tower' },
            ],
            waves: [
                { count: 8, interval: 2, enemyType: 'infantry' },
                { count: 5, interval: 2, enemyType: 'cavalry' },
                { count: 12, interval: 1, enemyType: 'infantry' },
                { count: 5, interval: 3, enemyType: 'cavalry' }
            ]
        };
    }

    createLevel3() {
        // Level 3: Snowy Ridge
        const path = [
            new THREE.Vector3(-40, 0.1, -40),
            new THREE.Vector3(-20, 0.1, -20),
            new THREE.Vector3(0, 0.1, -30),
            new THREE.Vector3(20, 0.1, -10),
            new THREE.Vector3(0, 0.1, 10),
            new THREE.Vector3(40, 0.1, 40)
        ];

        return {
            name: "Snowy Ridge",
            terrainType: 'snow',
            path,
            spawnPoint: path[0],
            settlementPoint: path[path.length - 1],
            towerSpots: [
                { pos: new THREE.Vector3(-20, 0, -40), type: 'tower' },
                { pos: new THREE.Vector3(0, 0, -10), type: 'tower' },
                { pos: new THREE.Vector3(20, 0, 10), type: 'tower' },
            ],
            waves: [
                { count: 10, interval: 2, enemyType: 'infantry' },
                { count: 8, interval: 2, enemyType: 'cavalry' },
                { count: 15, interval: 1, enemyType: 'infantry' },
                { count: 10, interval: 2, enemyType: 'cavalry' }
            ]
        };
    }

    loadLevel(index) {
        // Clear current level
        while(this.group.children.length > 0){ 
            this.group.remove(this.group.children[0]); 
        }

        this.currentLevelIndex = index;
        this.currentLevel = this.levels[index];

        // Create Terrain
        const terrainGeo = new THREE.PlaneGeometry(200, 200);
        let terrainMat;
        if (this.currentLevel.terrainType === 'grass') {
            terrainMat = new THREE.MeshStandardMaterial({ map: Assets.createGrassTexture() });
        } else {
            terrainMat = new THREE.MeshStandardMaterial({ map: Assets.createSnowTexture() });
        }
        const terrain = new THREE.Mesh(terrainGeo, terrainMat);
        terrain.rotation.x = -Math.PI / 2;
        terrain.receiveShadow = true;
        this.group.add(terrain);

        // Create Path (Road)
        const pathPoints = this.currentLevel.path.map(p => p.clone().add(new THREE.Vector3(0, 0.05, 0)));
        const roadCurve = new THREE.CatmullRomCurve3(pathPoints);
        const roadGeo = new THREE.TubeGeometry(roadCurve, 64, 3, 8, false);
        const roadMat = new THREE.MeshStandardMaterial({ map: Assets.createDirtTexture() });
        const road = new THREE.Mesh(roadGeo, roadMat);
        road.scale.y = 0.1; // Flatten the tube to make it a road
        road.receiveShadow = true;
        this.group.add(road);

        // Add some "mountains" (conical hills)
        for(let i=0; i<15; i++) {
            const hillGeo = new THREE.ConeGeometry(10 + Math.random()*20, 20 + Math.random()*30, 6);
            const hillMat = new THREE.MeshStandardMaterial({ color: 0x555555 });
            const hill = new THREE.Mesh(hillGeo, hillMat);
            hill.position.set(
                (Math.random() - 0.5) * 180,
                10,
                (Math.random() - 0.5) * 180
            );
            // Avoid placing hills on the path too much
            hill.receiveShadow = true;
            hill.castShadow = true;
            this.group.add(hill);
        }

        // Settlement Base
        const settlementGeo = new THREE.BoxGeometry(10, 2, 10);
        const settlementMat = new THREE.MeshStandardMaterial({ color: 0x888888 });
        const settlement = new THREE.Mesh(settlementGeo, settlementMat);
        settlement.position.copy(this.currentLevel.settlementPoint);
        settlement.position.y = 1;
        settlement.receiveShadow = true;
        this.group.add(settlement);

        // Set camera target to center of level
        this.engine.controls.target.set(0, 0, 0);
    }
}

import * as THREE from 'three';

export class Projectile {
    constructor(scene, startPos, target, damage, speed, color, onHit) {
        this.scene = scene;
        this.damage = damage;
        this.speed = speed;
        this.onHit = onHit;
        this.isDead = false;

        const geo = new THREE.SphereGeometry(0.2, 8, 8);
        const mat = new THREE.MeshBasicMaterial({ color });
        this.mesh = new THREE.Mesh(geo, mat);
        this.mesh.position.copy(startPos);
        this.scene.add(this.mesh);

        this.target = target;
        this.direction = new THREE.Vector3().subVectors(target.position, startPos).normalize();
    }

    update(delta) {
        if (this.isDead) return;

        this.mesh.position.addScaledVector(this.direction, this.speed * delta);

        // Check distance to target
        if (this.mesh.position.distanceTo(this.target.position) < 0.5) {
            this.hit();
        }

        // Check if target is dead or gone
        if (!this.target.alive || this.target.position.distanceTo(this.mesh.position) > 100) {
            this.destroy();
        }
    }

    hit() {
        this.onHit(this.target, this.damage);
        this.destroy();
    }

    destroy() {
        this.isDead = true;
        this.scene.remove(this.mesh);
    }
}

export class Enemy {
    constructor(scene, type, path, settlement, reward) {
        this.scene = scene;
        this.type = type;
        this.path = path;
        this.settlement = settlement;
        this.reward = reward;
        this.alive = true;
        this.pathIndex = 0;

        // Stats based on type
        if (type === 'infantry') {
            this.hp = 50;
            this.maxHp = 50;
            this.speed = 5;
            this.color = 0x2e7d32; // Green
            this.size = 0.8;
        } else { // cavalry
            this.hp = 120;
            this.maxHp = 120;
            this.speed = 9;
            this.color = 0xb71c1c; // Red
            this.size = 1.2;
        }

        this.group = new THREE.Group();
        
        // Simple Body
        const bodyGeo = new THREE.CapsuleGeometry(this.size/2, this.size, 4, 8);
        const bodyMat = new THREE.MeshStandardMaterial({ color: this.color });
        this.mesh = new THREE.Mesh(bodyGeo, bodyMat);
        this.mesh.castShadow = true;
        this.group.add(this.mesh);

        // If cavalry, add a "horse"
        if (type === 'cavalry') {
            const horseGeo = new THREE.BoxGeometry(this.size, this.size/2, this.size * 1.5);
            const horseMat = new THREE.MeshStandardMaterial({ color: 0x5d4037 });
            const horse = new THREE.Mesh(horseGeo, horseMat);
            horse.position.y = -this.size/2;
            this.group.add(horse);
        }

        this.group.position.copy(this.path[0]);
        this.scene.add(this.group);
    }

    update(delta) {
        if (!this.alive) return;

        const targetPoint = this.path[this.pathIndex + 1];
        if (!targetPoint) {
            this.reachSettlement();
            return;
        }

        const direction = new THREE.Vector3().subVectors(targetPoint, this.group.position).normalize();
        this.group.position.addScaledVector(direction, this.speed * delta);
        this.group.lookAt(targetPoint);

        if (this.group.position.distanceTo(targetPoint) < 0.5) {
            this.pathIndex++;
        }
    }

    takeDamage(amount) {
        this.hp -= amount;
        if (this.hp <= 0) {
            this.die();
        }
    }

    die() {
        this.alive = false;
        this.scene.remove(this.group);
    }

    reachSettlement() {
        this.alive = false;
        this.scene.remove(this.group);
        this.settlement.reduceHealth(this.type === 'infantry' ? 10 : 25);
        this.onReached();
    }

    onReached() {} // Overridden by manager
}

export class Tower {
    constructor(scene, type, position, manager) {
        this.scene = scene;
        this.type = type;
        this.position = position;
        this.manager = manager;
        this.level = 1;
        this.lastShot = 0;
        this.alive = true;

        this.group = new THREE.Group();
        this.group.position.copy(position);
        this.setupModel();
        this.scene.add(this.group);
    }

    setupModel() {
        // Clear existing
        while(this.group.children.length > 0){ this.group.remove(this.group.children[0]); }

        const towerData = {
            archer: { color: 0x8d6e63, height: 4, radius: 1.2, range: 25, fireRate: 1.0, damage: 10, bulletColor: 0xffffff },
            musket: { color: 0x616161, height: 5, radius: 1.5, range: 35, fireRate: 2.5, damage: 30, bulletColor: 0xffff00 },
            cannon: { color: 0x424242, height: 2, radius: 2, range: 50, fireRate: 5.0, damage: 80, bulletColor: 0xff4400 }
        };

        const data = towerData[this.type];
        // Apply level scaling
        const scale = 1 + (this.level - 1) * 0.3;
        
        // Base
        const baseGeo = new THREE.CylinderGeometry(data.radius * scale, data.radius * scale, 1, 8);
        const baseMat = new THREE.MeshStandardMaterial({ color: 0x5d4037 });
        const base = new THREE.Mesh(baseGeo, baseMat);
        base.position.y = 0.5;
        this.group.add(base);

        // Tower body (tapered cylinder for Chechen style)
        const bodyGeo = new THREE.CylinderGeometry(data.radius * scale * 0.7, data.radius * scale, data.height * scale, 8);
        const bodyMat = new THREE.MeshStandardMaterial({ color: data.color });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 1 + (data.height * scale) / 2;
        this.group.add(body);

        this.range = data.range * scale;
        this.fireRate = data.fireRate / scale;
        this.damage = data.damage * scale;
        this.bulletColor = data.bulletColor;
    }

    update(delta, currentTime, enemies) {
        if (!this.alive) return;

        if (currentTime - this.lastShot > this.fireRate) {
            const target = this.findTarget(enemies);
            if (target) {
                this.shoot(target);
                this.lastShot = currentTime;
            }
        }
    }

    findTarget(enemies) {
        let closest = null;
        let minDist = this.range;

        for (const enemy of enemies) {
            if (!enemy.alive) continue;
            const dist = this.group.position.distanceTo(enemy.group.position);
            if (dist < minDist) {
                minDist = dist;
                closest = enemy;
            }
        }
        return closest;
    }

    shoot(target) {
        this.manager.spawnProjectile(
            this.group.position.clone().add(new THREE.Vector3(0, 3, 0)),
            target,
            this.damage,
            20,
            this.bulletColor,
            (t, dmg) => t.takeDamage(dmg)
        );
    }

    upgrade() {
        this.level++;
        this.setupModel();
    }

    destroy() {
        this.alive = false;
        this.scene.remove(this.group);
    }
}

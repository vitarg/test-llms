export const TOWERS = [
  { name: 'Стрелковая', cost: 70, description: 'Часто стреляет по одиночной цели.', range: 11, upgrade: 60, benefit: 'Урон 8 → 13, выше темп огня.', damage: 8, improved: 13, interval: 0.62 },
  { name: 'Дозорная', cost: 100, description: 'Меткий стрелок достаёт гвардию издалека.', range: 17, upgrade: 85, benefit: 'Урон 24 → 40, дальность 17 → 19.', damage: 24, improved: 40, interval: 1.65 },
  { name: 'Орудийная', cost: 140, description: 'Поражает несколько целей одним залпом.', range: 13, upgrade: 110, benefit: 'Урон 25 → 39, больше радиус взрыва.', damage: 25, improved: 39, interval: 2.15 },
];

const TROOPS = {
  infantry: { hp: 32, speed: 2.65, reward: 5, leak: 1 },
  cavalry: { hp: 40, speed: 4.25, reward: 7, leak: 1 },
  guard: { hp: 79, speed: 2.05, reward: 10, leak: 2 },
};

function route(points) {
  let distance = 0;
  const segments = [];
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1];
    const dx = points[i][0] - x;
    const dz = points[i][1] - z;
    const length = Math.hypot(dx, dz);
    if (!length) continue;
    segments.push({ x, z, dx, dz, length, start: distance, angle: Math.atan2(dx, dz) });
    distance += length;
  }
  return { segments, distance };
}

function roster(level, wave) {
  const duration = 34 + wave * 1.1;
  if (level === 0) {
    const count = 10 + 3 * (wave - 1);
    return Array.from({ length: count }, (_, i) => {
      let kind = 'infantry';
      if (wave >= 3 && (i + wave) % (wave >= 5 ? 4 : 6) === 0) kind = 'guard';
      else if (wave >= 2 && i % 5 <= (wave >= 4 ? 1 : 0)) kind = 'cavalry';
      return { kind, lane: 0, at: duration * i / (count - 1) };
    });
  }
  const arrivals = [];
  const groups = 3 + Math.floor(wave / 2);
  for (let group = 0; group < groups; group++) {
    const at = group * duration / (groups - 1);
    if (level === 1) {
      // Dismounted troops enter first. Faster squadrons catch them near the bend.
      arrivals.push({ kind: wave >= 3 && group % 2 === 0 ? 'guard' : 'infantry', lane: 0, at });
      const riders = 3 + Math.floor((wave - 1) / 2);
      for (let i = 0; i < riders; i++) arrivals.push({ kind: 'cavalry', lane: 0, at: at + 2 + i * 1.12 });
    } else {
      const foot = 4 + Math.floor(wave / 2);
      for (let i = 0; i < foot; i++) arrivals.push({ kind: 'infantry', lane: 0, at: at + i * 0.48 });
      arrivals.push({ kind: 'guard', lane: 1, at });
      if (wave >= 4) arrivals.push({ kind: 'guard', lane: 1, at: at + 1.3 });
      for (let i = 0; i < Math.ceil(wave / 3); i++) arrivals.push({ kind: 'cavalry', lane: 1, at: at + 3.5 + i * 1.1 });
    }
  }
  return arrivals.sort((a, b) => a.at - b.at);
}

export class Battle {
  constructor(level, map, events = () => {}) {
    this.level = level;
    this.map = map;
    this.events = events;
    this.routes = map.paths.map(route);
    this.hp = 20;
    this.money = [240, 260, 290][level];
    this.wave = 0;
    this.total = [5, 6, 7][level];
    this.active = false;
    this.paused = false;
    this.outcome = null;
    this.enemies = [];
    this.towers = [];
    this.nextId = 0;
  }

  scoutRoutes() {
    const counts = this.routes.map(() => ({ infantry: 0, cavalry: 0, guard: 0 }));
    const wave = this.active ? this.wave : Math.min(this.total, this.wave + 1);
    for (const { kind, lane } of roster(this.level, wave)) counts[lane % counts.length][kind]++;
    return counts;
  }

  scout() {
    const counts = { infantry: 0, cavalry: 0, guard: 0 };
    for (const lane of this.scoutRoutes()) for (const kind of Object.keys(counts)) counts[kind] += lane[kind];
    return counts;
  }

  start() {
    if (this.active || this.paused || this.outcome || this.wave >= this.total) return false;
    this.wave++;
    this.active = true;
    this.queue = roster(this.level, this.wave);
    this.spawnIndex = 0;
    this.waveTime = 0;
    this.events('waveStart', { wave: this.wave });
    return true;
  }

  build(pad, type) {
    const spec = TOWERS[type];
    if (this.paused || this.outcome || !spec || !this.map.pads[pad] || this.money < spec.cost || this.towers.some(t => t.pad === pad)) return false;
    const tower = { pad, type, level: 1, cooldown: 0 };
    this.money -= spec.cost;
    this.towers.push(tower);
    this.events('build', { tower });
    return true;
  }

  upgrade(pad) {
    const tower = this.towers.find(t => t.pad === pad);
    if (this.paused || this.outcome || !tower || tower.level !== 1) return false;
    const cost = TOWERS[tower.type].upgrade;
    if (this.money < cost) return false;
    this.money -= cost;
    tower.level = 2;
    this.events('upgrade', { tower });
    return true;
  }

  spawn() {
    const index = this.spawnIndex++;
    const { kind, lane } = this.queue[index];
    const path = this.routes[lane % this.routes.length];
    const first = path.segments[0];
    const maxHp = Math.round(TROOPS[kind].hp * (1 + 0.24 * (this.wave - 1) + 0.19 * this.level));
    this.enemies.push({
      id: this.nextId++, kind, path, segment: 0, distance: 0,
      x: first.x, z: first.z, angle: first.angle, phase: index * 2.4, hp: maxHp, maxHp,
    });
  }

  move(enemy, dt) {
    const path = enemy.path;
    const speed = TROOPS[enemy.kind].speed * (this.level === 1 && enemy.kind === 'cavalry' ? 1.18 : 1);
    enemy.distance += speed * dt;
    if (enemy.distance >= path.distance) {
      const last = path.segments[path.segments.length - 1];
      enemy.x = last.x + last.dx;
      enemy.z = last.z + last.dz;
      enemy.hp = 0;
      this.hp = Math.max(0, this.hp - TROOPS[enemy.kind].leak);
      this.events('leak', { enemy, x: enemy.x, z: enemy.z });
      return;
    }
    let segment = path.segments[enemy.segment];
    while (enemy.distance >= segment.start + segment.length) segment = path.segments[++enemy.segment];
    const t = (enemy.distance - segment.start) / segment.length;
    enemy.x = segment.x + t * segment.dx;
    enemy.z = segment.z + t * segment.dz;
    enemy.angle = segment.angle;
    enemy.phase += speed * dt * 3.4;
  }

  shoot(tower, dt) {
    tower.cooldown = Math.max(0, tower.cooldown - dt);
    if (tower.cooldown > 0) return;
    const from = this.map.pads[tower.pad];
    const spec = TOWERS[tower.type];
    const improved = tower.level === 2;
    const range = spec.range + (improved && tower.type === 1 ? 2 : 0);
    let target;
    let leastRemaining = Infinity;
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0 || Math.hypot(from[0] - enemy.x, from[1] - enemy.z) > range) continue;
      const remaining = enemy.path.distance - enemy.distance;
      if (remaining < leastRemaining) {
        target = enemy;
        leastRemaining = remaining;
      }
    }
    if (!target) return;
    tower.cooldown = spec.interval * (improved && tower.type === 0 ? 0.86 : 1);
    this.events('fire', { tower, enemy: target, from, to: [target.x, target.z], type: tower.type });
    const splash = improved ? 4.6 : 3.4;
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      if (enemy !== target && (tower.type !== 2 || Math.hypot(target.x - enemy.x, target.z - enemy.z) > splash)) continue;
      const armor = enemy.kind === 'guard' && tower.type === 0 ? 0.6 : 1;
      enemy.hp -= Math.round((improved ? spec.improved : spec.damage) * armor);
      if (enemy.hp <= 0) {
        enemy.hp = 0;
        this.money += TROOPS[enemy.kind].reward;
        this.events('kill', { enemy, x: enemy.x, z: enemy.z });
      }
    }
  }

  tick(dt) {
    if (!Number.isFinite(dt) || this.paused) return;
    while (this.active && dt > 0) {
      const step = Math.min(dt, 0.1);
      dt -= step;
      this.waveTime += step;
      while (this.spawnIndex < this.queue.length && this.queue[this.spawnIndex].at <= this.waveTime) this.spawn();
      for (const enemy of this.enemies) this.move(enemy, step);
      if (this.hp > 0) for (const tower of this.towers) this.shoot(tower, step);
      this.enemies = this.enemies.filter(enemy => enemy.hp > 0);
      if (this.hp <= 0) this.outcome = 'loss';
      else if (this.spawnIndex === this.queue.length && this.enemies.length === 0) {
        const reward = 25 + this.wave * 3;
        this.money += reward;
        this.active = false;
        if (this.wave === this.total) this.outcome = 'win';
        this.events('waveEnd', { wave: this.wave, reward });
      }
      if (this.outcome) {
        this.active = false;
        this.events('finish', { outcome: this.outcome });
      }
    }
  }
}

// Дымовой тест: поднимает dist/, прогоняет игру в headless Chrome,
// проверяет консоль на ошибки, делает скриншоты. Запуск: node smoke.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve('./dist');
const SHOTS = path.resolve('./shots');
fs.mkdirSync(SHOTS, { recursive: true });

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--window-size=1600,900',
    '--autoplay-policy=no-user-gesture-required',
  ],
});

const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 900 });

const errors = [];
page.on('console', m => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});
page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message)));

const shot = (name) => page.screenshot({ path: path.join(SHOTS, name) });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function ev(fn, ...args) {
  return page.evaluate(fn, ...args);
}

try {
  console.log('→ загрузка страницы…');
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle0', timeout: 60000 });
  await page.waitForFunction('window.__game && window.__game.world', { timeout: 60000 });
  await sleep(2500); // дать сцене прогреться

  // ---- Уровень 1 ----
  const st0 = await ev(() => {
    const g = window.__game;
    return { state: g.state, level: g.level.id, silver: g.silver, hp: g.villageHp };
  });
  console.log('→ старт:', JSON.stringify(st0));
  if (st0.state !== 'build' || st0.level !== 1) throw new Error('неверное стартовое состояние');
  await shot('01-level1-start.png');

  // панорама: горы, река, снег
  await ev(() => { const g = window.__game; g.cam.dist = 64; g.cam.pitch = 0.7; });
  await sleep(1200);
  await shot('01b-panorama.png');
  await ev(() => { const g = window.__game; g.cam.dist = 36; g.cam.pitch = 0.92; });
  await sleep(600);

  // найти валидные точки у дороги и поставить 3 башни
  const placed = await ev(() => {
    const g = window.__game;
    g.silver += 200; // 280 не хватает на три башни (305) — докладываем для теста
    const p = g.world.paths[0];
    const spots = [];
    for (let d = p.length * 0.25; d < p.length * 0.85 && spots.length < 3; d += 1.5) {
      const q = p.pointAt(d);
      for (const off of [5, -5, 6.5, -6.5, 8, -8]) {
        const x = q.x - q.dz * off, z = q.z + q.dx * off;
        if (spots.some(s => Math.hypot(s.x - x, s.z - z) < 7)) continue;
        if (g._canPlaceAt(x, z).ok) { spots.push({ x, z }); break; }
      }
    }
    const types = ['archer', 'musket', 'stone'];
    const res = [];
    spots.forEach((s, i) => res.push(g.debugPlace(types[i], s.x, s.z)));
    return { spots: spots.length, res, silver: g.silver, towers: g.towers.length };
  });
  console.log('→ постройка:', JSON.stringify(placed));
  if (placed.towers !== 3) throw new Error('башни не поставились: ' + JSON.stringify(placed));

  // выбрать башню, проверить панель и улучшение
  const upg = await ev(() => {
    const g = window.__game;
    g.selectTower(g.towers[0]);
    const panelVisible = !document.getElementById('tower-panel').classList.contains('hidden');
    g.silver += 500;
    g.upgradeTower(g.towers[0]);
    return {
      panelVisible,
      level: g.towers[0].level,
      dmg: g.towers[0].stats.dmg,
      ringVisible: g.towers[0].rangeRing.visible,
      ringInScene: !!g.towers[0].rangeRing.parent,
    };
  });
  console.log('→ улучшение:', JSON.stringify(upg));
  if (!upg.panelVisible || upg.level !== 1 || !upg.ringInScene) throw new Error('панель/улучшение сломаны');
  await shot('02-tower-selected.png');

  // запустить волну настоящей кликой
  await page.click('#btn-start-wave');
  await sleep(1500);
  const spawned = await ev(() => ({ enemies: window.__game.enemies.length }));
  console.log('→ заспавнено:', JSON.stringify(spawned));
  if (spawned.enemies < 1) throw new Error('враги не заспавнились');

  // проверить, что башни действительно стреляют (без прямого урона)
  await ev(() => { window.__game.speed = 3; });
  const fired = await (async () => {
    const t0 = Date.now();
    while (Date.now() - t0 < 45000) {
      const hit = await ev(() => window.__game.enemies.some(e => e.alive && e.hp < e.maxHp));
      if (hit) return true;
      await sleep(300);
    }
    return false;
  })();
  console.log('→ башни поразили врага:', fired);
  if (!fired) throw new Error('башни не стреляют');
  await shot('03-wave-combat.png');

  // прокрутить волну: ускорение + добивание
  await ev(() => { window.__game.speed = 6; });
  const cleared = await (async () => {
    const t0 = Date.now();
    while (Date.now() - t0 < 90000) {
      const st = await ev(() => {
        const g = window.__game;
        g.enemies.forEach(e => { if (e.alive && e.state !== 'dead') e.takeDamage(400, 'stone'); });
        return { state: g.state, wave: g.waveIndex, silver: g.silver };
      });
      if (st.state === 'build' && st.wave >= 1) return st;
      if (st.state === 'over') throw new Error('поражение на 1-й волне?!');
      await sleep(350);
    }
    throw new Error('таймаут волны 1');
  })();
  console.log('→ волна 1 отбита:', JSON.stringify(cleared));
  await ev(() => { window.__game.speed = 1; });
  await shot('04-after-wave1.png');

  // пауза: улучшение запрещено
  const pauseTest = await ev(() => {
    const g = window.__game;
    g.togglePause();
    const lvBefore = g.towers[1].level;
    g.upgradeTower(g.towers[1]);
    const lvAfter = g.towers[1].level;
    g.togglePause();
    return { paused: g.paused, blocked: lvBefore === lvAfter };
  });
  console.log('→ пауза:', JSON.stringify(pauseTest));
  if (!pauseTest.blocked) throw new Error('улучшение в паузе прошло');

  // ---- Уровень 2 ----
  console.log('→ уровень 2…');
  await ev(() => window.__game.loadLevel(2));
  await sleep(1500);
  await page.click('#ov-close'); // брифинг
  await sleep(300);
  const l2 = await ev(() => {
    const g = window.__game;
    g.silver += 800;
    const out = [];
    for (const p of g.world.paths) {
      let done = false;
      for (let d = p.length * 0.3; d < p.length * 0.8 && !done; d += 1.5) {
        const q = p.pointAt(d);
        for (const off of [5, -5, 6.5, -6.5]) {
          const x = q.x - q.dz * off, z = q.z + q.dx * off;
          if (g._canPlaceAt(x, z).ok) { out.push(g.debugPlace('stone', x, z)); done = true; break; }
        }
      }
    }
    g.debugPlace('musket', ...(() => { const p = g.world.paths[0].pointAt(g.world.paths[0].length * 0.5); return [p.x + 5, p.z]; })());
    return { towers: g.towers.length, paths: g.world.paths.length };
  });
  console.log('→ уровень 2 башни:', JSON.stringify(l2));
  if (l2.paths !== 2 || l2.towers < 2) throw new Error('уровень 2: проблема с постройкой');
  await shot('05-level2.png');
  await page.click('#btn-start-wave');
  await ev(() => { window.__game.speed = 6; });
  await (async () => {
    const t0 = Date.now();
    while (Date.now() - t0 < 90000) {
      const st = await ev(() => {
        const g = window.__game;
        g.enemies.forEach(e => { if (e.alive && e.state !== 'dead') e.takeDamage(500, 'stone'); });
        return { state: g.state, wave: g.waveIndex };
      });
      if (st.state === 'build' && st.wave >= 1) break;
      if (st.state === 'over') throw new Error('поражение на уровне 2?!');
      await sleep(350);
    }
  })();
  console.log('→ уровень 2: волна 1 отбита');

  // ---- Уровень 3: весь уровень до победы ----
  console.log('→ уровень 3…');
  await ev(() => window.__game.loadLevel(3));
  await sleep(1500);
  await page.click('#ov-close');
  await sleep(300);
  const l3 = await ev(() => {
    const g = window.__game;
    g.silver += 3000;
    // башни у моста и у брода
    let n = 0;
    for (const p of g.world.paths) {
      for (let d = p.length * 0.35; d < p.length * 0.9 && n < 8; d += 2) {
        const q = p.pointAt(d);
        for (const off of [5, -5, 6.5, -6.5]) {
          const x = q.x - q.dz * off, z = q.z + q.dx * off;
          if (g._canPlaceAt(x, z).ok) {
            g.debugPlace(n % 2 ? 'musket' : 'stone', x, z);
            n++;
            break;
          }
        }
      }
    }
    return { towers: g.towers.length };
  });
  console.log('→ уровень 3 башни:', JSON.stringify(l3));
  await shot('06-level3.png');
  await ev(() => { window.__game.speed = 6; });

  // прогнать все волны
  let victory = false;
  for (let w = 0; w < 7 && !victory; w++) {
    await page.click('#btn-start-wave');
    const t0 = Date.now();
    while (Date.now() - t0 < 120000) {
      const st = await ev(() => {
        const g = window.__game;
        g.enemies.forEach(e => { if (e.alive && e.state !== 'dead') e.takeDamage(600, 'stone'); });
        return { state: g.state, wave: g.waveIndex, hp: g.villageHp };
      });
      if (st.state === 'over') { victory = true; break; }
      if (st.state === 'build') break;
      await sleep(350);
    }
    console.log(`   волна ${w + 1} завершена`);
  }
  await sleep(1800); // оверлей победы появляется с задержкой
  const vic = await ev(() => {
    const card = document.getElementById('overlay-card');
    return {
      overlayVisible: !document.getElementById('overlay').classList.contains('hidden'),
      text: card.textContent.slice(0, 120),
      save: localStorage.getItem('bashnya-gor-save-v1'),
    };
  });
  console.log('→ победа:', JSON.stringify(vic));
  if (!vic.overlayVisible || !vic.text.includes('выстояло')) throw new Error('оверлей победы не появился');
  if (!vic.save || !vic.save.includes('"unlocked":3')) throw new Error('прогресс не сохранён: ' + vic.save);
  await shot('07-victory.png');

  // ---- Поражение и рестарт ----
  console.log('→ проверка поражения…');
  await ev(() => { window.__game.ui._closeOverlay(); window.__game.loadLevel(1); window.__game.speed = 6; });
  await sleep(1200);
  const defeat = await (async () => {
    await ev(() => { window.__game.villageHp = 1; });
    await page.click('#btn-start-wave');
    const t0 = Date.now();
    while (Date.now() - t0 < 120000) {
      const st = await ev(() => ({ state: window.__game.state, hp: window.__game.villageHp }));
      if (st.state === 'over') break;
      await sleep(400);
    }
    await sleep(1400);
    return ev(() => {
      const card = document.getElementById('overlay-card');
      return {
        overlayVisible: !document.getElementById('overlay').classList.contains('hidden'),
        text: card.textContent.slice(0, 80),
      };
    });
  })();
  console.log('→ поражение:', JSON.stringify(defeat));
  if (!defeat.overlayVisible || !defeat.text.includes('пало')) throw new Error('оверлей поражения не появился');
  await shot('08-defeat.png');
  // рестарт
  await page.click('#ov-retry');
  await sleep(1500);
  const retry = await ev(() => {
    const g = window.__game;
    return { state: g.state, hp: g.villageHp, towers: g.towers.length, overlayHidden: document.getElementById('overlay').classList.contains('hidden') };
  });
  console.log('→ рестарт:', JSON.stringify(retry));
  if (retry.state !== 'build' || retry.hp !== 20 || retry.towers !== 0 || !retry.overlayHidden) {
    throw new Error('рестарт сломан');
  }

  console.log('\n=== ОШИБКИ КОНСОЛИ:', errors.length, '===');
  for (const e of errors.slice(0, 20)) console.log('  ', e);
  if (errors.length) process.exitCode = 1;
  else console.log('SMOKE OK');
} catch (err) {
  console.error('SMOKE FAIL:', err.message);
  await shot('99-fail.png').catch(() => {});
  console.error('Ошибки консоли:');
  for (const e of errors.slice(0, 20)) console.error('  ', e);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}

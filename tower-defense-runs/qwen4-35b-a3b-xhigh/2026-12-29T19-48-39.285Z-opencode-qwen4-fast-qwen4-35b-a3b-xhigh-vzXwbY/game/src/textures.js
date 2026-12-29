// Процедурные текстуры на canvas: кладка, дерево, земля, солома, вода.
// Всё рисуется кодом — проект полностью автономен без внешних ассетов.
import * as THREE from 'three';
import { makeRng } from './util.js';

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function finish(c, repeat = 1) {
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  return tex;
}

// Тесаная кладка: ряды блоков со случайным рисунком и швами
export function makeStoneTexture(seed = 1, base = [150, 140, 122], size = 256) {
  const c = canvas(size);
  const g = c.getContext('2d');
  const rng = makeRng(seed);
  g.fillStyle = `rgb(${base[0] - 40},${base[1] - 40},${base[2] - 38})`;
  g.fillRect(0, 0, size, size);
  const rows = 8;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rng() * 30;
    const y = r * rh;
    while (x < size) {
      const w = 26 + rng() * 40;
      const shade = 0.82 + rng() * 0.36;
      const warm = rng() * 14 - 7;
      const cr = Math.min(255, base[0] * shade + warm);
      const cg = Math.min(255, base[1] * shade + warm * 0.6);
      const cb = Math.min(255, base[2] * shade);
      g.fillStyle = `rgb(${cr | 0},${cg | 0},${cb | 0})`;
      const inset = 1.5 + rng() * 1.5;
      g.beginPath();
      // слегка неровные блоки
      const j = () => (rng() - 0.5) * 3;
      g.moveTo(x + inset + j(), y + inset + j());
      g.lineTo(x + w - inset + j(), y + inset + j());
      g.lineTo(x + w - inset + j(), y + rh - inset + j());
      g.lineTo(x + inset + j(), y + rh - inset + j());
      g.closePath();
      g.fill();
      // блик сверху
      g.fillStyle = 'rgba(255,255,240,0.10)';
      g.fillRect(x + inset, y + inset, w - inset * 2, 2);
      x += w;
    }
  }
  // крапинки
  for (let i = 0; i < 900; i++) {
    const v = rng();
    g.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
    g.fillRect(rng() * size, rng() * size, 1.5, 1.5);
  }
  return finish(c);
}

// Доски / брёвна
export function makeWoodTexture(seed = 2, base = [122, 88, 56], size = 128) {
  const c = canvas(size);
  const g = c.getContext('2d');
  const rng = makeRng(seed);
  g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  g.fillRect(0, 0, size, size);
  const planks = 6;
  const ph = size / planks;
  for (let p = 0; p < planks; p++) {
    const shade = 0.85 + rng() * 0.3;
    g.fillStyle = `rgb(${(base[0] * shade) | 0},${(base[1] * shade) | 0},${(base[2] * shade) | 0})`;
    g.fillRect(0, p * ph + 1, size, ph - 2);
    // волокна
    for (let i = 0; i < 14; i++) {
      g.strokeStyle = `rgba(60,38,20,${0.05 + rng() * 0.12})`;
      g.beginPath();
      const y = p * ph + rng() * ph;
      g.moveTo(0, y);
      g.bezierCurveTo(size * 0.3, y + (rng() - 0.5) * 4, size * 0.7, y + (rng() - 0.5) * 4, size, y);
      g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, p * ph, size, 1.5);
  }
  return finish(c);
}

// Земляная дорога
export function makeDirtTexture(seed = 3, size = 128) {
  const c = canvas(size);
  const g = c.getContext('2d');
  const rng = makeRng(seed);
  g.fillStyle = '#8a6f4d';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const v = rng();
    const r = 120 + v * 50, gg = 96 + v * 40, b = 66 + v * 26;
    g.fillStyle = `rgba(${r | 0},${gg | 0},${b | 0},0.5)`;
    const s = 1 + rng() * 2.5;
    g.fillRect(rng() * size, rng() * size, s, s);
  }
  // колёсные колеи
  g.strokeStyle = 'rgba(90,70,48,0.5)';
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(size * 0.3, 0); g.lineTo(size * 0.34, size); g.stroke();
  g.beginPath(); g.moveTo(size * 0.68, 0); g.lineTo(size * 0.64, size); g.stroke();
  // камешки
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(${170 + rng() * 40},${160 + rng() * 40},${140 + rng() * 40},0.6)`;
    g.beginPath();
    g.arc(rng() * size, rng() * size, 1 + rng() * 2, 0, 7);
    g.fill();
  }
  return finish(c);
}

// Соломенная крыша
export function makeThatchTexture(seed = 4, size = 128) {
  const c = canvas(size);
  const g = c.getContext('2d');
  const rng = makeRng(seed);
  g.fillStyle = '#a8894f';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 700; i++) {
    const x = rng() * size, y = rng() * size;
    const l = 6 + rng() * 12;
    const shade = 0.7 + rng() * 0.5;
    g.strokeStyle = `rgba(${(168 * shade) | 0},${(137 * shade) | 0},${(79 * shade) | 0},0.8)`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rng() - 0.5) * 3, y + l);
    g.stroke();
  }
  return finish(c);
}

// Вода: рябь
export function makeWaterTexture(size = 128) {
  const c = canvas(size);
  const g = c.getContext('2d');
  const rng = makeRng(9);
  g.fillStyle = '#3f7482';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 240; i++) {
    const y = rng() * size;
    const x = rng() * size;
    const w = 8 + rng() * 26;
    g.strokeStyle = `rgba(${180 + rng() * 60},${220 + rng() * 30},${230},${0.05 + rng() * 0.1})`;
    g.lineWidth = 1 + rng();
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + w / 2, y + (rng() - 0.5) * 5, x + w, y);
    g.stroke();
  }
  return finish(c);
}

// Штукатурка стен houses
export function makePlasterTexture(seed = 5, size = 128) {
  const c = canvas(size);
  const g = c.getContext('2d');
  const rng = makeRng(seed);
  g.fillStyle = '#c9bda3';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 1500; i++) {
    const v = rng();
    g.fillStyle = v > 0.5 ? 'rgba(255,250,235,0.06)' : 'rgba(90,80,60,0.06)';
    g.fillRect(rng() * size, rng() * size, 2, 2);
  }
  // камни проступают
  for (let i = 0; i < 40; i++) {
    g.fillStyle = 'rgba(140,130,110,0.25)';
    g.beginPath();
    g.ellipse(rng() * size, rng() * size, 3 + rng() * 6, 2 + rng() * 4, rng() * 3, 0, 7);
    g.fill();
  }
  return finish(c);
}

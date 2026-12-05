// Детерминированный value-шум для ландшафта
export function hash2(x, y, seed) {
  let h = (seed * 374761393) ^ (x * 668265263) ^ (y * 2147483647);
  h = (h ^ (h >> 13)) * 1274126177;
  h = (h ^ (h >> 16)) >>> 0;
  return (h % 100000) / 100000;
}

export function valueNoise(x, y, seed = 1) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y, octaves = 4, seed = 1) {
  let sum = 0, amp = 1, total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x, y, seed + i * 101) * amp;
    total += amp;
    amp *= 0.5;
    x *= 2.03; y *= 2.03;
  }
  return sum / total;
}

export function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function clampNum(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function lerp(a, b, t) { return a + (b - a) * t; }

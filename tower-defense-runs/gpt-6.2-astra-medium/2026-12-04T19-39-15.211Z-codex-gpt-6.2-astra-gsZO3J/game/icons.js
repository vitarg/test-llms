const strokes = {
  flag:'<path d="M5 21V4m1 1c5-4 8 4 14 0v9c-6 4-9-4-14 0"/>',
  map:'<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"/>',
  sound:'<path d="m3 9 4 0 5-4v14l-5-4H3zm12-1c3 2 3 6 0 8m3-11c5 4 5 10 0 14"/>',
  mute:'<path d="m3 9 4 0 5-4v14l-5-4H3zm13 0 6 6m0-6-6 6"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3h.01"/>',
  pause:'<path d="M8 5v14m8-14v14" stroke-width="3.5"/>',
  play:'<path d="m7 4 13 8-13 8z" fill="currentColor" stroke="none"/>',
  shield:'<path d="m12 2 8 3v7c0 5-5 8-8 10-3-2-8-5-8-10V5z"/><path d="M9 12h6m-3-3v6"/>',
  coins:'<ellipse cx="10" cy="6" rx="7" ry="3"/><path d="M3 6v4c0 4 14 4 14 0V6M3 11v4c0 2 4 3 8 3m8-8c5 2 1 5-4 5m6-3v4c0 3-6 4-9 3m9-3v3c0 2-5 4-9 3"/>',
  tower:'<path d="m4 21 3-12V4h3v3h4V4h3v5l3 12zM9 21v-4a3 3 0 0 1 6 0v4"/>',
  scope:'<path d="M4 13 7 4h3v11m4 0V4h3l3 9M9 9h6"/><circle cx="6" cy="16" r="4"/><circle cx="18" cy="16" r="4"/>',
  infantry:'<path d="m4 20 3-6 3-2 6-7 2 2-7 8-3 1-2 5zM16 5l4-4M7 12l5 4"/>',
  cavalry:'<path d="m5 21 2-6 4-3-4 1-4-2 7-6 1-3 3 2 3-1-1 3c5 5 5 10 5 15z"/><path d="m10 8 1 0"/>',
  guard:'<path d="m12 3 8 4-2 9-6 5-6-5-2-9zM8 13l3 3 6-7"/>',
  mouse:'<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 3v7M6 11h12"/>',
  move:'<path d="M12 2v20M2 12h20m-13-7 3-3 3 3m-6 14 3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>',
  target:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/><circle cx="12" cy="12" r="2"/>',
  layers:'<path d="m2 8 10-5 10 5-10 5zm0 5 10 5 10-5m-20 5 10 5 10-5"/>',
  cross:'<path d="m6 6 12 12M18 6 6 18"/>', lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
  up:'<path d="m5 14 7-7 7 7m-14 5 7-7 7 7"/>',
  route:'<circle cx="4" cy="18" r="2"/><circle cx="20" cy="5" r="2"/><path d="M6 18h7a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h7"/>',
  check:'<path d="m4 12 5 5L20 6"/>'
}
export const icon=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${strokes[name]||''}</svg>`
export const crest='<svg viewBox="0 0 50 54" width="43" height="48" aria-hidden="true"><path d="M3 5 25 1l22 4v23c0 11-13 20-22 25C16 48 3 39 3 28z" fill="#133d47" stroke="#62d9d4" stroke-width="2"/><path d="m6 31 12-19 6 9 7-13 14 24-16-14-6 12-5-8z" fill="#c6f1e8"/><path d="m7 34 11-7 8 7 8-14 11 14-20 15z" fill="#3ba5a6"/><path d="m12 37 10-5 9 4 8-6-14 15z" fill="#17494f"/></svg>'

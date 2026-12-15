// Pixel-art Kathmandu Valley, drawn on small canvases with whole-pixel rects only (crisp when
// scaled up with image-rendering: pixelated). Every layer tiles seamlessly left-to-right.

const C = {
  brick: "#5c2340", window: "#2a1030", lamp: "#ffb347", door: "#1a0a18",
  gold: "#e8a93a", goldHi: "#ffe08a", slate: "#2b2350",
  stone: "#4a3a6a", stoneHi: "#6b5a8c", stoneDark: "#2f2448",
  white: "#ece6f7", whiteShade: "#c9bfe0",
  neonC: "#36e2ec", neonM: "#ff4fa3",
  ground: "#140d26", groundTop: "#2a1d48", river: "#2fd3e0", riverDark: "#1b7f96",
  tree: "#0f2a33", treeHi: "#1d4a4f",
};

function surface(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  const R = (x, y, rw, rh, color) => {
    if (rw <= 0 || rh <= 0) return;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh));
  };
  return { c, R };
}

const wrapDist = (a, b, w) => { const d = Math.abs(a - b) % w; return Math.min(d, w - d); };
const TAU = Math.PI * 2;

// Far Himalaya: snow peaks (a fishtail like Machhapuchhre, a tall Everest-like summit).
function himalaya() {
  const W = 320, H = 80;
  const { c, R } = surface(W, H);
  const peaks = [
    { x: 40, h: 60, w: 24 }, { x: 95, h: 70, w: 15 }, { x: 101, h: 64, w: 6 },
    { x: 150, h: 56, w: 26 }, { x: 208, h: 76, w: 22 }, { x: 268, h: 60, w: 24 },
  ];
  const height = (x) => {
    let h = 20 + 4 * Math.sin((TAU * 3 * x) / W) + 3 * Math.sin((TAU * 7 * x) / W + 1);
    for (const p of peaks) h = Math.max(h, p.h * Math.max(0, 1 - wrapDist(x, p.x, W) / p.w) ** 1.15);
    return h;
  };
  for (let x = 0; x < W; x++) {
    const h = height(x);
    const top = Math.round(H - h);
    const lit = height((x + 1) % W) < height((x - 1 + W) % W); // slope facing the light
    const snowLine = H - 38 + ((x * 7) % 5) - 2;
    for (let y = top; y < H; y++) {
      const snow = y < snowLine;
      R(x, y, 1, 1, snow ? (lit ? "#eef1ff" : "#a9b2e6") : lit ? "#4b4785" : "#332f63");
    }
  }
  return { c, W, H };
}

// Pahad: green terraced mid-hills with white, red-roofed farmhouses.
function hills() {
  const W = 320, H = 56;
  const { c, R } = surface(W, H);
  const height = (x) => 26 + 8 * Math.sin((TAU * 2 * x) / W) + 4 * Math.sin((TAU * 5 * x) / W + 2);
  for (let x = 0; x < W; x++) {
    const top = Math.round(H - height(x));
    R(x, top, 1, H - top, "#1c4a3a");
    R(x, top, 1, 1, "#4f9a62");
    for (let y = top + 3; y < H; y += 4) R(x, y, 1, 1, "#2f7050"); // terrace edges
    for (let y = top + 4; y < H; y += 4) R(x, y, 1, 1, "#163b2e"); // terrace shadow
  }
  for (const hx of [22, 70, 118, 160, 205, 248, 290]) {
    const top = Math.round(H - height(hx)) + 4;
    R(hx, top, 5, 3, "#e6def2"); // wall
    R(hx - 1, top - 1, 7, 1, "#c0392b"); R(hx, top - 2, 5, 1, "#c0392b"); // roof
    R(hx + 2, top + 1, 1, 2, C.lamp);
  }
  return { c, W, H };
}

// Terai: flat southern plains of rice paddies and yellow mustard, sal trees, a thatched hut and a rhino.
function terai() {
  const W = 300, H = 24, G = 8;
  const { c, R } = surface(W, H);
  for (let x = 0; x < W; x++) {
    const mustard = x % 100 >= 55 && x % 100 < 85;
    for (let y = G; y < H; y++) {
      const row = (y - G) % 3;
      R(x, y, 1, 1, mustard ? (row ? "#e8c63a" : "#b89a2a") : row ? "#2f9e4f" : "#1f6b3a");
    }
    if (x % 25 === 0) R(x, G, 1, H - G, "#5a4a2a"); // paddy dykes
  }
  R(0, G, W, 1, "#6fd36a");
  const sal = (x) => { R(x, G - 3, 1, 3, "#3a2a1a"); R(x - 3, G - 7, 7, 3, "#14502c"); R(x - 2, G - 8, 5, 1, "#1f6b3a"); };
  for (const x of [12, 40, 47, 150, 178, 236, 290]) sal(x);
  // Thatched hut.
  R(110, G - 4, 8, 4, "#8a5a3a"); R(113, G - 2, 2, 2, C.door);
  R(108, G - 5, 12, 1, "#c9a24a"); R(109, G - 6, 10, 1, "#c9a24a"); R(111, G - 7, 6, 1, "#e0bd62");
  // One-horned rhino.
  R(200, G - 4, 10, 4, "#7d7f8c"); R(209, G - 3, 3, 2, "#7d7f8c"); R(212, G - 4, 1, 1, "#cfd3dc");
  R(201, G, 2, 1, "#5b5d68"); R(207, G, 2, 1, "#5b5d68"); R(202, G - 5, 2, 1, "#7d7f8c");
  return { c, W, H };
}

function pagoda(R, cx, base, tiers, bw, { roof, edge, wall = C.brick, firstBody = 9 }) {
  let y = base;
  let w = bw;
  for (let t = 0; t < tiers; t++) {
    const bodyW = Math.max(4, Math.round(w * 0.55));
    const bodyH = t === 0 ? firstBody : 5;
    R(cx - bodyW / 2, y - bodyH, bodyW, bodyH, wall);
    if (bodyW > 6) for (let i = -1; i <= 1; i++) R(cx + i * 3 - 1, y - bodyH + 2, 2, 2, (t + i + 2) % 2 ? C.lamp : C.window);
    if (t === 0) R(cx - 1, y - 4, 3, 4, C.door);
    y -= bodyH;
    // Sloped roof: wide eave narrowing to the next storey, shadow underneath, upturned glowing corners.
    const roofH = Math.max(4, Math.round(w / 7));
    const topW = Math.max(4, Math.round(w * 0.42));
    for (let i = 0; i < roofH; i++) { const rw = Math.round(w - (i * (w - topW)) / (roofH - 1)); R(cx - rw / 2, y - 1 - i, rw, 1, i === roofH - 1 ? edge : roof); }
    R(cx - w / 2 + 1, y, w - 2, 1, "#120a1f");
    R(cx - w / 2, y - 1, w, 1, edge);
    R(cx - w / 2 - 1, y - 2, 1, 1, edge);
    R(cx + w / 2, y - 2, 1, 1, edge);
    y -= roofH;
    w = Math.max(8, Math.round(w * 0.74));
  }
  R(cx - 2, y - 1, 4, 1, C.gold);
  R(cx - 1, y - 5, 2, 4, C.gold);
  R(cx - 1, y - 7, 1, 2, C.goldHi);
  return y;
}

function steps(R, cx, base, count, bottomW, stepH, shrink) {
  for (let s = 0; s < count; s++) {
    const sw = bottomW - s * shrink;
    R(cx - sw / 2, base - (s + 1) * stepH, sw, stepH, s % 2 ? C.stone : C.stoneDark);
    R(cx - sw / 2, base - (s + 1) * stepH, sw, 1, C.stoneHi);
    R(cx - sw / 2 + 1, base - (s + 1) * stepH - 2, 1, 2, C.stoneHi); // guardian statues
    R(cx + sw / 2 - 2, base - (s + 1) * stepH - 2, 1, 2, C.stoneHi);
  }
  return base - count * stepH;
}

function tree(R, cx, base, h) {
  R(cx, base - 2, 1, 2, "#2a1a20");
  for (let i = 0; i < h; i++) {
    const w = 1 + Math.floor((h - i) / 2) * 2;
    R(cx - (w - 1) / 2, base - 2 - i, w, 1, i % 3 === 0 ? C.treeHi : C.tree);
  }
}

// The valley skyline: Pashupatinath, Nyatapola, the 55-Window Palace, Krishna Mandir,
// Taleju, Dharahara and Boudhanath, with the Bagmati river in front of Pashupatinath.
function valley() {
  const W = 560, H = 100, G = 92;
  const { c, R } = surface(W, H);

  for (const x of [125, 133, 140, 283, 290, 386, 395, 462, 470, 548]) tree(R, x, G, 7 + (x % 4));

  // Pashupatinath: wide two-tier golden-roofed pagoda on a platform by the river, small shrines.
  R(28, G - 5, 84, 5, C.stone);
  R(28, G - 5, 84, 1, C.stoneHi);
  for (const sx of [33, 103]) { R(sx, G - 10, 5, 5, C.white); R(sx + 1, G - 12, 3, 2, C.whiteShade); R(sx + 2, G - 14, 1, 2, C.gold); }
  pagoda(R, 70, G - 5, 2, 60, { roof: C.gold, edge: C.goldHi, firstBody: 12 });

  // Bhaktapur: Nyatapola, five tiers on a five-step plinth.
  pagoda(R, 178, steps(R, 178, G, 5, 46, 3, 7), 5, 34, { roof: C.slate, edge: C.neonC });

  // Bhaktapur: the long 55-Window Palace.
  R(212, G - 20, 62, 20, C.brick);
  R(210, G - 22, 66, 2, C.slate);
  R(212, G - 24, 62, 2, C.slate);
  R(210, G - 22, 66, 1, C.neonM);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 19; k++) R(214 + k * 3, G - 17 + r * 5, 2, 2, (r * 7 + k * 3) % 5 === 0 ? C.lamp : C.window);
  R(241, G - 6, 4, 6, C.gold); // golden gate

  // Patan: Krishna Mandir, stone shikhara with three arcaded floors and a tapering spire.
  let y = G - 4;
  R(290, y, 40, 4, C.stoneDark);
  for (let f = 0; f < 3; f++) {
    const fw = 34 - f * 8;
    R(310 - fw / 2, y - 7, fw, 7, "#7a6a8f");
    for (let px = 310 - fw / 2 + 1; px < 310 + fw / 2 - 1; px += 3) R(px, y - 5, 1, 5, "#3a2f52");
    R(310 - fw / 2, y - 9, 3, 2, "#8d7ca3");
    R(310 + fw / 2 - 3, y - 9, 3, 2, "#8d7ca3");
    y -= 7;
  }
  for (let i = 0; i < 15; i++) { const sw = Math.max(2, 12 - Math.floor(i * 0.7)); R(310 - sw / 2, y - 1 - i, sw, 1, i % 3 === 0 ? "#8d7ca3" : "#7a6a8f"); }
  R(309, y - 20, 2, 5, C.gold);
  R(310, y - 22, 1, 2, C.goldHi);

  // Patan: Taleju temple, three tiers on a tall plinth.
  pagoda(R, 362, steps(R, 362, G, 4, 32, 3, 6), 3, 28, { roof: C.slate, edge: C.neonM });

  // Dharahara: tall white tower with a balcony and dome.
  R(424, G - 6, 12, 6, C.whiteShade);
  for (let i = 0; i < 45; i++) { const w = 7 - Math.floor(i / 15); R(430 - w / 2, G - 7 - i, w, 1, i % 2 ? C.white : C.whiteShade); }
  for (let i = 0; i < 6; i++) R(430, G - 12 - i * 7, 1, 2, C.lamp);
  R(425, G - 44, 10, 2, "#cfc6e3");
  R(428, G - 55, 4, 4, C.white);
  R(430, G - 59, 1, 4, C.gold);

  // Boudhanath: white dome, golden harmika with the Buddha's eyes, 13-step spire, prayer flags.
  const cx = 505;
  R(cx - 30, G - 4, 60, 4, C.white);
  R(cx - 24, G - 8, 48, 4, C.whiteShade);
  for (let dy = 0; dy < 18; dy++) { const half = Math.round(Math.sqrt(18 * 18 - dy * dy)); R(cx - half, G - 9 - dy, half * 2, 1, dy < 4 ? C.whiteShade : "#f3eefc"); }
  const hy = G - 26 - 8;
  R(cx - 6, hy, 12, 8, "#f0c75a");
  R(cx - 4, hy + 2, 3, 1, "#1b1030"); R(cx + 1, hy + 2, 3, 1, "#1b1030"); // brows
  R(cx - 4, hy + 3, 3, 1, "#ffffff"); R(cx + 1, hy + 3, 3, 1, "#ffffff");
  R(cx - 3, hy + 3, 1, 1, "#2a4bd1"); R(cx + 2, hy + 3, 1, 1, "#2a4bd1"); // eyes
  R(cx, hy + 5, 1, 2, "#d14d6a");
  for (let i = 0; i < 13; i++) { const sw = 10 - Math.floor(i * 0.6); R(cx - sw / 2, hy - 1 - i, sw, 1, i % 2 ? C.gold : C.goldHi); }
  R(cx - 4, hy - 15, 8, 1, C.gold);
  R(cx, hy - 18, 1, 3, C.goldHi);
  const FLAG = ["#2f6bff", "#f2f2f2", "#ff3b3b", "#2bd46a", "#ffd23b"];
  for (const dir of [-1, 1]) for (let k = 1; k <= 22; k++) R(cx + dir * k * 1.6, hy - 14 + k * 2.2, 1, 1, FLAG[k % 5]);

  // Ground and the Bagmati river.
  R(0, G, W, H - G, C.ground);
  R(0, G, W, 1, C.groundTop);
  for (let x = 0; x < 140; x += 6) { R(x, G + 3, 4, 2, C.river); R(x + 4, G + 3, 2, 2, C.riverDark); }
  return { c, W, H };
}

function clouds() {
  const W = 360, H = 40;
  const { c, R } = surface(W, H);
  const puff = (x, y, s) => {
    const col = "rgba(214, 196, 255, 0.42)";
    R(x, y + 4 * s, 24 * s, 4 * s, col);
    R(x + 4 * s, y + 2 * s, 14 * s, 2 * s, col);
    R(x + 8 * s, y, 8 * s, 2 * s, col);
  };
  puff(10, 6, 1); puff(120, 20, 1); puff(200, 4, 1.5); puff(300, 24, 1);
  return { c, W, H };
}

function flags() {
  const W = 240, H = 30;
  const { c, R } = surface(W, H);
  const FLAG = ["#2f6bff", "#f2f2f2", "#ff3b3b", "#2bd46a", "#ffd23b"];
  const rope = (x) => Math.round(4 + 12 * Math.sin((Math.PI * x) / W));
  for (let x = 0; x < W; x++) R(x, rope(x), 1, 1, "#8a7aa8");
  for (let x = 4, i = 0; x < W - 4; x += 8, i++) R(x, rope(x) + 1, 5, 7, FLAG[i % 5]);
  return { c, W, H };
}

export function moonSprite() {
  const S = 14;
  const { c, R } = surface(S, S);
  for (let y = 0; y < S; y++) {
    const half = Math.round(Math.sqrt(Math.max(0, 6.5 ** 2 - (y - 6.5) ** 2)));
    R(7 - half, y, half * 2, 1, "#fff3d6");
  }
  R(4, 4, 2, 2, "#e8d9b5"); R(8, 8, 3, 2, "#e8d9b5"); R(9, 3, 1, 1, "#e8d9b5");
  return c.toDataURL();
}

export function sunSprite() {
  const S = 20;
  const { c, R } = surface(S, S);
  for (let y = 4; y < 16; y++) {
    const half = Math.round(Math.sqrt(Math.max(0, 6 ** 2 - (y - 9.5) ** 2)));
    R(10 - half, y, half * 2, 1, y < 8 ? "#fff6c2" : "#ffd23b");
  }
  // Rays: four straight, four diagonal.
  R(9, 0, 2, 3, "#ffd23b"); R(9, 17, 2, 3, "#ffd23b"); R(0, 9, 3, 2, "#ffd23b"); R(17, 9, 3, 2, "#ffd23b");
  R(2, 2, 2, 2, "#ffb347"); R(16, 2, 2, 2, "#ffb347"); R(2, 16, 2, 2, "#ffb347"); R(16, 16, 2, 2, "#ffb347");
  return c.toDataURL();
}

/** Nepal's double-pennant flag on a pole: crimson, blue border, white moon above and sun below. */
export function nepalFlagSprite() {
  const W = 20, H = 48, X = 3; // flag starts right of the pole
  const { c, R } = surface(W, H);
  R(1, 0, 2, H, "#8a7aa8"); R(0, 0, 4, 2, C.gold); // pole and finial
  // Row widths of the two pennants (upper: rows 2-12, lower: rows 13-25).
  const rows = [];
  for (let y = 0; y < 11; y++) rows.push(Math.round(2 + y * 1.25));
  for (let y = 0; y < 13; y++) rows.push(Math.round(5 + y * 0.95));
  rows.forEach((w, i) => {
    const y = 2 + i, edge = i === 0 || i === 11 || i === rows.length - 1;
    R(X, y, w, 1, "#1f3fae");
    if (!edge && w > 2) R(X + 1, y, w - 2, 1, "#dc143c");
  });
  // Moon: a white bowl under a small disc.
  R(X + 2, 8, 1, 1, C.white); R(X + 6, 8, 1, 1, C.white); R(X + 3, 9, 3, 1, C.white); R(X + 4, 7, 1, 1, C.white);
  // Sun: disc with four rays.
  R(X + 4, 18, 3, 3, C.white); R(X + 5, 16, 1, 1, C.white); R(X + 5, 22, 1, 1, C.white); R(X + 2, 19, 1, 1, C.white); R(X + 8, 19, 1, 1, C.white);
  return c.toDataURL();
}

// Even-odd point-in-polygon on [x, y] pairs.
function inside(x, y, poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

// Outline of Nepal as [longitude, latitude], clockwise from the far west. Decorative, not survey-accurate.
const NEPAL = [[80.06, 28.83], [80.25, 29.13], [80.3, 29.45], [80.6, 29.95], [81.03, 30.2], [81.25, 30.07], [81.53, 30.42],
  [82.1, 30.33], [82.33, 30.12], [83.0, 29.62], [83.35, 29.48], [83.55, 29.18], [84.1, 29.3], [84.2, 28.95], [84.5, 28.73],
  [85.1, 28.66], [85.2, 28.32], [85.65, 28.3], [86.0, 27.92], [86.35, 27.95], [86.7, 28.1], [87.2, 27.82], [88.1, 27.88],
  [88.17, 27.45], [88.04, 27.0], [88.12, 26.6], [87.9, 26.4], [87.25, 26.4], [86.7, 26.45], [86.0, 26.63], [85.6, 26.85],
  [85.2, 26.75], [84.65, 27.35], [84.1, 27.52], [83.3, 27.4], [82.73, 27.5], [81.9, 27.86], [81.3, 28.16], [80.6, 28.65]];
const KATHMANDU = [85.32, 27.71];

/** Pixel map of Nepal: snowy Himal in the north, hills, green Terai in the south; Kathmandu marked. */
export function nepalMapSprite() {
  const K = 10.5, W = 90, H = 48, lon = (x) => 79.95 + x / K, lat = (y) => 30.55 - y / (K * 1.13); // 1.13 ≈ 1/cos(28°)
  const { c, R } = surface(W, H);
  const land = (x, y) => x >= 0 && y >= 0 && x < W && y < H && inside(lon(x + 0.5), lat(y + 0.5), NEPAL);
  for (let x = 0; x < W; x++) {
    let top = -1, bottom = -1;
    for (let y = 0; y < H; y++) if (land(x, y)) { if (top < 0) top = y; bottom = y; }
    for (let y = top; top >= 0 && y <= bottom; y++) {
      if (!land(x, y)) continue;
      const rim = !land(x - 1, y) || !land(x + 1, y) || !land(x, y - 1) || !land(x, y + 1);
      const t = (y - top) / Math.max(1, bottom - top);
      R(x, y, 1, 1, rim ? "#1f3fae" : t < 0.3 ? C.white : t < 0.72 ? "#dc143c" : "#2bd46a");
    }
  }
  const kx = Math.round((KATHMANDU[0] - 79.95) * K), ky = Math.round((30.55 - KATHMANDU[1]) * K * 1.13);
  R(kx - 1, ky - 1, 3, 3, C.goldHi); R(kx, ky, 1, 1, C.door);
  return c.toDataURL();
}

// Very coarse continents as [longitude, latitude], enough to read as Earth at 64 pixels.
const CONTINENTS = [
  [[-165, 68], [-140, 70], [-110, 72], [-85, 70], [-65, 60], [-55, 50], [-75, 40], [-80, 30], [-82, 25], [-97, 20], [-90, 15], [-80, 8], [-85, 12], [-105, 22], [-115, 32], [-125, 42], [-125, 50], [-140, 60], [-165, 60]],
  [[-50, 82], [-25, 80], [-20, 70], [-45, 60], [-55, 70]],
  [[-80, 10], [-60, 10], [-50, 0], [-35, -7], [-40, -22], [-55, -35], [-68, -55], [-75, -45], [-72, -20], [-81, -5]],
  [[-10, 36], [-9, 44], [0, 50], [5, 58], [10, 62], [20, 70], [40, 68], [60, 70], [80, 73], [110, 77], [140, 72], [170, 68], [180, 65], [160, 58], [140, 52], [130, 42], [122, 30], [110, 20], [105, 10], [100, 5], [95, 15], [90, 22], [80, 10], [73, 20], [65, 25], [57, 25], [50, 30], [45, 13], [35, 30], [28, 36], [20, 40], [10, 44], [0, 38]],
  [[-17, 15], [-10, 28], [0, 36], [10, 37], [32, 31], [35, 28], [43, 12], [51, 12], [40, -5], [40, -15], [35, -25], [20, -35], [15, -25], [12, -5], [9, 4], [-8, 5], [-17, 12]],
  [[114, -22], [122, -18], [132, -12], [142, -11], [146, -18], [153, -27], [150, -37], [140, -38], [132, -32], [115, -34]],
  [[-6, 50], [2, 51], [-2, 58], [-6, 58]],
  [[130, 31], [141, 36], [142, 43], [138, 38]],
  [[95, 5], [106, -6], [120, -8], [118, 2], [108, 2]],
];
let landMask = null; // 2-degree equirectangular grid, built once

/** Draws a pixel globe turned to `spin` degrees of longitude onto a 2D context of size S×S. Nepal glows. */
export function drawGlobe(ctx, S, spin) {
  if (!landMask) {
    landMask = new Uint8Array(180 * 90);
    for (let j = 0; j < 90; j++) for (let i = 0; i < 180; i++) {
      const lo = i * 2 - 179, la = 89 - j * 2;
      landMask[j * 180 + i] = inside(lo, la, NEPAL) ? 2 : CONTINENTS.some((p) => inside(lo, la, p)) ? 1 : 0;
    }
  }
  const img = ctx.createImageData(S, S), r = S / 2, tilt = (23 * Math.PI) / 180;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const nx = (x + 0.5 - r) / r, ny = (y + 0.5 - r) / r, d = nx * nx + ny * ny;
    if (d > 1) continue;
    const nz = Math.sqrt(1 - d);
    // Tilt toward the viewer, then read latitude/longitude.
    const yy = ny * Math.cos(tilt) - nz * Math.sin(tilt), zz = ny * Math.sin(tilt) + nz * Math.cos(tilt);
    const la = -Math.asin(yy) * 180 / Math.PI, lo = ((Math.atan2(nx, zz) * 180 / Math.PI + spin + 540) % 360) - 180;
    const cell = landMask[Math.min(89, Math.floor((90 - la) / 2)) * 180 + Math.min(179, Math.floor((lo + 180) / 2))];
    const light = 0.45 + 0.55 * Math.max(0, nz * 0.8 - nx * 0.35 - ny * 0.25); // lit from the upper left
    const [cr, cg, cb] = cell === 2 ? [255, 79, 163] : cell === 1 ? [43, 212, 106] : [31, 80, 190];
    const k = (y * S + x) * 4, rim = d > 0.86;
    img.data[k] = rim ? 54 : cr * light; img.data[k + 1] = rim ? 226 : cg * light; img.data[k + 2] = rim ? 236 : cb * light; img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

let cache = null;
/** Builds every layer once per page load: [{ id, url, W, H }]. */
export function sceneLayers() {
  cache ??= Object.entries({ himalaya, clouds, hills, valley, flags, terai }).map(([id, draw]) => {
    const { c, W, H } = draw();
    return { id, url: c.toDataURL(), W, H };
  });
  return cache;
}

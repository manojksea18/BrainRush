// BrainRush mascot: a pixel-art brain drawn from a 16×12 grid, no image assets.
const W = 16, H = 12;
const HIGHLIGHT = new Set(["3,2", "4,2", "5,3", "6,1", "9,1", "10,3", "11,2", "12,3", "2,4", "13,4", "4,4", "11,4"]);
const FACE = { "5,6": "eye", "5,7": "eye", "10,6": "eye", "10,7": "eye", "7,8": "mouth", "8,8": "mouth", "4,8": "cheek", "11,8": "cheek" };
const inside = (x, y) => ((x - 7.5) / 8) ** 2 + ((y - 5.5) / 6) ** 2 <= 1;

const PIXELS = [];
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    if (!inside(x, y)) continue;
    const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
    const key = `${x},${y}`;
    const kind = edge || (x === 8 && y >= 1 && y <= 3) ? "line" : FACE[key] ?? (HIGHLIGHT.has(key) ? "hi" : "fill");
    PIXELS.push({ x, y, kind });
  }
}
const COLOR = {
  line: "oklch(0.32 0.12 340)", fill: "var(--accent)", hi: "oklch(0.85 0.12 340)",
  eye: "var(--background)", mouth: "var(--background)", cheek: "var(--brand-orange)",
};

export function PixelBrain({ size = 64, className }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={size} height={(size * H) / W} className={className} shapeRendering="crispEdges" aria-hidden>
      {PIXELS.map(({ x, y, kind }) => <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={COLOR[kind]} />)}
    </svg>
  );
}

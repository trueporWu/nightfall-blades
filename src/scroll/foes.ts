import type { Foe } from "./game";

// Same index as the encounter roster in game.ts. Every fighter has a
// dedicated twelve-pose sheet, with individual support-foot pivots.
export const arms = [
  "朴刀",
  "竹杖",
  "长弓",
  "短剑",
  "铁棍",
  "铁扇",
  "长枪",
  "双刃",
  "长剑",
  "方天戟",
] as const;
type Sheet = { height: number; cells: number[][] };
const data = import.meta.glob<Sheet>("./foes/[0-9].json", {
  eager: true,
  import: "default",
});
const urls = import.meta.glob<string>("./foes/[0-9].png", {
  eager: true,
  query: "?url",
  import: "default",
});
const fighters = arms.map((_, i) => ({
  img: new Image(),
  atlas: data["./foes/" + i + ".json"],
}));

export async function loadFoes() {
  await Promise.all(
    fighters.map(async ({ img }, i) => {
      img.src = urls["./foes/" + i + ".png"];
      await img.decode();
    }),
  );
}

function frameIndex(f: Foe) {
  const { phase: t, pose } = f;
  if (pose === "dead") return t < 0.31 ? 3 : 11;
  if (pose === "hurt") return 3;
  if (f.airborne) return 2;
  if (f.tactic === "guard") return f.kind === 4 ? 8 : 1;
  if (pose === "wind")
    return t < 0.2 ? (f.kind === 4 || f.kind === 5 ? 0 : 1) : 8;
  if (pose === "hit") return t < 0.6 ? 9 : 10;
  if (pose === "run") return 4 + Math.min(3, Math.floor(t * 4));
  return 0;
}
export function drawFoe(
  c: CanvasRenderingContext2D,
  f: Foe,
  x: number,
  y: number,
) {
  const { img, atlas } = fighters[f.kind];
  const frame = frameIndex(f);
  const [sx, sy, w, h, px, py] = atlas.cells[frame];
  const s = (f.boss ? 128 : 108) / atlas.height;
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.scale(f.dir, 1);
  if (f.pose === "dead") c.globalAlpha *= Math.min(1, 4 * (1 - f.phase));
  if (frame === 0) c.scale(1, 1 + Math.sin(f.phase * Math.PI) * 0.009);
  c.imageSmoothingEnabled = false;
  c.drawImage(
    img,
    sx,
    sy,
    w,
    h,
    -Math.round(px * s),
    -Math.round(py * s),
    Math.round(w * s),
    Math.round(h * s),
  );
  c.restore();
}

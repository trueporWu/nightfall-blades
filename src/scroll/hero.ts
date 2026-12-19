import type { MoveDefinition } from "../lab/attack.ts";
import type { Style } from "./game.ts";
import atlas from "./hero/poses.json" with { type: "json" };

type Pose = "idle" | "run" | "dodge" | "rise" | "fall" | "hurt" | "dead";
type Stance = Exclude<keyof typeof atlas.scarf, "height">;
type Key = [Stance, number];
const HEIGHT = 115;
const STRIDE = 0.055;
let scarf: HTMLImageElement;
let stride: HTMLImageElement;
let fallen: HTMLImageElement;
let dao: HTMLCanvasElement;
let jian: HTMLCanvasElement;

async function sheet(url: URL) {
  const img = new Image();
  img.src = url.href;
  await img.decode();
  return img;
}

export async function loadHero(): Promise<void> {
  [scarf, stride, fallen] = await Promise.all([
    sheet(new URL("./hero/scarf.png", import.meta.url)),
    sheet(new URL("./hero/stride.png", import.meta.url)),
    sheet(new URL("./hero/fallen.png", import.meta.url)),
  ]);
  dao = steel(false);
  jian = steel(true);
}

// Unarmed hands belong to the base sheet. The two weapons are drawn once at
// native logical resolution around a common grip (18, 14), leaving the fist
// visible between pommel and guard even when the actor turns to face left.
function steel(sword: boolean) {
  const sheet = document.createElement("canvas");
  sheet.width = 118;
  sheet.height = 29;
  const c = sheet.getContext("2d")!;
  c.translate(18, 14);
  const ink = "#281c28",
    gold = "#f9c363",
    bronze = "#91451e";
  function box(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }

  box(-16, -3, 13, 6, ink);
  box(3, -3, 6, 6, ink);
  box(-15, -1, 12, 3, sword ? "#3a787c" : "#a4342a");
  box(-17, -4, 5, 8, ink);
  box(-16, -3, 3, 6, bronze);
  box(-16, -3, 3, 3, gold);
  box(-9, -2, 1, 4, gold);
  if (sword) {
    // Straight ridged double edge, acute point and upturned jade guard.
    for (let x = 9; x <= 95; x++) {
      const r = Math.min(4, Math.ceil((95 - x) / 5));
      box(x, -r, 1, 2 * r + 1, ink);
      if (!r) continue;
      box(x, -r + 1, 1, r, "#e4fcff");
      box(x, 0, 1, r, "#5899ad");
      box(x, 0, 1, 1, "#335778");
      if (r > 2) box(x, r - 1, 1, 1, "#a7c8da");
    }
    for (let y = -11; y <= 11; y++) {
      const x = 6 + Math.floor((y * y) / 27);
      box(x - 1, y, 6, 1, ink);
      if (Math.abs(y) < 11) box(x, y, 4, 1, gold);
      if (Math.abs(y) < 9) box(x + 1, y, 2, 1, "#276870");
    }
    box(7, -2, 4, 4, "#78ffff");
  } else {
    // Thick single-edged saber. The spine curls up to a cutaway point.
    for (let x = 9; x <= 83; x++) {
      const tip = Math.max(0, x - 58);
      const top = -4 - Math.floor((tip * tip) / 73);
      const bottom = Math.floor(6 + x / 16 - (tip * tip) / 30);
      box(x, top, 1, bottom - top + 1, ink);
      if (bottom - top < 3) continue;
      box(x, top + 1, 1, bottom - top - 1, "#827e91");
      box(x, top + 1, 1, 1, "#f4e9cf");
      box(x, bottom - 3, 1, 3, "#e9e5db");
      if ((x > 40 && x < 44) || (x > 47 && x < 50))
        box(x, top + 2, 1, bottom - top - 5, "#beb7c0");
    }
    box(6, -9, 6, 18, ink);
    box(7, -8, 4, 16, bronze);
    box(8, -8, 2, 15, gold);
    box(11, -3, 7, 6, bronze);
    box(11, -3, 6, 3, gold);
  }
  return sheet;
}

// Use contact and recovery from the lab timeline. Each weapon's pitch is
// relative to its drawn hand, not the fighter's feet or the centre of the FX.
function attack(move: MoveDefinition, age: number): Key {
  const i = move.index;
  const wind = Math.min(1, age / move.wind);
  const t = (age - move.wind) / move.recovery;
  if (move.weapon === "fist") {
    if (t < 0) return [i === 2 ? "low" : "wind", 0];
    if (t > 0.76) return ["guard", 0];
    return [(["straight", "hook", "lift", "palm"] as const)[i], 0];
  }
  if (i === 0) {
    if (t < 0) return ["wind", 165 + 15 * wind];
    if (move.weapon === "sword")
      return t < 0.42 ? ["hook", 14] : ["straight", 6];
    return t < 0.48 ? ["straight", 9 + t * 55] : ["chop", 8];
  }
  if (i === 1) {
    if (t < 0) return ["chop", 8 - 6 * wind];
    if (t < 0.32) return ["straight", -9 - 90 * t];
    return ["lift", -32 - 80 * t];
  }
  // A broad descending cut. Swing from behind the crown to in front of
  // the shoulder, then finish almost parallel to the floor, tip above it.
  if (t < 0) return ["high", -156 + 107 * wind * wind];
  if (t < 0.37) return ["hook", 21 + 59 * t];
  return ["chop", 8];
}

export function drawHero(
  c: CanvasRenderingContext2D,
  weapon: Style,
  x: number,
  y: number,
  dir: number,
  pose: Pose,
  time: number,
  move?: MoveDefinition,
  age = 0,
): void {
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.scale(dir < 0 ? -1 : 1, 1);
  c.imageSmoothingEnabled = false;
  if (pose === "dead" && !move) {
    c.drawImage(fallen, -95, -38, 177, 38);
    c.restore();
    return;
  }

  let source = scarf;
  let scale = HEIGHT / atlas.scarf.height;
  let frame: number[];
  let angle: number;
  if (!move && pose === "run") {
    source = stride;
    scale = HEIGHT / atlas.stride.height;
    const step = Math.floor(time / STRIDE) % atlas.stride.run.length;
    frame = atlas.stride.run[step];
    angle = [163, 158, 159, 162, 161, 161][step];
  } else {
    let stance: Stance;
    if (move) [stance, angle] = attack(move, age);
    else if (pose === "rise") [stance, angle] = ["rise", 146];
    else if (pose === "fall") [stance, angle] = ["fall", 169];
    else if (pose === "hurt") [stance, angle] = ["hurt", 153];
    else if (pose === "dodge") [stance, angle] = ["dash", 166];
    else [stance, angle] = ["guard", 27];
    frame = atlas.scarf[stance];
  }

  // Coordinates in poses.json are absolute source pixels. Body and grip
  // share one transform and pivot; crouches are never rescaled to standing.
  const [sx, sy, sw, sh, px, py, gx, gy] = frame;
  c.drawImage(
    source,
    sx,
    sy,
    sw,
    sh,
    Math.round((sx - px) * scale),
    Math.round((sy - py) * scale),
    Math.round(sw * scale),
    Math.round(sh * scale),
  );
  if (weapon !== "fist") {
    c.translate(Math.round((gx - px) * scale), Math.round((gy - py) * scale));
    c.rotate((angle * Math.PI) / 180);
    c.drawImage(weapon === "blade" ? dao : jian, -18, -14);
  }
  c.restore();
}

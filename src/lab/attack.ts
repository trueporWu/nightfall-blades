import { clearFrame, composite, createFrame, hex, painterFor } from "pixelfx";

export type Weapon = "sword" | "fist";
export type Pose = string;
export type Point = { x: number; y: number };
type Direction = number;
type PoseKey = { at: number; pose: Pose };
type OffsetKey = Point & { at: number };

/** Local coordinates use the fighter's feet as their origin. Angles use screen-space radians. */
export type Trajectory =
  | { kind: "line"; from: Point; to: Point }
  | {
      kind: "arc";
      center: Point;
      radiusX: number;
      radiusY: number;
      start: number;
      end: number;
      rotation?: number;
    }
  | { kind: "curve"; from: Point; control: Point; to: Point };

export type Strike = {
  at: number;
  damage: number;
  knockback: Point;
  hitstop: number;
  trajectory: Trajectory;
  hitRadius: number;
  effect: {
    duration: number;
    palette: readonly string[];
    width: number;
    style: "blade" | "force";
  };
};

export type MoveDefinition = {
  id: string;
  weapon: Weapon;
  label: string;
  duration: number;
  poses: readonly PoseKey[];
  offsets: readonly OffsetKey[];
  strikes: readonly Strike[];
  comboNext?: string;
};

const point = (x: number, y: number): Point => ({ x, y });
const pose = (at: number, name: Pose): PoseKey => ({ at, pose: name });
const offset = (at: number, x: number, y = 0): OffsetKey => ({ at, x, y });
const radians = (degrees: number) => (degrees * Math.PI) / 180;
const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const smooth = (n: number) => n * n * (3 - 2 * n);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const swordPalette = ["#183d68", "#347bba", "#86dbfa", "#effcff"];
const fistPalette = ["#814c32", "#d28743", "#f8cd81", "#fff4c7"];

function arc(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  start: number,
  end: number,
  rotation = 0,
): Trajectory {
  return {
    kind: "arc",
    center: point(cx, cy),
    radiusX: rx,
    radiusY: ry,
    start: radians(start),
    end: radians(end),
    rotation: radians(rotation),
  };
}

function line(x1: number, y1: number, x2: number, y2: number): Trajectory {
  return { kind: "line", from: point(x1, y1), to: point(x2, y2) };
}

function curve(
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
): Trajectory {
  return {
    kind: "curve",
    from: point(x1, y1),
    control: point(cx, cy),
    to: point(x2, y2),
  };
}

function strike(
  weapon: Weapon,
  at: number,
  trajectory: Trajectory,
  damage: number,
  hitRadius: number,
  push: Point,
  hitstop: number,
  width: number,
  duration: number,
): Strike {
  return {
    at,
    trajectory,
    damage,
    hitRadius,
    knockback: push,
    hitstop,
    effect: {
      width,
      duration,
      style: weapon === "sword" ? "blade" : "force",
      palette: weapon === "sword" ? swordPalette : fistPalette,
    },
  };
}

/** A new move is a data entry; both weapons share pose timing, displacement, geometry and effects. */
export const moves: readonly MoveDefinition[] = [
  {
    id: "sword-slash",
    weapon: "sword",
    label: "横斩",
    duration: 320,
    poses: [
      pose(0, "anticipation"),
      pose(115, "slash"),
      pose(224, "downslash"),
      pose(288, "idle"),
    ],
    offsets: [offset(0, 0), offset(65, -7), offset(115, 25), offset(320, 30)],
    strikes: [
      strike(
        "sword",
        115,
        arc(19, -64, 105, 69, -105, 81, 7),
        28,
        12,
        point(30, 0),
        55,
        29,
        330,
      ),
    ],
    comboNext: "sword-thrust",
  },
  {
    id: "sword-thrust",
    weapon: "sword",
    label: "突刺",
    duration: 380,
    poses: [pose(0, "anticipation"), pose(140, "thrust"), pose(290, "idle")],
    offsets: [offset(0, 0), offset(80, -4), offset(140, 46), offset(380, 49)],
    strikes: [
      strike(
        "sword",
        140,
        line(22, -74, 147, -66),
        34,
        7,
        point(48, 0),
        68,
        17,
        250,
      ),
    ],
    comboNext: "sword-uppercut",
  },
  {
    id: "sword-uppercut",
    weapon: "sword",
    label: "上挑",
    duration: 420,
    poses: [
      pose(0, "anticipation"),
      pose(130, "uppercut"),
      pose(310, "overhead"),
      pose(385, "idle"),
    ],
    offsets: [
      offset(0, 0),
      offset(80, -2),
      offset(130, 22),
      offset(218, 26, -23),
      offset(420, 30),
    ],
    strikes: [
      strike(
        "sword",
        130,
        arc(56, -65, 59, 79, 110, -120, 13),
        42,
        12,
        point(37, -80),
        95,
        30,
        400,
      ),
    ],
    comboNext: "sword-spin",
  },
  {
    id: "sword-spin",
    weapon: "sword",
    label: "旋斩",
    duration: 680,
    poses: [
      pose(0, "overhead"),
      pose(205, "slash"),
      pose(315, "uppercut"),
      pose(390, "downslash"),
      pose(590, "idle"),
    ],
    offsets: [
      offset(0, 0),
      offset(110, -8),
      offset(205, 10),
      offset(375, 30),
      offset(680, 32),
    ],
    strikes: [
      strike(
        "sword",
        205,
        arc(0, -58, 126, 49, -150, 208, 0),
        24,
        10,
        point(8, 0),
        45,
        20,
        320,
      ),
      strike(
        "sword",
        390,
        arc(0, -61, 135, 58, 185, -173, -8),
        30,
        12,
        point(64, 0),
        85,
        32,
        420,
      ),
    ],
    comboNext: "sword-slash",
  },
  {
    id: "fist-jab",
    weapon: "fist",
    label: "直拳",
    duration: 250,
    poses: [pose(0, "anticipation"), pose(65, "straight"), pose(182, "idle")],
    offsets: [offset(0, 0), offset(42, -4), offset(65, 18), offset(250, 20)],
    strikes: [
      strike(
        "fist",
        65,
        line(17, -67, 76, -62),
        19,
        11,
        point(18, 0),
        42,
        23,
        215,
      ),
    ],
    comboNext: "fist-hook",
  },
  {
    id: "fist-hook",
    weapon: "fist",
    label: "摆拳",
    duration: 345,
    poses: [pose(0, "anticipation"), pose(105, "hook"), pose(268, "idle")],
    offsets: [offset(0, 0), offset(56, -6), offset(105, 23), offset(345, 25)],
    strikes: [
      strike(
        "fist",
        105,
        curve(-13, -87, 132, -96, 76, -45),
        29,
        15,
        point(29, 0),
        65,
        35,
        270,
      ),
    ],
    comboNext: "fist-uppercut",
  },
  {
    id: "fist-uppercut",
    weapon: "fist",
    label: "升龙拳",
    duration: 440,
    poses: [pose(0, "anticipation"), pose(126, "uppercut"), pose(335, "idle")],
    offsets: [
      offset(0, 0),
      offset(70, -4),
      offset(126, 17),
      offset(224, 28, -42),
      offset(440, 32),
    ],
    strikes: [
      strike(
        "fist",
        126,
        curve(32, -24, 104, -70, 47, -146),
        38,
        16,
        point(32, -100),
        94,
        33,
        350,
      ),
    ],
    comboNext: "fist-palm",
  },
  {
    id: "fist-palm",
    weapon: "fist",
    label: "双掌推击",
    duration: 530,
    poses: [pose(0, "anticipation"), pose(190, "palm"), pose(430, "idle")],
    offsets: [offset(0, 0), offset(130, -12), offset(190, 30), offset(530, 32)],
    strikes: [
      strike(
        "fist",
        190,
        line(34, -66, 114, -62),
        48,
        23,
        point(87, 0),
        115,
        47,
        390,
      ),
    ],
    comboNext: "fist-jab",
  },
];

export function samplePose(move: MoveDefinition, age: number): Pose {
  let current = move.poses[0].pose;
  for (const key of move.poses) {
    if (key.at > age) break;
    current = key.pose;
  }
  return current;
}

export function sampleOffset(move: MoveDefinition, age: number): Point {
  const keys = move.offsets;
  if (age <= keys[0].at) return point(keys[0].x, keys[0].y);
  for (let i = 1; i < keys.length; i++) {
    const from = keys[i - 1];
    const to = keys[i];
    if (age > to.at) continue;
    const t = smooth(clamp((age - from.at) / (to.at - from.at)));
    return point(mix(from.x, to.x, t), mix(from.y, to.y, t));
  }
  return point(keys[keys.length - 1].x, keys[keys.length - 1].y);
}

/** Shared continuous trajectory. The collision and the drawable trail use identical coordinates. */
export function sampleTrajectory(
  trajectory: Trajectory,
  fraction: number,
): Point {
  const t = clamp(fraction);
  switch (trajectory.kind) {
    case "line":
      return point(
        mix(trajectory.from.x, trajectory.to.x, t),
        mix(trajectory.from.y, trajectory.to.y, t),
      );
    case "curve": {
      const a = (1 - t) * (1 - t);
      const b = 2 * t * (1 - t);
      const c = t * t;
      return point(
        a * trajectory.from.x + b * trajectory.control.x + c * trajectory.to.x,
        a * trajectory.from.y + b * trajectory.control.y + c * trajectory.to.y,
      );
    }
    case "arc": {
      const angle = mix(trajectory.start, trajectory.end, t);
      const x = Math.cos(angle) * trajectory.radiusX;
      const y = Math.sin(angle) * trajectory.radiusY;
      const rotation = trajectory.rotation ?? 0;
      return point(
        trajectory.center.x + x * Math.cos(rotation) - y * Math.sin(rotation),
        trajectory.center.y + x * Math.sin(rotation) + y * Math.cos(rotation),
      );
    }
  }
}

const samples = 64;

function worldPoint(
  trajectory: Trajectory,
  fraction: number,
  actor: Point,
  dir: Direction,
): Point {
  const p = sampleTrajectory(trajectory, fraction);
  return point(actor.x + p.x * dir, actor.y + p.y);
}

export function trajectoryPoints(
  strike: Strike,
  actor: Point,
  dir: Direction,
): Point[] {
  return Array.from({ length: samples + 1 }, (_, i) =>
    worldPoint(strike.trajectory, i / samples, actor, dir),
  );
}

function distanceToSegmentSquared(target: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const along = lengthSquared
    ? clamp(((target.x - a.x) * dx + (target.y - a.y) * dy) / lengthSquared)
    : 0;
  return (
    (target.x - a.x - dx * along) ** 2 + (target.y - a.y - dy * along) ** 2
  );
}

export function resolveHit(
  strike: Strike,
  actor: Point,
  dir: Direction,
  target: Point,
  targetRadius: number,
): boolean {
  const path = trajectoryPoints(strike, actor, dir);
  const radiusSquared = (strike.hitRadius + targetRadius) ** 2;
  return path
    .slice(1)
    .some(
      (p, i) => distanceToSegmentSquared(target, path[i], p) <= radiusSquared,
    );
}

/** Outline the actual swept capsule, including the segment joins. */
export function drawHitRange(
  ctx: CanvasRenderingContext2D,
  strike: Strike,
  actor: Point,
  dir: Direction,
): void {
  const path = trajectoryPoints(strike, actor, dir);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(path[0].x, path[0].y);
  path.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.lineWidth = strike.hitRadius * 2;
  ctx.strokeStyle = "rgba(69, 211, 166, .22)";
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(139, 255, 212, .82)";
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.restore();
}

// Use the original project's PixelFX color/light buffers for the new parameterized trail.
// The effect is rendered at half the logical resolution and enlarged with nearest-neighbor sampling.
let fxBuffer: HTMLCanvasElement | undefined;
const fxFrame = createFrame(480, 270);
let fxImage: ImageData | undefined;

function paintPixels(
  ctx: CanvasRenderingContext2D,
  draw: (p: ReturnType<typeof painterFor>) => void,
) {
  if (!fxBuffer) {
    fxBuffer = document.createElement("canvas");
    fxBuffer.width = fxFrame.w;
    fxBuffer.height = fxFrame.h;
    fxImage = fxBuffer.getContext("2d")!.createImageData(fxFrame.w, fxFrame.h);
  }
  clearFrame(fxFrame);
  draw(painterFor(fxFrame));
  composite(fxFrame, fxImage!.data, null, 0.8);
  fxBuffer.getContext("2d")!.putImageData(fxImage!, 0, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(fxBuffer, 0, 0, fxFrame.w * 2, fxFrame.h * 2);
  ctx.restore();
}

type Painter = ReturnType<typeof painterFor>;
type Color = ReturnType<typeof hex>;
const fxPoint = (p: Point) => point(p.x / 2, p.y / 2);

function ribbon(
  p: Painter,
  path: Point[],
  width: number,
  colors: Color[],
  opacity: number,
  force: boolean,
) {
  // A taper from tail to leading edge gives a readable direction without changing the collision path.
  // Stamp complete bands back-to-front so the core is not covered by later outer stamps.
  for (let band = 0; band < colors.length; band++) {
    const bandWidth = 1 - band * 0.22;
    for (let i = 0; i < path.length; i++) {
      const t = i / (path.length - 1 || 1);
      const taper = Math.sin(Math.PI * t ** 1.7) ** (force ? 0.35 : 0.65);
      const radius = Math.max(0.65, width * Math.max(0.08, taper) * bandWidth);
      const q = path[i];
      // Ordered dither at the rim matches the underlying PixelFX artwork.
      p.ellipse(
        q.x,
        q.y,
        radius,
        radius,
        colors[band],
        opacity * (0.38 + 0.62 * t),
      );
    }
  }
}

function speedLines(
  p: Painter,
  path: Point[],
  color: Color,
  opacity: number,
  dir: Direction,
) {
  for (let i = 3; i < path.length; i += 9) {
    const q = path[i];
    const prev = path[i - 2];
    const dx = q.x - prev.x;
    const dy = q.y - prev.y;
    const length = Math.hypot(dx, dy) || 1;
    const side = i % 2 ? -1 : 1;
    const shiftX = (-dy / length) * side * 6;
    const shiftY = (dx / length) * side * 6;
    p.line(
      q.x + shiftX,
      q.y + shiftY,
      q.x + shiftX - dx * 4 - 2 * dir,
      q.y + shiftY - dy * 4,
      color,
      opacity * 0.7,
    );
  }
}

export function drawTrajectory(
  ctx: CanvasRenderingContext2D,
  strike: Strike,
  age: number,
  actor: Point,
  dir: Direction,
): void {
  if (age < 0 || age >= strike.effect.duration) return;
  const life = age / strike.effect.duration;
  const opacity = 1 - smooth(life);
  // The strike event begins at the full contact pose. After contact the trail retracts and dissolves.
  // This mirrors the contact-age technique used by Nightfall Blades' stock PixelFX effects.
  const tail = smooth(clamp((life - 0.06) / 0.85));
  const remaining = Math.max(2, Math.round(samples * (1 - tail)));
  const path = Array.from({ length: remaining + 1 }, (_, i) =>
    fxPoint(
      worldPoint(strike.trajectory, mix(tail, 1, i / remaining), actor, dir),
    ),
  );
  const colors = strike.effect.palette.map((c) => hex(c));
  const force = strike.effect.style === "force";
  const width = (strike.effect.width / 4) * (1 - life * 0.48);
  paintPixels(ctx, (p) => {
    const center = path[Math.floor(path.length * 0.68)];
    p.glow(
      center.x,
      center.y,
      width * (force ? 2.4 : 4.8),
      colors[1],
      opacity * (force ? 0.2 : 0.58),
    );
    ribbon(p, path, width, colors, opacity, force);
    speedLines(p, path, colors[2], opacity, dir);
    // Sword leaves a thin bright edge; fists carry a broad warm pulse across the contact path.
    if (force) {
      const tip = path[path.length - 1];
      const radius = 3 + (life * strike.effect.width) / 2;
      p.ellipse(tip.x, tip.y, radius * 0.52, radius, colors[2], opacity * 0.24);
      p.ring(tip.x, tip.y, radius, 1.4, colors[3], opacity * 0.63);
    } else {
      for (let i = 1; i < path.length; i += 2) {
        const a = path[i - 1];
        const b = path[i];
        p.line(a.x, a.y, b.x, b.y, colors[colors.length - 1], opacity * 0.83);
      }
    }
  });
}

export function drawImpact(
  ctx: CanvasRenderingContext2D,
  strike: Strike,
  age: number,
  target: Point,
  dir: Direction,
): void {
  const life = age / 250;
  if (life < 0 || life >= 1) return;
  const x = target.x / 2;
  const y = target.y / 2;
  const colors = strike.effect.palette.map((c) => hex(c));
  const opacity = 1 - life;
  const force = strike.effect.style === "force";
  paintPixels(ctx, (p) => {
    p.glow(
      x,
      y,
      (force ? 16 : 20) * (1 + life * 0.5),
      colors[2],
      opacity * 0.7,
    );
    p.disc(x, y, (force ? 8 : 4) * opacity, colors[3], opacity);
    const radius = (force ? 8 : 5) + life * (force ? 24 : 19);
    p.ring(x, y, radius, 1.5, colors[2], opacity * 0.75);
    const fragments = force ? 8 : 12;
    for (let i = 0; i < fragments; i++) {
      const a = (Math.PI * 2 * i) / fragments + 0.22;
      const distance = ((i % 3) + 2) * (5 + life * 9);
      const dx = Math.cos(a) * distance * dir;
      const dy = Math.sin(a) * distance;
      p.line(
        x + dx * 0.54,
        y + dy * 0.54,
        x + dx,
        y + dy,
        colors[i % 2 ? 2 : 3],
        opacity,
      );
    }
  });
}

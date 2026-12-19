import { Swing } from "../swing.ts";
import type { Effect, EffectOptions } from "../fx";

export type Weapon = "blade" | "sword" | "fist" | "staff";
export type Pose = string;
export type Point = { x: number; y: number };
export type MoveIndex = 0 | 1 | 2 | 3;
type SwingPose = 2 | 5 | 10 | 11 | 12;
type PoseMap = Readonly<Record<SwingPose, Pose>>;
type GroundPoseSequence = readonly [prepare: Pose, contact: Pose, finish: Pose];

/** Local coordinates use the fighter's feet as origin. Angles use screen-space radians. */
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

export type StrikeEffect = {
  trail: Effect;
  impact: Effect;
  color: number;
  offset: Point;
  impactOffset: Point;
  impactAge: number;
  options?: EffectOptions;
};

export type Strike = {
  at: number;
  damage: number;
  /** The original battle's local horizontal and upward velocities, in px/s. */
  knockback: Point;
  launch: boolean;
  hitstop: number;
  impulse: number;
  reach: number;
  backReach: number;
  trajectory: Trajectory;
  effect: StrikeEffect;
  /** Temporary ground scar centered at the strike's forward offset (logical px). */
  groundDamage?: { offset: number; radius: number };
};

export type MoveDefinition = {
  id: string;
  weapon: Weapon;
  index: MoveIndex;
  label: string;
  wind: number;
  recovery: number;
  duration: number;
  soundAt: number;
  swing: Swing;
  poseMap: PoseMap;
  groundPoses?: GroundPoseSequence;
  strikes: readonly [Strike];
  comboNext?: string;
};

type Variant = {
  label: string;
  poses: PoseMap;
  groundPoses?: GroundPoseSequence;
  damage: number;
  reach?: number;
  backReach?: number;
  trajectory: Trajectory;
  effect: StrikeEffect;
  groundDamage?: Strike["groundDamage"];
};

const point = (x: number, y: number): Point => ({ x, y });
const radians = (degrees: number) => (degrees * Math.PI) / 180;
const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const indices = [0, 1, 2, 3] as const;
const bladePoses: PoseMap = {
  2: "slash",
  5: "overhead",
  10: "anticipation",
  11: "uppercut",
  12: "downslash",
};
const fistPoses: PoseMap = {
  2: "straight",
  5: "anticipation",
  10: "anticipation",
  11: "uppercut",
  12: "hook",
};
const staffPoses: PoseMap = {
  2: "sweepCut",
  5: "highPrep",
  10: "sweepPrep",
  11: "thrustCut",
  12: "chopEnd",
};

function arc(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  start: number,
  end: number,
  rotation = 0,
): Extract<Trajectory, { kind: "arc" }> {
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

function line(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): Extract<Trajectory, { kind: "line" }> {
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

function steelEffect(
  trail: Effect,
  color: number,
  heavy = false,
  options?: StrikeEffect["options"],
): StrikeEffect {
  return {
    trail,
    impact: heavy ? "crit" : "spark",
    color,
    offset: point(0, 0),
    impactOffset: point(0, 0),
    impactAge: heavy ? 0.079 : 0,
    options,
  };
}

// A single authored trajectory drives both the debug path and PixelFX's actual
// crescent. PixelFX operates at half the lab's logical resolution.
function arcEffectOptions(
  path: Extract<Trajectory, { kind: "arc" }>,
  width: number,
): EffectOptions {
  return {
    radius: path.radiusX / 2,
    slashArc: {
      cx: path.center.x / 2,
      cy: path.center.y / 2,
      sy: path.radiusY / path.radiusX,
      rot: path.rotation ?? 0,
      a0: path.start,
      a1: path.end,
      W: width / 2,
    },
  };
}

function swordArcEffect(
  path: Extract<Trajectory, { kind: "arc" }>,
  width: number,
  heavy = false,
): StrikeEffect {
  return steelEffect("slash", 1, heavy, arcEffectOptions(path, width));
}

function staffEffect(
  path: Extract<Trajectory, { kind: "arc" | "line" }>,
  width: number,
  power: number,
): StrikeEffect {
  // The blunt staff uses its own translucent broken wind trail. Only its
  // geometric path is shared with the collision/debug data and sword.
  const staffPath =
    path.kind === "arc"
      ? {
          kind: "arc" as const,
          cx: path.center.x / 2,
          cy: path.center.y / 2,
          rx: path.radiusX / 2,
          ry: path.radiusY / 2,
          start: path.start,
          end: path.end,
          rotation: path.rotation,
        }
      : {
          kind: "line" as const,
          x0: path.from.x / 2,
          y0: path.from.y / 2,
          x1: path.to.x / 2,
          y1: path.to.y / 2,
        };
  return {
    trail: "staffWind",
    impact: "blunt",
    color: -1,
    offset: point(0, 0),
    impactOffset: point(0, -16),
    impactAge: 0,
    options: { staffPath, staffWidth: width, staffPower: power },
  };
}

// The first sword cut sweeps forward from behind the waist; the second and third share a
// vertical arc with opposite travel directions.
const swordRise = arc(17, -65, 121, 61, 110, -110);
const swordReturn = {
  ...swordRise,
  start: swordRise.end,
  end: swordRise.start,
};
const swordSweep = arc(9, -54, 151, 29, 170, 10);
const swordDownPoses: GroundPoseSequence = [
  "riseEnd",
  "returnCut",
  "returnEnd",
];

// The longer staff sweeps across the front, jabs straight ahead and chops
// toward the ground in front of the fighter. All phases remain grounded.
const staffSweep = arc(8, -72, 96, 25, 170, 10);
const staffThrust = line(30, -76, 100, -76);
const staffChop = arc(16, -78, 98, 72, -110, 48);
const staffChopPoses: GroundPoseSequence = ["highPrep", "chopCut", "chopEnd"];

const fistPalette = ["#814c32", "#d28743", "#f8cd81", "#fff4c7"];
function fistEffect(
  trail: Effect,
  offset: Point,
  size?: Pick<NonNullable<StrikeEffect["options"]>, "reach" | "radius">,
): StrikeEffect {
  return {
    trail,
    impact: "blunt",
    color: -1,
    offset,
    impactOffset: point(0, -16),
    impactAge: 0,
    options: { ...size, palette: fistPalette },
  };
}

// These profiles supply only weapon-dependent data. The ordinary blade is the original Ember reference:
// first light slash, return double slash, third light heavy cleave, then independent heavy cleave.
const profiles: Record<Weapon, readonly [Variant, Variant, Variant, Variant]> =
  {
    blade: [
      {
        label: "轻击一 · 横刀斩",
        poses: bladePoses,
        damage: 19,
        trajectory: arc(19, -64, 119, 70, -105, 81, 7),
        effect: steelEffect("slash", 0),
      },
      {
        label: "轻击二 · 回刀斩",
        poses: bladePoses,
        damage: 19,
        trajectory: arc(16, -61, 124, 74, 95, -103, -5),
        effect: steelEffect("double", 0),
      },
      {
        label: "轻击三 · 终结斩",
        poses: bladePoses,
        damage: 39,
        trajectory: arc(28, -62, 134, 82, -119, 82),
        effect: steelEffect("heavy", 0),
      },
      {
        label: "重击 · 重劈",
        poses: bladePoses,
        damage: 39,
        trajectory: arc(28, -62, 134, 82, -119, 82),
        effect: steelEffect("heavy", 0, true),
      },
    ],
    sword: [
      {
        label: "轻击一 · 横斩",
        poses: bladePoses,
        groundPoses: ["heavyCoil", "heavySweep", "heavyEnd"],
        damage: 19,
        trajectory: swordSweep,
        effect: swordArcEffect(swordSweep, 22),
      },
      {
        label: "轻击二 · 撩剑式",
        poses: bladePoses,
        groundPoses: ["risePrep", "riseCut", "riseEnd"],
        damage: 19,
        trajectory: swordRise,
        effect: swordArcEffect(swordRise, 24),
      },
      {
        label: "轻击三 · 重劈",
        poses: bladePoses,
        groundPoses: swordDownPoses,
        damage: 37,
        trajectory: swordReturn,
        effect: swordArcEffect(swordReturn, 34),
      },
      {
        label: "重击 · 重剑劈",
        poses: bladePoses,
        groundPoses: swordDownPoses,
        damage: 39,
        trajectory: swordReturn,
        effect: swordArcEffect(swordReturn, 48, true),
        groundDamage: { offset: 90, radius: 80 },
      },
    ],
    fist: [
      {
        label: "轻击一 · 直拳",
        poses: fistPoses,
        damage: 16,
        reach: 76,
        backReach: 12,
        trajectory: line(19, -67, 76, -62),
        effect: fistEffect("stab", point(0, -20), { reach: 25 }),
      },
      {
        label: "轻击二 · 摆拳",
        poses: { ...fistPoses, 2: "hook", 11: "straight", 12: "anticipation" },
        damage: 17,
        reach: 82,
        backReach: 12,
        trajectory: curve(-8, -82, 104, -94, 76, -50),
        effect: fistEffect("slash", point(21, -8), { radius: 24 }),
      },
      {
        label: "轻击三 · 升龙拳",
        poses: { ...fistPoses, 5: "uppercut", 12: "uppercut" },
        damage: 27,
        reach: 92,
        backReach: 12,
        trajectory: curve(32, -24, 96, -70, 47, -145),
        effect: fistEffect("lift", point(0, 0)),
      },
      {
        label: "重击 · 双掌重击",
        poses: { ...fistPoses, 12: "palm" },
        damage: 32,
        reach: 108,
        backReach: 12,
        trajectory: line(34, -66, 108, -62),
        effect: fistEffect("stab", point(12, -23), { reach: 33 }),
      },
    ],
    staff: [
      {
        label: "轻击一 · 横扫棍",
        poses: staffPoses,
        groundPoses: ["sweepPrep", "sweepCut", "sweepEnd"],
        damage: 19,
        reach: 180,
        backReach: 50,
        trajectory: staffSweep,
        effect: staffEffect(staffSweep, 12, 1),
      },
      {
        label: "轻击二 · 戳棍",
        poses: staffPoses,
        groundPoses: ["sweepEnd", "thrustCut", "sweepEnd"],
        damage: 19,
        reach: 182,
        backReach: 50,
        trajectory: staffThrust,
        effect: staffEffect(staffThrust, 10, 1.1),
      },
      {
        label: "轻击三 · 劈棍",
        poses: staffPoses,
        groundPoses: staffChopPoses,
        damage: 37,
        reach: 188,
        backReach: 50,
        trajectory: staffChop,
        effect: staffEffect(staffChop, 15, 1.5),
      },
      {
        label: "重击 · 震地棍",
        poses: staffPoses,
        groundPoses: staffChopPoses,
        damage: 39,
        reach: 190,
        backReach: 50,
        trajectory: staffChop,
        effect: staffEffect(staffChop, 18, 2),
        groundDamage: { offset: 110, radius: 80 },
      },
    ],
  };

function moveId(weapon: Weapon, index: MoveIndex): string {
  return index === 3 ? `${weapon}-heavy` : `${weapon}-light-${index + 1}`;
}

// The source of truth for *all* weapons is the upstream Swing implementation. No copied timing table.
const emberSwings = indices.map((index) => new Swing(index, 1, false));
function createMove(
  weapon: Weapon,
  index: MoveIndex,
  data: Variant,
): MoveDefinition {
  const swing = emberSwings[index];
  const wind = Math.round(swing.wind * 1000);
  const recovery = Math.round(swing.recovery * 1000);
  const launch = index >= 2;
  return {
    id: moveId(weapon, index),
    weapon,
    index,
    label: data.label,
    wind,
    recovery,
    duration: wind + recovery,
    soundAt: wind * swing.cut.start,
    swing,
    poseMap: data.poses,
    groundPoses: data.groundPoses,
    strikes: [
      {
        at: wind,
        damage: data.damage,
        knockback: point(launch ? 920 : 124, launch ? 475 : 0),
        launch,
        hitstop: Math.round(swing.cut.stop * 1000),
        impulse: [3, 4, 6, 8][index],
        reach: data.reach ?? swing.reach,
        backReach: data.backReach ?? 45,
        trajectory: data.trajectory,
        effect: data.effect,
        groundDamage: data.groundDamage,
      },
    ],
    comboNext:
      index === 3 ? undefined : moveId(weapon, ((index + 1) % 3) as MoveIndex),
  };
}

export const moves: readonly MoveDefinition[] = Object.entries(
  profiles,
).flatMap(([weapon, variants]) =>
  indices.map((index) => createMove(weapon as Weapon, index, variants[index])),
);

/** The upstream frame ID allows comparing posture phases even when an atlas uses different names. */
export function sampleSwingPose(move: MoveDefinition, age: number): SwingPose {
  const elapsed = clamp(age, 0, move.duration);
  const remainingWind = Math.max(0, move.wind - elapsed) / 1000;
  const remainingAttack = Math.max(0, move.duration - elapsed) / 1000;
  return move.swing.pose(remainingWind, remainingAttack) as SwingPose;
}

export function samplePose(move: MoveDefinition, age: number): Pose {
  if (move.groundPoses) {
    if (age < move.wind) return move.groundPoses[0];
    // Retain the contact drawing through hitstop and the first part of
    // original recovery, then hold the finishing stance into the next move.
    if (age < move.wind + move.recovery * 0.3) return move.groundPoses[1];
    return move.groundPoses[2];
  }
  return move.poseMap[sampleSwingPose(move, age)];
}

export function sampleOffset(move: MoveDefinition, age: number): Point {
  // Battle adds the difference of successive Swing.offset samples during wind-up, then holds position.
  return point(move.swing.offset(clamp(age / move.wind)), 0);
}

/** The displayed weapon path, independent of the game's original reach envelope. */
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
      const a = (1 - t) * (1 - t),
        b = 2 * t * (1 - t),
        c = t * t;
      return point(
        a * trajectory.from.x + b * trajectory.control.x + c * trajectory.to.x,
        a * trajectory.from.y + b * trajectory.control.y + c * trajectory.to.y,
      );
    }
    case "arc": {
      const angle = mix(trajectory.start, trajectory.end, t);
      const x = Math.cos(angle) * trajectory.radiusX,
        y = Math.sin(angle) * trajectory.radiusY;
      const rotation = trajectory.rotation ?? 0;
      return point(
        trajectory.center.x + x * Math.cos(rotation) - y * Math.sin(rotation),
        trajectory.center.y + x * Math.sin(rotation) + y * Math.cos(rotation),
      );
    }
  }
}

export function trajectoryPoints(
  strike: Strike,
  actor: Point,
  dir: number,
): Point[] {
  return Array.from({ length: 65 }, (_, i) => {
    const local = sampleTrajectory(strike.trajectory, i / 64);
    return point(actor.x + local.x * dir, actor.y + local.y);
  });
}

// Lab opponents stand on the same floor depth (original Battle's |dy| <= 51 is therefore satisfied).
// Its target center is presented 60 pixels above the projected feet. Do not expand the blade's reach
// by target radius: the upstream melee hit test compares fighter-center x and altitude difference z.
const targetCenterHeight = 60;
const altitudeLimit = 118;
export function resolveHit(
  strike: Strike,
  actor: Point,
  dir: number,
  target: Point,
  _targetRadius: number,
): boolean {
  const dx = target.x - actor.x;
  return (
    dx * dir >= -strike.backReach &&
    Math.abs(dx) <= strike.reach &&
    Math.abs(actor.y - (target.y + targetCenterHeight)) <= altitudeLimit
  );
}

/** Render the actual accepted target-center region, with the nominal trail dashed over it. */
export function drawHitRange(
  ctx: CanvasRenderingContext2D,
  strike: Strike,
  actor: Point,
  dir: number,
): void {
  const left = actor.x - (dir < 0 ? strike.reach : strike.backReach);
  const top = actor.y - targetCenterHeight - altitudeLimit;
  const width = strike.reach + strike.backReach;
  const height = altitudeLimit * 2;
  ctx.save();
  ctx.fillStyle = "rgba(69, 211, 166, .11)";
  ctx.fillRect(left, top, width, height);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(139, 255, 212, .58)";
  ctx.strokeRect(left, top, width, height);
  const path = trajectoryPoints(strike, actor, dir);
  ctx.beginPath();
  ctx.moveTo(path[0].x, path[0].y);
  path.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(255, 230, 148, .9)";
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.restore();
}

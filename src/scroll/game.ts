// All coordinates are in world pixels, positive x points right. The route
// follows the painting from right to left. Simulation time is in seconds;
// the lab's MoveDefinition and attack.age are the only millisecond clocks.
import {
  moves,
  resolveHit,
  sampleOffset,
  type MoveDefinition,
  type Point,
} from "../lab/attack.ts";

export const GROUND = 450;
// Positive depth means closer to the viewer. Keep altitude (y) independent
// of this lane coordinate so a jump never doubles as a sidestep.
export const DEPTH_LIMIT = 32;
const BODY_DEPTH = 18;
const BODY_RADIUS = 18;
const fighterHeight = (boss: boolean) => (boss ? 128 : 108);
export const DODGE_TIME = 0.19;
export const DODGE_COOLDOWN = 0.78;
const VIEW = 960;
const GRAVITY = 1920;
const clamp = (x: number, low: number, high: number) =>
  Math.min(high, Math.max(low, x));
const tick = (t: number, dt: number) => Math.max(0, t - dt);

export type Style = "blade" | "sword" | "fist";
export interface Input {
  axis?: number;
  depth?: number;
  jump?: boolean;
  dodge?: boolean;
  light?: boolean;
  heavy?: boolean;
  weapon?: Style;
}

type StreetPoint = Point & { depth: number };
type Vector = StreetPoint & { vx: number; vy: number; vDepth: number };
type Actor = Vector & { dir: number; hp: number; maxHp: number };
export type Hero = Actor & {
  weapon: Style;
  grounded: boolean;
  invuln: number;
  hurt: number;
  dodge: number;
  cooldown: number;
  attack: { move: MoveDefinition; age: number } | null;
};
export type Foe = Actor & {
  id: number;
  kind: number;
  boss: boolean;
  pose: "run" | "idle" | "wind" | "hit" | "hurt" | "dead";
  phase: number;
  reach: number;
  cooldown: number;
  duration: number;
  remaining: number;
  tactic:
    "press" | "flank" | "climb" | "guard" | "counter" | "kite" | "recover";
  airborne: boolean;
  landingY: number;
  flanker: boolean;
  angry: boolean;
  formationAt: number;
  reservedUntil: number;
  pressure: number;
  lastLight: number;
  defendAt: number;
  stride: number;
  pattern: readonly number[];
  aim: StreetPoint;
};
export type Platform = Point & { w: number };
export type Shot = Vector & { kind: number; damage: number; age: number };
export type GameEvent = StreetPoint & { dir: number } & (
    | { type: "swing" | "strike"; move: MoveDefinition }
    | { type: "hit"; move: MoveDefinition; damage: number }
    | { type: "hurt"; damage: number }
    | {
        type: "enemy" | "death" | "block" | "rage";
        kind: number;
        boss: boolean;
      }
    | { type: "jump" | "land" | "dodge" | "heal" | "boss" | "clear" }
    | { type: "crack"; radius: number }
  );

// Groups in encounter order. A final duel with the chapter's own weapon
// master follows each route. All encounters use human fighter atlases.
const routes = [
  [[0], [1, 0]],
  [
    [1, 0],
    [1, 2],
  ],
  [
    [2, 0],
    [3, 2],
  ],
  [
    [3, 1],
    [0, 2],
    [3, 4],
  ],
  [
    [4, 3],
    [2, 1],
    [0, 4, 1],
  ],
  [
    [5, 1],
    [4, 3],
    [3, 5, 0],
  ],
  [
    [6, 0],
    [4, 2, 1],
    [6, 5],
  ],
  [
    [7, 3],
    [6, 7, 5],
    [4, 2, 7],
  ],
  [
    [8, 2, 0],
    [7, 6, 1],
    [5, 8, 3],
  ],
  [
    [9, 4, 2],
    [6, 3, 5],
    [8, 7, 9],
  ],
];

// Melee spans are the forward extent of cell 9 at normal height, measured
// from the foot pivot. Bow and fan use their firing ranges instead. Advance
// during a lunge is movement and must not also inflate the blade's length.
const arms = [
  { span: 73, wind: 0.53, step: 8, speed: 138 }, // 朴刀
  { span: 100, wind: 0.5, step: 12, speed: 124 }, // 竹杖
  { span: 580, wind: 0.7, step: 0, speed: 112 }, // 长弓
  { span: 82, wind: 0.44, step: 86, speed: 159 }, // 短剑
  { span: 118, wind: 0.66, step: 26, speed: 108 }, // 铁棍
  { span: 408, wind: 0.62, step: 0, speed: 125 }, // 铁扇
  { span: 132, wind: 0.55, step: 50, speed: 136 }, // 长枪
  { span: 67, wind: 0.38, step: 22, speed: 175 }, // 双刃
  { span: 63, wind: 0.51, step: 121, speed: 151 }, // 长剑
  { span: 88, wind: 0.6, step: 57, speed: 126 }, // 方天戟
];
const ranged = (kind: number) => kind === 2 || kind === 5;

// Forward steps for each hit of a captain's sequence. The second list
// replaces the first below half health. A zero step is a stationary shot.
const duels = [
  [[23], [22, 67]], // 朴刀回身追斩
  [
    [14, 32],
    [14, 32, 53],
  ], // 竹杖连点
  [[0], [0, 0]], // 长弓散射后补箭
  [[86], [113, 22]], // 短剑突刺接贴身斩
  [[17], [46, 12]], // 铁棍进步连扫
  [[0], [0]], // 铁扇回旋
  [[50], [54, 111]], // 长枪二次进步
  [
    [25, 22],
    [22, 36, 47],
  ], // 双刃三连
  [
    [121, 42],
    [132, 64, 96],
  ], // 长剑追击
  [
    [46, 14],
    [57, 17, 106],
  ], // 画戟横扫接冲杀
] as const;

const lunge = (t: number) => Math.pow(Math.max(0, (t - 0.68) / 0.32), 2);

// Red markers show the farthest place the weapon can land. Account for
// the unspent part of a thrust rather than telegraphing only its blade.
export function warningReach(f: Foe) {
  return f.reach + (f.pose === "wind" ? f.stride * (1 - lunge(f.phase)) : 0);
}

export class Game {
  readonly width: number;
  readonly waves: number;
  readonly platforms: Platform[] = [];
  readonly barriers: Platform[] = [];
  readonly hero: Hero;
  pickups: Point[] = [];
  foes: Foe[] = [];
  shots: Shot[] = [];
  events: GameEvent[] = [];
  status: "play" | "won" | "lost" = "play";
  camera: number;
  time = 0;
  freeze = 0;
  wave = 0;
  locked = false;
  kills = 0;

  private spacing: number;
  private nextId = 0;
  private combo = 0;
  private comboUntil = 0;
  private grace = 0;
  private jumpBuffer = 0;
  private dodgeBuffer = 0;
  private attackBuffer = 0;
  private heavy = false;
  private selected: Style;

  constructor(
    public readonly level: number,
    weapon: Style = "blade",
  ) {
    const groups = routes[level];
    if (!groups) throw RangeError("未知关卡");
    this.waves = groups.length + 1;
    const hurdles = [2, 4, 6, 8, 9].includes(level);
    this.spacing = hurdles ? VIEW + 80 : 910 + (level % 3) * 30;
    this.camera = groups.length * this.spacing;
    this.width = this.camera + VIEW;
    this.selected = weapon;
    this.hero = {
      x: this.width - 195,
      depth: 0,
      vDepth: 0,
      y: GROUND,
      vx: 0,
      vy: 0,
      dir: -1,
      hp: 100,
      maxHp: 100,
      weapon,
      grounded: true,
      invuln: 0,
      hurt: 0,
      dodge: 0,
      cooldown: 0,
      attack: null,
    };

    // One-way awnings and raised decks. Every high tier has a reachable
    // lower step, and the main path stays open below them.
    groups.forEach((_, i) => {
      const variant = (level + i) % 3;
      const start = this.camera - i * this.spacing;
      // Solid roadblocks fit entirely between two locked screens. Neither
      // side can be attacked through a block or stranded behind one.
      if (hurdles)
        this.barriers.push({
          x: start - 76,
          y: GROUND - 64 - variant * 10,
          w: 72,
        });
      const x = start + 242 - variant * 33;
      const y = GROUND - 124 - variant * 8;
      this.platforms.push({ x, y, w: 186 - variant * 16 });
      if (variant || level >= 3) {
        this.platforms.push({ x: x - 208, y: GROUND - 208, w: 144 });
        this.pickups.push({ x: x - 136, y: GROUND - 241 });
      } else {
        this.pickups.push({ x: x + 93, y: y - 33 });
      }
    });
    this.spawn();
  }

  private get arena() {
    return (this.waves - this.wave - 1) * this.spacing;
  }

  private spawn() {
    const boss = this.wave === this.waves - 1;
    const kinds = boss ? [this.level] : routes[this.level][this.wave];
    const melee = kinds.filter((k) => !ranged(k));
    const flanker =
      melee.length > 1
        ? melee.sort((a, b) => arms[b].speed - arms[a].speed)[0]
        : -1;
    this.foes = kinds.map((kind, i) => {
      const hp = boss
        ? 148 + 24 * this.level
        : 45 + 2 * this.level + (kind === 4 || kind === 9 ? 14 : 0);
      return {
        id: this.nextId++,
        kind,
        boss,
        x: this.arena + (boss ? 208 : 320 - 121 * i),
        depth: kinds.length === 1 ? 0 : [15, -18, 4][i],
        vDepth: 0,
        y: GROUND,
        vx: 0,
        vy: 0,
        dir: 1,
        hp,
        maxHp: hp,
        pose: "idle",
        phase: 0,
        cooldown: 0.25 + i * 0.23,
        duration: 1,
        remaining: 0,
        aim: { x: 0, y: 0, depth: 0 },
        tactic: "press",
        angry: false,
        airborne: false,
        landingY: GROUND,
        flanker: kind === flanker,
        formationAt: 0,
        reservedUntil: 0,
        lastLight: -2,
        defendAt: 0,
        pressure: 0,
        stride: arms[kind].step,
        pattern: [],
        reach: ranged(kind)
          ? arms[kind].span
          : Math.round(
              (arms[kind].span * fighterHeight(boss)) / fighterHeight(false),
            ) + BODY_RADIUS,
      };
    });
  }

  step(dt: number, input: Input = {}) {
    this.events.length = 0;
    if (this.status !== "play" || !(dt > 0)) return;
    if (input.weapon) this.selected = input.weapon;
    if (input.jump) this.jumpBuffer = 0.15;
    if (input.dodge) this.dodgeBuffer = 0.14;
    if (input.light || input.heavy) {
      this.heavy = !!input.heavy;
      this.attackBuffer = 0.14;
    }
    const axis = clamp(input.axis ?? 0, -1, 1);
    const depth = clamp(input.depth ?? 0, -1, 1);
    // Short, bounded steps prevent a dropped frame from tunnelling through
    // a deck, an arrow or a hit event. Inputs stay buffered during hitstop.
    let remaining = Math.min(dt, 0.1);
    while (remaining > 1e-8 && this.status === "play") {
      const frozen = Math.min(remaining, this.freeze);
      this.freeze -= frozen;
      remaining -= frozen;
      if (remaining < 1e-8) break;
      const delta = Math.min(remaining, 1 / 120);
      this.time += delta;
      this.stepHero(delta, axis, depth);
      this.stepArena(delta);
      remaining -= delta;
    }
  }

  private stepArena(dt: number) {
    const h = this.hero;
    if (!this.locked) {
      // Only advance the camera to an encounter's exact frame; never leave
      // pursuers behind a screen edge. Wait for movement on the opening shot.
      const target = clamp(h.x - 650, this.arena, this.width - VIEW);
      this.camera += clamp(target - this.camera, -640 * dt, 640 * dt);
      if (
        this.camera === this.arena &&
        (h.x - this.camera <= 665 || h.attack)
      ) {
        this.locked = true;
        if (this.foes[0].boss)
          this.events.push({ type: "boss", ...this.at(this.foes[0]) });
      }
    }
    for (const f of this.foes) this.stepFoe(f, dt);
    if (this.locked) this.spaceFoes(dt);
    this.shots = this.shots.filter((s) => this.stepShot(s, dt));
    if (h.hp <= 0) {
      this.status = "lost";
      return;
    }
    this.pickups = this.pickups.filter((p) => {
      if (
        h.hp === h.maxHp ||
        Math.abs(h.x - p.x) > 45 ||
        Math.abs(h.y - 42 - p.y) > 47
      )
        return true;
      h.hp = Math.min(h.maxHp, h.hp + 30);
      this.events.push({ type: "heal", x: p.x, y: p.y, depth: 0, dir: h.dir });
      return false;
    });
    this.foes = this.foes.filter((f) => f.pose !== "dead" || f.phase < 1);
    if (this.foes.length) return;
    this.locked = false;
    this.events.push({ type: "clear", ...this.at(h) });
    if (this.wave === this.waves - 1) this.status = "won";
    else {
      this.wave++;
      this.spawn();
    }
  }

  private at(a: Actor) {
    return { x: a.x, y: a.y, dir: a.dir, depth: a.depth };
  }

  private stepHero(dt: number, axis: number, depth: number) {
    const h = this.hero;
    h.hurt = tick(h.hurt, dt);
    h.invuln = tick(h.invuln, dt);
    h.cooldown = tick(h.cooldown, dt);
    h.dodge = tick(h.dodge, dt);
    this.grace = h.grounded ? 0.09 : tick(this.grace, dt);
    if (!h.hurt && !h.dodge) {
      if (this.dodgeBuffer && !h.cooldown) {
        this.dodgeBuffer = this.attackBuffer = this.jumpBuffer = 0;
        h.attack = null;
        if (axis) h.dir = Math.sign(axis);
        else if (h.x < this.camera + 135) h.dir = 1;
        else if (h.x > this.camera + VIEW - 135) h.dir = -1;
        h.dodge = DODGE_TIME;
        h.cooldown = DODGE_COOLDOWN;
        h.invuln = Math.max(h.invuln, 0.26);
        this.events.push({ type: "dodge", ...this.at(h) });
      } else if (this.jumpBuffer && this.grace) {
        this.jumpBuffer = this.grace = 0;
        h.grounded = false;
        // Leave headroom for the raised blade even from the upper deck.
        // A shorter takeoff keeps the arc smooth instead of clamping midair.
        // Leave room for the head above the bridge crest, even when
        // jumping from a canopy and moving to the far edge of the road.
        const ceiling = this.level === 4 ? 220 : 158;
        h.vy = -Math.min(
          824,
          Math.sqrt(2 * GRAVITY * Math.max(0, h.y - ceiling)),
        );
        this.events.push({ type: "jump", ...this.at(h) });
      }
      if (!h.dodge && !h.attack) {
        if (h.weapon !== this.selected) {
          h.weapon = this.selected;
          this.combo = 0;
        }
        if (axis) h.dir = Math.sign(axis);
        if (this.attackBuffer) {
          if (!axis) {
            let distance = 185;
            for (const f of this.foes) {
              if (
                !f.hp ||
                Math.abs(f.depth - h.depth) > 26 ||
                Math.abs(f.x - h.x) >= distance
              )
                continue;
              distance = Math.abs(f.x - h.x);
              h.dir = Math.sign(f.x - h.x) || h.dir;
            }
          }
          this.attackBuffer = 0;
          const index = this.heavy
            ? 3
            : this.comboUntil > this.time
              ? this.combo
              : 0;
          const move = moves.find(
            (m) => m.weapon === h.weapon && m.index === index,
          )!;
          h.attack = { move, age: 0 };
        }
      }
    }
    this.attackBuffer = tick(this.attackBuffer, dt);
    this.jumpBuffer = tick(this.jumpBuffer, dt);
    this.dodgeBuffer = tick(this.dodgeBuffer, dt);

    if (h.dodge) h.vx = h.dir * 745;
    else if (h.hurt) h.vx *= Math.exp(-8 * dt);
    else h.vx = axis * (h.grounded && h.attack ? 0 : 327);
    const oldDepth = h.depth;
    if (!h.hurt && !(h.grounded && h.y < GROUND))
      h.depth = clamp(
        h.depth + depth * dt * (h.dodge ? 229 : h.attack ? 108 : 154),
        -DEPTH_LIMIT,
        DEPTH_LIMIT,
      );
    const oldX = h.x;
    h.x += h.vx * dt;
    const attack = h.attack;
    const before = attack?.age ?? 0;
    if (attack) {
      const { move, age } = attack;
      attack.age += dt * 1000;
      h.x +=
        h.dir * (sampleOffset(move, attack.age).x - sampleOffset(move, age).x);
    }
    if (!h.dodge) {
      for (const f of this.foes) {
        if (
          !f.hp ||
          f.airborne ||
          Math.abs(f.depth - h.depth) > BODY_DEPTH ||
          Math.abs(f.y - h.y) > 65
        )
          continue;
        const distance = h.x - f.x;
        if (Math.abs(distance) >= 41) continue;
        const side = Math.sign(distance) || -h.dir;
        // If a roll ends against the wall, give the attacker the remaining
        // separation. Neither fighter should be trapped on the same pixel.
        h.x = clamp(f.x + side * 41, this.camera + 42, this.camera + VIEW - 42);
        f.x = h.x - side * 41;
      }
    }
    h.x = clamp(h.x, this.camera + 42, this.camera + VIEW - 42);

    const oldY = h.y;
    h.vy += GRAVITY * dt;
    h.y += h.vy * dt;
    let floor = GROUND;
    for (const p of this.barriers) {
      const left = p.x - 18,
        right = p.x + p.w + 18;
      if (h.x <= left || h.x >= right) continue;
      if (oldY <= p.y) floor = p.y;
      else h.x = oldX <= left ? left : right;
    }
    for (const p of this.platforms) {
      if (h.x >= p.x && h.x <= p.x + p.w && oldY <= p.y)
        floor = Math.min(floor, p.y);
    }
    // The deck surface is a shared landing plane across the road. Converge
    // smoothly over the final part of the descent instead of popping on touch.
    if (floor < GROUND && h.vy >= 0) {
      const span = Math.max(0, (floor - h.y) * 0.6);
      h.depth = clamp(h.depth, -span, span);
    }
    h.vDepth = (h.depth - oldDepth) / dt;
    if (h.y >= floor) {
      h.y = floor;
      h.vy = 0;
      if (!h.grounded) this.events.push({ type: "land", ...this.at(h) });
      h.grounded = true;
    } else h.grounded = false;

    if (!attack) return;
    const { move, age } = attack;
    if (before < move.soundAt && age >= move.soundAt)
      this.events.push({ type: "swing", move, ...this.at(h) });
    const contact = move.strikes[0].at;
    if (before < contact && age >= contact) this.strike(move);
    if (age >= move.duration) {
      this.comboUntil = this.time + 0.4;
      this.combo = (move.index + 1) % 3;
      if (!move.comboNext) this.combo = 0;
      h.attack = null;
    }
  }

  private strike(move: MoveDefinition) {
    const h = this.hero;
    const strike = move.strikes[0];
    this.events.push({ type: "strike", move, ...this.at(h) });
    if (strike.groundDamage && h.y === GROUND) {
      const { offset, radius } = strike.groundDamage;
      this.events.push({
        type: "crack",
        radius,
        ...this.at(h),
        x: h.x + h.dir * offset,
      });
    }
    for (const f of this.foes) {
      const center = { x: f.x, y: f.y - 60, depth: f.depth };
      const width =
        (move.weapon === "fist" ? 20 : 25) + (strike.launch ? 4 : 0);
      if (Math.abs(h.depth - f.depth) > width) continue;
      if (!f.hp || !resolveHit(strike, h, h.dir, center, 0)) continue;
      const frontal = (h.x - f.x) * f.dir >= 0;
      const guarded =
        f.tactic === "guard" || (f.tactic === "counter" && f.pose === "wind");
      if (guarded && frontal && move.index !== 3) {
        this.freeze = 0.045;
        this.events.push({
          type: "block",
          ...this.at(f),
          kind: f.kind,
          boss: f.boss,
        });
        if (
          f.tactic === "guard" &&
          !this.commit(f, [Math.max(65, arms[f.kind].step)], 0.39, true)
        ) {
          // An ally has already committed. Protect against one blow but
          // leave the counter to them and reopen our own guard.
          f.tactic = "recover";
          f.cooldown = 0.36;
        }
        continue;
      }
      // Read only strikes that actually connected. A delayed attack, a
      // standalone heavy or hitting from the far side beats the guard.
      f.pressure =
        move.index === 3
          ? 0
          : this.time - f.lastLight < 0.72
            ? f.pressure + 1
            : 1;
      f.lastLight = this.time;
      const damage = Math.min(f.hp, strike.damage);
      f.hp -= damage;
      this.events.push({ type: "hit", move, damage, ...center, dir: h.dir });
      this.freeze = strike.hitstop / 1000;
      if (f.boss && f.hp && !f.angry && f.hp <= f.maxHp / 2) {
        f.angry = true;
        this.events.push({
          type: "rage",
          kind: f.kind,
          boss: true,
          ...this.at(f),
        });
      }
      if (!f.hp) {
        this.kills++;
        this.events.push({
          type: "death",
          kind: f.kind,
          boss: f.boss,
          ...this.at(f),
        });
        f.airborne = false;
        f.tactic = "recover";
        this.pose(f, "dead", 0.44);
        f.vx = h.dir * 330;
        f.vy = -244;
      } else if (frontal && !f.boss && this.tryGuard(f)) {
        continue;
      } else if (
        !f.boss ||
        guarded ||
        f.airborne ||
        (strike.launch && f.pose !== "wind" && f.pose !== "hit")
      ) {
        // Committed boss attacks resist interruption, but a heavy blow
        // during their approach can stagger them.
        f.airborne = false;
        f.reservedUntil = 0;
        f.tactic = "recover";
        this.pose(f, "hurt", f.boss ? 0.11 : strike.launch ? 0.44 : 0.17);
        f.vx = h.dir * strike.knockback.x * (f.boss ? 0.19 : 0.72);
        f.vy = f.boss ? 0 : -strike.knockback.y * 0.75;
      }
    }
    if (this.foes.every((f) => !f.hp)) this.shots.length = 0;
  }

  private hurt(damage: number, dir: number) {
    const h = this.hero;
    if (h.invuln || h.hp <= 0) return;
    damage = Math.min(h.hp, damage);
    h.hp -= damage;
    h.hurt = 0.18;
    h.invuln = 0.78;
    h.attack = null;
    this.combo = 0;
    h.vx = dir * 345;
    this.freeze = 0.055;
    this.events.push({
      type: "hurt",
      x: h.x,
      y: h.y - 60,
      depth: h.depth,
      dir,
      damage,
    });
  }

  private pose(f: Foe, pose: Foe["pose"], duration: number) {
    f.pose = pose;
    f.phase = 0;
    f.duration = duration;
  }

  private tryGuard(f: Foe) {
    if (
      ranged(f.kind) ||
      f.airborne ||
      f.pressure < 2 ||
      f.y !== GROUND ||
      this.time - f.lastLight > 0.44 ||
      this.time < f.defendAt ||
      this.foes.some(
        (a) => a !== f && (a.tactic === "guard" || a.tactic === "counter"),
      ) ||
      Math.abs(this.hero.depth - f.depth) > 24 ||
      Math.abs(this.hero.x - f.x) > 182
    )
      return false;
    f.pressure = 0;
    f.reservedUntil = 0;
    f.defendAt = this.time + (f.angry ? 2.1 : 3.1);
    f.dir = Math.sign(this.hero.x - f.x) || f.dir;
    f.tactic = "guard";
    this.pose(f, "idle", 0.47);
    return true;
  }

  private wind(f: Foe, delay: number) {
    const h = this.hero;
    f.dir = Math.sign(h.x - f.x) || f.dir;
    f.aim = {
      x: h.x + clamp(h.vx * 0.12, -28, 28),
      y: h.y - 55,
      depth: h.depth,
    };
    f.stride = f.pattern[f.pattern.length - 1 - f.remaining];
    this.pose(f, "wind", delay);
  }

  private commit(
    f: Foe,
    pattern: readonly number[],
    wind: number,
    counter = false,
  ) {
    // Reserve a contact window for the whole sequence, including follow-ups.
    // Companions circle or close in while a teammate has the initiative.
    let delay = wind;
    for (const other of this.foes) {
      if (other !== f && other.hp)
        delay = Math.max(delay, other.reservedUntil - this.time);
    }
    if (delay > wind + 0.23) return false;
    f.pattern = pattern;
    f.remaining = pattern.length - 1;
    f.tactic = counter ? "counter" : "press";
    this.wind(f, delay);
    f.reservedUntil = this.time + delay + f.remaining * 0.5 + 0.48;
    return true;
  }

  private hop(
    f: Foe,
    tactic: "flank" | "climb" | "kite",
    x: number,
    y: number,
    duration: number,
  ) {
    const target = clamp(x, this.arena + 48, this.arena + VIEW - 48);
    f.tactic = tactic;
    f.airborne = true;
    f.landingY = y;
    f.vx = (target - f.x) / duration;
    f.vDepth = ((y < GROUND ? 0 : this.hero.depth) - f.depth) / duration;
    f.vy = (y - f.y) / duration - (GRAVITY * duration) / 2;
    this.pose(f, "run", duration);
  }

  private elevation(f: Foe, gap: number) {
    const h = this.hero;
    if (f.y < GROUND) {
      const onDeck = this.platforms.some(
        (p) => f.y === p.y && f.x >= p.x && f.x <= p.x + p.w,
      );
      if (!onDeck || h.y > f.y + 66) {
        this.hop(f, "climb", f.x + f.dir * Math.min(gap, 140), GROUND, 0.54);
        return true;
      }
    }
    if (!h.grounded || h.y > f.y - 60 || gap > 340) return false;
    const p = this.platforms.find(
      (p) => p.y === h.y && h.x >= p.x && h.x <= p.x + p.w,
    );
    if (!p) return false;
    const x = clamp(h.x - f.dir * 61, p.x + 12, p.x + p.w - 12);
    this.hop(f, "climb", x, p.y, f.y === GROUND ? 0.7 : 0.46);
    return true;
  }

  private maneuver(f: Foe, gap: number) {
    const h = this.hero;
    if (f.y !== GROUND || this.time < f.formationAt) return false;
    if (ranged(f.kind)) {
      if (gap >= 164 || (f.cooldown <= 0 && f.pressure < 2)) return false;
      const room =
        f.dir > 0 ? f.x - this.arena - 48 : this.arena + VIEW - 48 - f.x;
      f.formationAt = this.time + 3.4;
      // A cornered shooter jumps past the player instead of retreating
      // forever against the edge. Both routes leave a landing window.
      if (room < 83) this.hop(f, "kite", h.x + f.dir * 175, GROUND, 0.78);
      else this.hop(f, "kite", f.x - f.dir * 154, GROUND, 0.46);
      return true;
    }
    const ally = this.foes.some(
      (a) =>
        a !== f && a.hp && !ranged(a.kind) && (a.x - h.x) * (f.x - h.x) > 0,
    );
    const agile =
      f.boss && (f.kind === 3 || f.kind === 7 || (f.kind === 8 && f.angry));
    if (!(f.flanker && ally) && !(agile && f.cooldown > 0.2)) return false;
    const target = clamp(
      h.x + f.dir * 135,
      this.arena + 48,
      this.arena + VIEW - 48,
    );
    if (gap > 266 || h.y < GROUND - 72 || (target - h.x) * f.dir < 75)
      return false;
    f.formationAt = this.time + 4;
    this.hop(f, "flank", target, GROUND, 0.82);
    return true;
  }

  private stepFoe(f: Foe, dt: number) {
    const arm = arms[f.kind];
    const h = this.hero;
    const prev = f.phase;
    f.phase = Math.min(1, prev + dt / f.duration);
    if (f.airborne) {
      const t = (f.phase - prev) * f.duration;
      f.x = clamp(f.x + f.vx * t, this.arena + 48, this.arena + VIEW - 48);
      f.depth = clamp(f.depth + f.vDepth * t, -DEPTH_LIMIT, DEPTH_LIMIT);
      f.y += f.vy * t + (GRAVITY * t * t) / 2;
      f.vy += GRAVITY * t;
      if (f.phase >= 1) {
        f.y = f.landingY;
        f.vx = f.vy = f.vDepth = 0;
        if (f.y < GROUND) f.depth = 0;
        f.airborne = false;
        f.cooldown = f.tactic === "kite" ? 0.22 : 0.1;
        f.tactic = "press";
        this.pose(f, "idle", 0.86);
      }
      return;
    }
    f.vDepth = 0;
    if (f.pose === "hurt" || f.pose === "dead") {
      f.x = clamp(f.x + f.vx * dt, this.arena + 48, this.arena + VIEW - 48);
      f.vx *= Math.exp(-8 * dt);
      f.vy += GRAVITY * dt;
      f.y = Math.min(GROUND, f.y + f.vy * dt);
      if (f.phase === 1 && f.pose === "hurt" && f.y === GROUND)
        this.pose(f, "idle", 0.86);
      return;
    }
    if (f.tactic === "guard") {
      if (f.phase >= 1) {
        f.tactic = "recover";
        f.cooldown = 0.38;
        this.pose(f, "idle", 0.86);
      }
      return;
    }
    if (f.pose === "wind") {
      this.walk(f, f.stride * (lunge(f.phase) - lunge(prev)));
      if (f.phase >= 1) this.enemyStrike(f);
      return;
    }
    if (f.pose === "hit") {
      if (f.phase === 1) {
        const next = f.pattern[f.pattern.length - f.remaining];
        if (f.remaining && Math.abs(h.x - f.x) <= f.reach + next + 65) {
          f.remaining--;
          this.wind(f, ranged(f.kind) ? 0.38 : f.kind === 7 ? 0.24 : 0.31);
        } else {
          this.pose(f, "idle", 0.86);
          f.tactic = "recover";
          f.cooldown = f.boss ? 0.48 : 0.73;
        }
      }
      return;
    }
    if (f.phase === 1) f.phase = 0;
    if (!this.locked) return;
    f.cooldown = tick(f.cooldown, dt);
    const gap = Math.abs(h.x - f.x);
    f.dir = Math.sign(h.x - f.x) || f.dir;
    const shooter = ranged(f.kind);
    if (!shooter && this.elevation(f, gap)) return;
    if (this.tryGuard(f) || this.maneuver(f, gap)) return;
    // Spread on approach, then close the lane before attacking. The wind-up
    // and follow-through paths above never steer after the warning starts.
    const targetDepth = f.y < GROUND ? 0 : h.depth;
    const laneSpeed = shooter ? 34 : f.angry ? 137 : 102;
    if (gap < 300 || !shooter) {
      const travel = clamp(
        targetDepth - f.depth,
        -laneSpeed * dt,
        laneSpeed * dt,
      );
      f.depth += travel;
      f.vDepth = travel / dt;
    }
    const aligned = Math.abs(h.depth - f.depth) < 10;

    const pattern = f.boss
      ? duels[f.kind][f.angry ? 1 : 0]
      : f.kind === 7
        ? [22, 22]
        : [arm.step];
    const reach = f.reach + pattern[0] - 8;
    const approach = clamp(-h.vx * f.dir * 0.16, 0, 52);
    const wind = arm.wind * (f.angry ? 0.83 : 1);
    const high = h.grounded && h.y < f.y - 100;
    if (
      (shooter || (!high && aligned)) &&
      gap < reach + approach &&
      !f.cooldown &&
      this.commit(f, pattern, wind)
    )
      return;

    // Bow and fan users maintain different distances. Footwork cannot
    // interrupt a committed attack, and their speed stays below a sprint.
    const ideal = shooter ? (f.kind === 2 ? 342 : 237) : reach - 13;
    const retreat = shooter
      ? gap < ideal - 30
      : f.cooldown > 0.18 && gap < Math.min(148, ideal + 40);
    const forward = gap > ideal + 10 || (high && !shooter);
    f.tactic = retreat ? (shooter ? "kite" : "recover") : "press";
    const pose = retreat || forward || f.vDepth ? "run" : "idle";
    if (f.pose !== pose) this.pose(f, pose, pose === "run" ? 0.51 : 0.86);
    if (retreat || forward) {
      const speed =
        retreat && shooter
          ? 186
          : arm.speed * (f.angry ? 1.22 : f.flanker ? 1.3 : 1);
      this.walk(f, (retreat ? -1 : 1) * speed * dt);
    }
  }

  private walk(f: Foe, distance: number) {
    const h = this.hero;
    if (
      Math.abs(h.y - f.y) < 66 &&
      Math.abs(h.depth - f.depth) <= BODY_DEPTH &&
      !h.dodge &&
      (h.x - f.x) * f.dir > 0
    ) {
      distance = Math.min(distance, Math.max(0, Math.abs(h.x - f.x) - 44));
    }
    const dest = f.x + f.dir * distance;
    f.x = clamp(dest, this.arena + 48, this.arena + VIEW - 48);
  }

  private spaceFoes(dt: number) {
    // Fighters can pass ranged allies on the approach. Near the hero,
    // spread out the back line even after two simultaneous lunges.
    for (let i = 0; i < this.foes.length; i++) {
      const a = this.foes[i];
      for (let j = i + 1; j < this.foes.length; j++) {
        const b = this.foes[j];
        if (
          !a.hp ||
          !b.hp ||
          Math.abs(a.depth - b.depth) > BODY_DEPTH ||
          a.y < GROUND ||
          b.y < GROUND
        )
          continue;
        const ax = a.x - this.hero.x,
          bx = b.x - this.hero.x;
        if (ax * bx <= 0 || Math.min(Math.abs(ax), Math.abs(bx)) > 175)
          continue;
        const space = 49 - Math.abs(ax - bx);
        if (space <= 0) continue;
        const back = Math.abs(ax) < Math.abs(bx) ? b : a;
        back.x = clamp(
          back.x + Math.sign(ax) * Math.min(space, 265 * dt),
          this.arena + 48,
          this.arena + VIEW - 48,
        );
      }
    }
  }

  private enemyStrike(f: Foe) {
    const h = this.hero;
    const damage =
      (f.boss ? 12 : 6) +
      Math.floor(this.level / 2) +
      (f.kind === 9 || f.kind === 4 ? 3 : 0);
    this.pose(f, "hit", f.remaining ? 0.18 : 0.36);
    this.events.push({
      type: "enemy",
      kind: f.kind,
      boss: f.boss,
      ...this.at(f),
    });
    if (ranged(f.kind)) {
      const bow = f.kind === 2;
      const height = fighterHeight(f.boss);
      const x = f.x + f.dir * height * (bow ? 0.36 : 0.5);
      const y = f.y - height * (bow ? 0.66 : 0.7);
      const speed = bow ? 437 : 340;
      const angle = Math.atan2(
        f.aim.y - y,
        Math.max(16, Math.abs(x - f.aim.x)),
      );
      const spread = f.angry && (!bow || f.remaining) ? [-0.28, 0, 0.28] : [0];
      for (const offset of spread) {
        const vx = f.dir * speed * Math.cos(angle + offset);
        const vy = speed * Math.sin(angle + offset);
        const flight = Math.max(
          0.1,
          Math.hypot(f.aim.x - x, f.aim.y - y) / speed,
        );
        const vDepth = (f.aim.depth - f.depth) / flight;
        this.shots.push({
          kind: f.kind,
          x,
          y,
          vx,
          vy,
          depth: f.depth,
          vDepth,
          damage,
          age: 0,
        });
      }
    } else {
      const dx = (h.x - f.x) * f.dir;
      const height = f.kind === 4 || f.kind === 9 ? 116 : 79;
      if (
        dx >= -15 &&
        dx <= f.reach &&
        Math.abs(f.y - h.y) < height &&
        Math.abs(f.depth - h.depth) <= (height === 116 ? 24 : 19)
      )
        this.hurt(damage, f.dir);
    }
  }

  private stepShot(s: Shot, dt: number) {
    if (s.kind === 5 && s.age < 1.12 && s.age + dt >= 1.12) {
      s.vx *= -1;
      s.vy *= -1;
      s.vDepth *= -1;
    }
    s.age += dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.depth = clamp(s.depth + s.vDepth * dt, -DEPTH_LIMIT, DEPTH_LIMIT);
    const h = this.hero;
    if (
      !h.invuln &&
      Math.abs(h.x - s.x) < 26 &&
      Math.abs(h.depth - s.depth) < (s.kind === 2 ? 14 : 19) &&
      s.y >= h.y - 106 &&
      s.y <= h.y - 5
    ) {
      this.hurt(s.damage, Math.sign(s.vx));
      return false;
    }
    return (
      s.age < 2.3 &&
      s.x > this.camera &&
      s.x < this.camera + VIEW &&
      s.y < GROUND &&
      s.y > 0
    );
  }
}

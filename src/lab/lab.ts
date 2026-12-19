import "./lab.css";
import swordAtlas from "./sword-atlas.json";
import swordComboAtlas from "./sword-combo-atlas.json";
import swordRunAtlas from "./sword-run-atlas.json";
import fistAtlas from "./fist-atlas.json";
import fistRunAtlas from "./fist-run-atlas.json";
import staffAtlas from "./staff-atlas.json";
import staffRunAtlas from "./staff-run-atlas.json";
import { bladeSound, sound, scoreMode, unlock } from "../sound";
import { art, backdrop, sprite } from "../render";
import { Effects } from "../fx";
import { feedback } from "../feedback";
import {
  moves,
  samplePose,
  sampleSwingPose,
  sampleOffset,
  resolveHit,
  drawHitRange,
  type MoveDefinition,
  type Strike,
  type Weapon,
  type Point,
} from "./attack";

const W = 960;
const H = 540;
const GROUND = 444;
const FRAME = 1000 / 60;
const RUN_FRAME_MS = 55;
const GROUND_REPAIR_MS = 2000;
const TARGET_RADIUS = 27;
const SOURCE_HEIGHT = 119;
const START_X = 435;
const TARGET_X = 525;
const weaponColors = {
  blade: "#ff723a",
  sword: "#52efff",
  fist: "#ffd171",
  staff: "#e7ac51",
};

function element<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`演武场缺少元素 ${id}`);
  return node as T;
}

const canvas = element<HTMLCanvasElement>("stage");
const context = canvas.getContext("2d");
if (!context) throw new Error("无法初始化 2D 画布");
const c = context;
const movePanel = element<HTMLDivElement>("moves");
const statusLabel = element<HTMLDivElement>("battle-status");
const healthTrack = element<HTMLDivElement>("health-track");
const healthFill = element<HTMLDivElement>("health-fill");
const targetHp = element<HTMLSpanElement>("target-hp");
const hitCount = element<HTMLSpanElement>("hit-count");
const moveName = element<HTMLSpanElement>("move-name");
const moveTime = element<HTMLSpanElement>("move-time");
const timelineTrack = element<HTMLDivElement>("timeline-track");
const progress = element<HTMLDivElement>("timeline-progress");
const distance = element<HTMLDivElement>("distance");
const pauseButton = element<HTMLButtonElement>("pause");
const rangeButton = element<HTMLButtonElement>("range");
const lightButton = element<HTMLButtonElement>("light-attack");
const loading = element<HTMLDivElement>("loading");
const weaponButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-weapon]"),
);
const speedButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-speed]"),
);
const directionButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-direction]"),
);
const fx = new Effects();
const groundLayer = document.createElement("canvas");
groundLayer.width = W / 2;
groundLayer.height = H / 2;
const groundContext = groundLayer.getContext("2d")!;

const bladePoses: Record<string, number> = {
  idle: 0,
  run: 1,
  anticipation: 10,
  slash: 2,
  thrust: 2,
  overhead: 5,
  uppercut: 11,
  downslash: 12,
  guard: 6,
  hurt: 7,
};
const swordPoses: Record<string, number> = {
  idle: 0,
  run: 1,
  hurt: 7,
};
const swordComboPoses: Record<string, number> = {
  risePrep: 0,
  riseCut: 1,
  riseEnd: 2,
  returnCut: 3,
  returnEnd: 4,
  heavyCoil: 5,
  heavySweep: 6,
  heavyEnd: 7,
};
const fistPoses: Record<string, number> = {
  idle: 0,
  run: 1,
  anticipation: 2,
  straight: 3,
  jab: 3,
  hook: 4,
  uppercut: 5,
  palm: 6,
  hurt: 7,
};
const staffPoses: Record<string, number> = {
  idle: 0,
  staffIdle: 0,
  sweepPrep: 1,
  sweepCut: 2,
  sweepEnd: 3,
  thrustCut: 4,
  highPrep: 5,
  chopCut: 6,
  chopEnd: 7,
};
// A pose is anchored to the midpoint of the supporting feet. Keep the idle
// height as the scale reference even when the fighter crouches or reaches.
const swordPivots = [0.47, 0.56, 0.31, 0.5, 0.62, 0.33, 0.34, 0.53];
const swordComboPivots = [0.61, 0.49, 0.61, 0.39, 0.61, 0.53, 0.41, 0.48];
const swordRunPivots: readonly [number, number][] = [
  [0.627, 0.995],
  [0.714, 0.995],
  [0.666, 0.995],
  [0.634, 0.995],
  [0.717, 0.995],
  [0.684, 0.995],
];
const fistPivots = [0.47, 0.54, 0.51, 0.45, 0.45, 0.43, 0.47, 0.47];
const fistRunPivots: readonly [number, number][] = [
  [0.567, 0.995],
  [0.564, 0.995],
  [0.608, 0.995],
  [0.525, 0.995],
  [0.57, 0.995],
  [0.59, 0.995],
];
const staffPivots: readonly [number, number][] = [
  [0.467, 0.995],
  [0.568, 0.995],
  [0.424, 0.995],
  [0.589, 0.995],
  [0.35, 0.995],
  [0.498, 0.995],
  [0.406, 0.995],
  [0.384, 0.995],
];
const staffRunPivots: readonly [number, number][] = [
  [0.422, 0.995],
  [0.416, 0.995],
  [0.418, 0.995],
  [0.431, 0.995],
  [0.407, 0.995],
  [0.436, 0.995],
];

type CustomWeapon = Exclude<Weapon, "blade">;
type Pivot = readonly [number, number];
interface AtlasSheet {
  file: string;
  frames: readonly (readonly number[])[];
  pivots: readonly Pivot[];
  image?: HTMLImageElement;
}
interface CharacterArt {
  base: AtlasSheet;
  run: AtlasSheet;
  poses: Record<string, number>;
  idleHeight: number;
  runHeight?: number;
}
const footPivots = (pivots: readonly number[]): Pivot[] =>
  pivots.map((x) => [x, 1]);
const swordComboSheet: AtlasSheet = {
  file: "sword-combo.png",
  frames: swordComboAtlas,
  pivots: footPivots(swordComboPivots),
};
const characterArt: Record<CustomWeapon, CharacterArt> = {
  sword: {
    base: {
      file: "sword.png",
      frames: swordAtlas,
      pivots: footPivots(swordPivots),
    },
    run: {
      file: "sword-run.png",
      frames: swordRunAtlas,
      pivots: swordRunPivots,
    },
    poses: swordPoses,
    idleHeight: swordAtlas[0][3],
  },
  fist: {
    base: {
      file: "fist.png",
      frames: fistAtlas,
      pivots: footPivots(fistPivots),
    },
    run: { file: "fist-run.png", frames: fistRunAtlas, pivots: fistRunPivots },
    poses: fistPoses,
    idleHeight: fistAtlas[0][3],
  },
  staff: {
    base: { file: "staff.png", frames: staffAtlas, pivots: staffPivots },
    run: {
      file: "staff-run.png",
      frames: staffRunAtlas,
      pivots: staffRunPivots,
    },
    poses: staffPoses,
    idleHeight: staffAtlas[0][3],
    runHeight: 450,
  },
};

async function image(path: string) {
  const img = new Image();
  img.src = `${import.meta.env.BASE_URL}${path}`;
  await img.decode();
  return img;
}

async function loadArt() {
  const sheets = [
    swordComboSheet,
    ...Object.values(characterArt).flatMap(({ base, run }) => [base, run]),
  ];
  await Promise.all([
    ...["moon", "cast", "motion", "reaction", "cuts"].map(async (key) => {
      art[key] = await image(`art/${key}.png`);
    }),
    ...sheets.map(async (sheet) => {
      sheet.image = await image(`art/lab/${sheet.file}`);
    }),
  ]);
}

function customSprite(
  pose: string,
  position: Point,
  dir: number,
  mode: CustomWeapon,
) {
  const character = characterArt[mode];
  const comboPose = mode === "sword" ? swordComboPoses[pose] : undefined;
  const sheet = comboPose === undefined ? character.base : swordComboSheet;
  const id = comboPose ?? character.poses[pose] ?? 0;
  drawAtlasFrame(
    sheet.image!,
    sheet.frames[id],
    sheet.pivots[id],
    SOURCE_HEIGHT / character.idleHeight,
    position,
    dir,
  );
}

function runSprite(
  mode: CustomWeapon,
  frame: number,
  position: Point,
  dir: number,
) {
  const character = characterArt[mode];
  const { run } = character;
  drawAtlasFrame(
    run.image!,
    run.frames[frame],
    run.pivots[frame],
    SOURCE_HEIGHT / (character.runHeight ?? character.idleHeight),
    position,
    dir,
  );
}

function drawAtlasFrame(
  sheet: HTMLImageElement,
  [sx, sy, sw, sh]: readonly number[],
  [pivotX, pivotY]: readonly [number, number],
  scale: number,
  position: Point,
  dir: number,
) {
  c.save();
  c.translate(Math.round(position.x), Math.round(position.y));
  c.scale(dir, 1);
  c.drawImage(
    sheet,
    sx,
    sy,
    sw,
    sh,
    Math.round(-sw * scale * pivotX),
    -Math.round(sh * scale * pivotY),
    Math.round(sw * scale),
    Math.round(sh * scale),
  );
  c.restore();
}

interface ActiveMove {
  move: MoveDefinition;
  origin: Point;
  dir: number;
  age: number;
  executed: boolean;
  sounded: boolean;
}
type MoveRequest = "light" | "heavy" | MoveDefinition;
interface FloatLabel {
  x: number;
  y: number;
  age: number;
  text: string;
  hit: boolean;
}
interface Light {
  x: number;
  y: number;
  t: number;
  radius: number;
  color: string;
}
interface Fragment {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  color: string;
}

interface GroundScar {
  expiresAt: number;
  x: number;
  y: number;
  rim: Point[];
  hole: Point[];
  cracks: Point[][];
  chips: { x: number; y: number; size: number }[];
}

const hero: Point = { x: START_X, y: GROUND };
const target = {
  x: TARGET_X,
  y: GROUND,
  hp: 100,
  dir: -1,
  hurt: 0,
  blink: 0,
  recoil: 0,
  lift: 0,
  vx: 0,
  vz: 0,
  thrown: false,
  bounce: false,
  down: 0,
  rising: 0,
  dead: 0,
};
let weapon: Weapon = "blade";
let facing = 1;
let active: ActiveMove | null = null;
let selected: MoveDefinition;
let queued: MoveRequest | null = null;
let queueLife = 0;
let chain = 0;
let combo = 0;
let labels: FloatLabel[] = [];
let lights: Light[] = [];
let fragments: Fragment[] = [];
const groundScars: GroundScar[] = [];
let running = false;
let ready = false;
let paused = false;
let speed = 1;
let showRange = false;
let freeze = 0;
let totalDamage = 0;
let hits = 0;
let simulationTime = 0;
let impulse = 0;
let shake = 0;
let shakeDir = 1;
let impactZoom = 0;
let walkTime = 0;
const keys = new Set<string>();
const pointers = new Map<number, number>();

const clampX = (x: number) => Math.max(91, Math.min(W - 91, x));
const weaponMoves = () => moves.filter((move) => move.weapon === weapon);
const targetCenter = (): Point => ({
  x: target.x,
  y: target.y - target.lift - 60,
});

function attackPosition(run: ActiveMove, age: number): Point {
  const offset = sampleOffset(run.move, age);
  return {
    x: clampX(run.origin.x + offset.x * run.dir),
    y: run.origin.y + offset.y,
  };
}

function setStatus(text: string, result = "") {
  statusLabel.textContent = text;
  statusLabel.dataset.result = result;
}

function resetTarget() {
  Object.assign(target, {
    x: TARGET_X,
    hp: 100,
    dir: -1,
    hurt: 0,
    blink: 0,
    recoil: 0,
    lift: 0,
    vx: 0,
    vz: 0,
    thrown: false,
    bounce: false,
    down: 0,
    rising: 0,
    dead: 0,
  });
}

function reset() {
  hero.x = START_X;
  hero.y = GROUND;
  facing = 1;
  active = null;
  queued = null;
  chain = combo = queueLife = freeze = shake = impulse = impactZoom = 0;
  fx.active.length = 0;
  labels = [];
  lights = [];
  fragments = [];
  groundScars.length = 0;
  rebuildGround();
  totalDamage = hits = 0;
  running = false;
  keys.clear();
  pointers.clear();
  resetTarget();
  setStatus("待命 · F 连续轻击 · G 重击");
}

function timelineFor(move: MoveDefinition) {
  timelineTrack
    .querySelectorAll(".strike-marker")
    .forEach((marker) => marker.remove());
  for (const strike of move.strikes) {
    const marker = document.createElement("span");
    marker.className = "strike-marker";
    marker.style.left = `${(strike.at / move.duration) * 100}%`;
    marker.title = `命中判定 ${Math.round(strike.at)}ms`;
    timelineTrack.append(marker);
  }
}

function selectWeapon(next: Weapon) {
  if (next === weapon && selected) return;
  weapon = next;
  reset();
  element<HTMLSpanElement>("hero-name").textContent = {
    blade: "刀法 · 赤焰",
    sword: "直剑 · 剑士",
    fist: "拳术 · 武者",
    staff: "棍术 · 棍师",
  }[next];
  for (const button of weaponButtons)
    button.setAttribute("aria-pressed", String(button.dataset.weapon === next));
  selected = weaponMoves()[0];
  timelineFor(selected);
  movePanel.replaceChildren();
  weaponMoves().forEach((move, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "move-card";
    button.dataset.move = move.id;
    button.setAttribute("aria-pressed", String(move === selected));
    button.setAttribute("aria-label", `${index + 1} ${move.label}`);
    const key = document.createElement("kbd");
    key.textContent = String(index + 1);
    const label = document.createElement("span");
    label.className = "move-label";
    label.textContent = move.label.split(" · ").at(-1) ?? move.label;
    const detail = document.createElement("span");
    detail.className = "move-detail";
    detail.textContent = `${move.strikes[0].damage} 伤害 · ${Math.round(move.duration)}ms`;
    button.append(key, label, detail);
    button.addEventListener("click", () => requestMove(move));
    movePanel.append(button);
  });
}

function moveInput() {
  const values = [...pointers.values()];
  const left = keys.has("KeyA") || keys.has("ArrowLeft") || values.includes(-1);
  const right =
    keys.has("KeyD") || keys.has("ArrowRight") || values.includes(1);
  return Number(right) - Number(left);
}

function beginMove(request: MoveRequest) {
  const input = moveInput();
  if (input) facing = input;
  else if (target.hp && Math.abs(target.x - hero.x) < 300)
    facing = target.x < hero.x ? -1 : 1;
  const list = weaponMoves();
  const move =
    request === "light"
      ? list[combo % 3]
      : request === "heavy"
        ? list[3]
        : request;
  // Match Battle.control: three light stages cycle, independent heavy resets combo.
  combo = move.index < 3 ? move.index + 1 : 0;
  chain = 880;
  selected = move;
  active = {
    move,
    origin: { ...hero },
    dir: facing,
    age: 0,
    executed: false,
    sounded: false,
  };
  running = false;
  timelineFor(move);
  setStatus(`${move.label} · 起手`);
}

function requestMove(request: MoveRequest) {
  if (!ready || (typeof request !== "string" && request.weapon !== weapon))
    return;
  unlock();
  if (active || freeze) {
    queued = request;
    queueLife = active
      ? Math.max(200, active.move.duration - active.age + 60)
      : 200;
    return;
  }
  beginMove(request);
}

function kick(value: number, dir: number) {
  if (value >= shake) {
    shake = value;
    shakeDir = dir;
  }
}

function spray(
  x: number,
  y: number,
  dir: number,
  color: string,
  count: number,
  accent = "#fff3bd",
) {
  for (let i = 0; i < count; i++)
    fragments.push({
      x,
      y,
      vx: (Math.random() - 0.32) * dir * 480,
      vy: -Math.random() * 295 - 34,
      t: 0.24 + Math.random() * 0.35,
      color: i % 4 ? color : accent,
    });
  if (fragments.length > 240) fragments.splice(0, fragments.length - 240);
}

// The stage floor is seen from a shallow overhead angle. Store the fractured
// stone geometry at contact time and rasterize at the original FX resolution.
// Nothing is re-randomized between frames, and old marks have a strict bound.
function breakGround(
  actor: Point,
  dir: number,
  offset: number,
  radius: number,
  color: number,
) {
  const x = Math.round(actor.x + dir * offset);
  const y = GROUND;
  const jitter = (min: number, max: number) =>
    min + Math.random() * (max - min);
  const origin = Math.random() * Math.PI;
  const polar = (angle: number, length: number): Point => ({
    x: Math.round(Math.cos(angle) * length),
    y: Math.round(Math.sin(angle) * length * 0.32),
  });
  const rim: Point[] = [],
    hole: Point[] = [],
    cracks: Point[][] = [];
  for (let i = 0; i < 9; i++) {
    const angle = origin + (i / 9) * Math.PI * 2;
    rim.push(polar(angle, radius * jitter(0.48, 0.66)));
    hole.push(polar(angle, radius * jitter(0.13, 0.23)));
  }
  for (let i = 0; i < 8; i++) {
    const angle = origin + (i / 8) * Math.PI * 2 + jitter(-0.14, 0.14);
    const length = radius * jitter(0.72, 1);
    const path = [{ x: 0, y: 0 }];
    for (const fraction of [0.25, 0.48, 0.75, 1]) {
      path.push(polar(angle + jitter(-0.22, 0.22), length * fraction));
    }
    cracks.push(path);
    if (i % 2 === 0) {
      const fork = angle + (i % 4 ? -0.48 : 0.48);
      cracks.push([
        path[2],
        polar(fork, length * 0.65),
        polar(fork + jitter(-0.18, 0.18), length * 0.93),
      ]);
    }
  }
  const chips = Array.from({ length: 10 }, () => ({
    ...polar(jitter(0, Math.PI * 2), radius * jitter(0.25, 0.68)),
    size: jitter(4, 10),
  }));
  groundScars.push({
    expiresAt: simulationTime + GROUND_REPAIR_MS,
    x,
    y,
    rim,
    hole,
    cracks,
    chips,
  });
  if (groundScars.length > 8) groundScars.shift();
  rebuildGround();
  // The sword arc and ground impact are separate effects. The original slam
  // supplies the shockwave, rock spray, dust and light without duplicating them.
  fx.add("slam", x, y, dir, color, 0, { reach: radius * 0.75 });
  sound("stone", x);
}

function rebuildGround() {
  const g = groundContext;
  g.clearRect(0, 0, groundLayer.width, groundLayer.height);
  g.save();
  g.scale(0.5, 0.5);
  const path = (points: readonly Point[], dy = 0) => {
    g.beginPath();
    for (const [i, point] of points.entries()) {
      if (i === 0) g.moveTo(point.x, point.y + dy);
      else g.lineTo(point.x, point.y + dy);
    }
  };
  for (const mark of groundScars) {
    g.save();
    g.translate(mark.x, mark.y);
    // Dark bed, offset broken lips and bright stone edges distinguish a
    // recessed fissure from a flat painted stroke on the moonlit path.
    path(mark.rim);
    g.closePath();
    g.fillStyle = "#17162172";
    g.fill();
    g.lineJoin = "bevel";
    g.lineCap = "square";
    for (const crack of mark.cracks) {
      path(crack, 2);
      g.strokeStyle = "#b5aa8baf";
      g.lineWidth = 3;
      g.stroke();
      path(crack);
      g.strokeStyle = "#0b0c13e8";
      g.lineWidth = 4;
      g.stroke();
    }
    for (const chip of mark.chips) {
      const { x, y, size } = chip;
      const piece = [
        { x: x - size, y },
        { x: x - size * 0.35, y: y - size * 0.48 },
        { x: x + size * 0.8, y: y - size * 0.2 },
        { x: x + size, y: y + size * 0.24 },
        { x: x - size * 0.1, y: y + size * 0.4 },
      ];
      path(piece, 2);
      g.closePath();
      g.fillStyle = "#15141dd9";
      g.fill();
      path(piece);
      g.closePath();
      g.fillStyle = "#706d78";
      g.fill();
      path(piece.slice(0, 3));
      g.strokeStyle = "#b7ae96";
      g.lineWidth = 2;
      g.stroke();
    }
    path(mark.hole, 2);
    g.closePath();
    g.fillStyle = "#918979";
    g.fill();
    path(mark.hole);
    g.closePath();
    g.fillStyle = "#171522";
    g.fill();
    g.restore();
  }
  g.restore();
}

function contact(run: ActiveMove, strike: Strike) {
  const actor = attackPosition(run, strike.at);
  const effect = strike.effect;
  // The production Effects adapter selects its original authored contact age.
  fx.add(
    effect.trail,
    actor.x + effect.offset.x * run.dir,
    actor.y + effect.offset.y,
    run.dir,
    effect.color,
    undefined,
    effect.options,
  );
  const groundDamage = strike.groundDamage;
  if (groundDamage) {
    breakGround(
      actor,
      run.dir,
      groundDamage.offset,
      groundDamage.radius,
      effect.color,
    );
    impulse = run.dir * (strike.impulse + 3);
    kick(8, run.dir);
    impactZoom = Math.max(impactZoom, 1.18);
  }
  const center = targetCenter();
  const isHit =
    target.hp > 0 && resolveHit(strike, actor, run.dir, center, TARGET_RADIUS);
  if (!isHit) {
    setStatus(
      `${run.move.label} · 挥空${groundDamage ? " · 破地" : ""}`,
      "miss",
    );
    labels.push({
      x: actor.x + run.dir * 80,
      y: actor.y - 125,
      age: 0,
      text: "挥空",
      hit: false,
    });
    return;
  }

  const damage = Math.min(target.hp, strike.damage);
  chain = 1120;
  target.hp -= damage;
  totalDamage += damage;
  hits++;
  target.hurt = strike.launch ? 600 : 300;
  target.blink = strike.launch ? 104 : 64;
  target.recoil = run.dir * (strike.launch ? 1 : 0.62);
  target.dir = -run.dir;
  target.vx = strike.knockback.x * run.dir;
  if (strike.launch) {
    target.vz = strike.knockback.y;
    target.thrown = true;
    target.bounce = false;
    target.down = target.rising = 0;
  }
  target.dead = target.hp === 0 ? 1300 : 0;
  freeze = feedback.stop ? Math.max(freeze, strike.hitstop) : freeze;
  if (!groundDamage) impulse = run.dir * strike.impulse;
  const staff = weapon === "staff";
  kick(strike.launch ? (staff ? 5 : 4) : staff ? 2.5 : 1, run.dir);
  if (strike.launch) impactZoom = Math.max(impactZoom, 1);
  const color = weaponColors[weapon];
  fx.add(
    effect.impact,
    target.x + effect.impactOffset.x * run.dir,
    target.y - target.lift + effect.impactOffset.y,
    run.dir,
    effect.color,
    effect.impactAge,
  );
  lights.push({
    x: target.x,
    y: target.y - target.lift - 60,
    t: staff ? 0.1 : 0.15,
    radius: staff ? (strike.launch ? 95 : 72) : strike.launch ? 135 : 110,
    color: staff ? "#b29b76" : color,
  });
  spray(
    target.x,
    target.y - target.lift - 50,
    run.dir,
    staff ? "#867c6a" : color,
    staff ? (strike.launch ? 14 : 6) : strike.launch ? 20 : 8,
    staff ? "#b7ad94" : undefined,
  );
  if (staff) sound(strike.launch ? "heavy" : "wood", center.x);
  else if (weapon === "fist")
    sound(run.move.index === 3 ? "heavy" : "hurt", center.x);
  else
    bladeSound(
      "hit",
      weapon === "blade" ? 0 : 1,
      run.move.index,
      center.x,
      true,
    );
  setStatus(
    `${run.move.label} · 命中 −${damage}${groundDamage ? " · 破地" : ""}`,
    "hit",
  );
  labels.push({
    x: center.x,
    y: center.y - 31,
    age: 0,
    text: `−${damage}`,
    hit: true,
  });
}

function advanceTarget(dt: number) {
  const seconds = dt / 1000;
  target.hurt = Math.max(0, target.hurt - dt);
  target.blink = Math.max(0, target.blink - dt);
  target.down = Math.max(0, target.down - dt);
  target.rising = Math.max(0, target.rising - dt);
  if (!target.blink) target.recoil = 0;
  if (target.lift || target.vz) {
    const high = target.lift;
    target.vz -= 1430 * seconds;
    target.lift = Math.max(0, target.lift + target.vz * seconds);
    if (!target.lift) target.vz = 0;
    if (high && !target.lift && target.thrown) {
      if (!target.bounce) {
        fx.add("dust", target.x, target.y);
        sound("land", target.x);
        spray(target.x, target.y, 1, "#a1987f", 7);
        kick(4, target.dir);
        target.vz = 125;
        target.bounce = true;
        target.hurt = 380;
      } else {
        target.thrown = false;
        target.down = 190;
        target.rising = 320;
        target.hurt = 300;
      }
    }
  }
  target.x = clampX(target.x + target.vx * seconds);
  target.vx *= Math.exp(-9 * seconds);
  if (target.dead > 0) {
    target.dead -= dt;
    if (target.dead <= 0) resetTarget();
  }
}

function advance(dt: number) {
  simulationTime += dt;
  const seconds = dt / 1000;
  fx.step(seconds);
  // World FX and camera advance during character hit-stop, just like Battle.step.
  const previousScarCount = groundScars.length;
  while (groundScars.length && groundScars[0].expiresAt <= simulationTime) {
    groundScars.shift();
  }
  if (groundScars.length !== previousScarCount) rebuildGround();
  labels = labels.filter((label) => (label.age += dt) < 730);
  lights = lights.filter((light) => (light.t -= seconds) > 0);
  fragments = fragments.filter((p) => {
    p.x += p.vx * seconds;
    p.y += p.vy * seconds;
    p.vy += 785 * seconds;
    return (p.t -= seconds) > 0;
  });
  impactZoom = Math.max(0, impactZoom - seconds * 6);
  impulse *= Math.exp(-seconds * 24);
  shake = Math.max(0, shake - seconds * 45);
  const local = Math.max(0, dt - freeze);
  freeze = Math.max(0, freeze - dt);
  if (!local) return;
  chain = Math.max(0, chain - local);
  if (!chain) combo = 0;
  queueLife = Math.max(0, queueLife - local);
  if (!queueLife) queued = null;
  advanceTarget(local);
  if (active) {
    const run = active;
    const end = Math.min(run.move.duration, run.age + local);
    if (!run.sounded && run.move.soundAt <= end) {
      run.sounded = true;
      const actor = attackPosition(run, run.move.soundAt);
      if (weapon === "fist" || weapon === "staff") sound("dash", actor.x);
      else
        bladeSound(
          "swing",
          weapon === "blade" ? 0 : 1,
          run.move.index,
          actor.x,
        );
    }
    const strike = run.move.strikes[0];
    if (!run.executed && strike.at <= end) {
      run.executed = true;
      contact(run, strike);
      if (freeze) {
        run.age = strike.at;
        return;
      }
    }
    run.age = end;
    if (end >= run.move.duration) {
      hero.x = attackPosition(run, run.move.duration).x;
      active = null;
      if (queued) {
        const next = queued;
        queued = null;
        queueLife = 0;
        beginMove(next);
      }
    }
  } else {
    const dir = moveInput();
    if (dir) {
      facing = dir;
      hero.x = clampX(hero.x + dir * local * 0.249);
      const cycleStart = weapon !== "blade" && !running;
      if (cycleStart) walkTime = 0;
      walkTime += local;
      const cadence = weapon === "blade" ? 280 : RUN_FRAME_MS * 3;
      if (cycleStart || walkTime % cadence < local) sound("step", hero.x);
    }
    running = Boolean(dir);
  }
}

function shadow(position: Point, enemy = false) {
  c.save();
  c.fillStyle = "#0c0c107e";
  c.beginPath();
  c.ellipse(Math.round(position.x), GROUND + 1, 27, 5.5, 0, 0, 2 * Math.PI);
  c.fill();
  if (!enemy) {
    c.strokeStyle = weaponColors[weapon] + "bc";
    c.lineWidth = 1.6;
    c.stroke();
  }
  c.restore();
}

function glow(x: number, y: number, radius: number, color: string) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color + "bd");
  gradient.addColorStop(1, color + "00");
  c.fillStyle = gradient;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function drawTargetRange() {
  c.save();
  c.lineWidth = 1.5;
  const center = targetCenter();
  c.beginPath();
  c.arc(center.x, center.y, TARGET_RADIUS, 0, 2 * Math.PI);
  c.strokeStyle = "#f8c380";
  c.stroke();
  c.restore();
}

function drawOpponent() {
  const y = target.y - target.lift;
  const height = 105;
  const id =
    target.recoil && freeze
      ? 7
      : target.thrown && (target.lift || target.vz)
        ? 8
        : target.hp === 0 || target.down
          ? 9
          : target.hurt
            ? target.hurt < 90
              ? 6
              : 7
            : 0;
  c.save();
  if (target.recoil && freeze) {
    c.translate(target.x + target.recoil * 6, y);
    c.rotate(target.recoil * 0.23);
    c.scale(
      1 + 0.08 * Math.abs(target.recoil),
      1 - 0.09 * Math.abs(target.recoil),
    );
    c.translate(-target.x, -y);
  }
  if (target.blink)
    c.filter = target.recoil
      ? "brightness(2.35) saturate(.45)"
      : "brightness(5) saturate(0)";
  if (id === 8) {
    const pivot = height * 0.42;
    c.translate(target.x, y - pivot);
    c.rotate(
      target.dir *
        (target.bounce
          ? -1.38
          : -Math.min(1.38, Math.max(0, (440 - target.vz) * 0.0018))),
    );
    c.translate(-target.x, -y + pivot);
  }
  if (target.rising && !target.down && target.hp)
    sprite(
      c,
      2,
      6,
      target.x,
      y,
      height * (1 - (target.rising / 1000) * 1.7),
      target.dir,
    );
  else sprite(c, 2, id, target.x, y, height, target.dir);
  c.restore();
}

function render() {
  c.save();
  if (feedback.camera && impactZoom) {
    const zoom = 1 + impactZoom ** 2 * 0.036;
    c.translate(480, 285);
    c.scale(zoom, zoom);
    c.translate(-480, -285);
  }
  if (feedback.camera) {
    c.translate(Math.round(impulse), Math.round(Math.abs(impulse) * 0.32));
    if (shake)
      c.translate(
        Math.round(Math.cos((simulationTime / 1000) * 104) * shake * shakeDir),
        Math.round(Math.sin((simulationTime / 1000) * 79) * shake * 0.48),
      );
  }
  backdrop(c, simulationTime / 1000, false);
  c.imageSmoothingEnabled = false;
  if (groundScars.length) c.drawImage(groundLayer, 0, 0, W, H);
  const actor = active ? attackPosition(active, active.age) : hero;
  if (feedback.light) {
    c.save();
    c.globalCompositeOperation = "screen";
    for (const light of lights) {
      c.globalAlpha = (0.68 * light.t) / 0.15;
      glow(light.x, light.y, light.radius, light.color);
      c.save();
      c.translate(light.x, 445);
      c.scale(1, 0.23);
      glow(0, 0, light.radius * 0.91, light.color);
      c.restore();
    }
    c.restore();
  }
  shadow(actor);
  shadow(target, true);
  fx.draw(c, true);
  const pose = active
    ? samplePose(active.move, active.age)
    : running
      ? "run"
      : "idle";
  const runFrame =
    weapon !== "blade" && pose === "run"
      ? Math.floor(walkTime / RUN_FRAME_MS) %
        characterArt[weapon].run.frames.length
      : null;
  if (weapon === "blade") {
    const id = active
      ? sampleSwingPose(active.move, active.age)
      : running
        ? [1, 3, 4, 3][Math.floor(walkTime / 83) % 4]
        : (bladePoses[pose] ?? 0);
    sprite(c, 0, id, actor.x, actor.y, SOURCE_HEIGHT, facing);
  } else if (runFrame !== null) {
    runSprite(weapon, runFrame, actor, facing);
  } else customSprite(pose, actor, facing, weapon);
  canvas.dataset.swordRunFrame =
    weapon === "sword" && runFrame !== null ? String(runFrame) : "";
  canvas.dataset.fistRunFrame =
    weapon === "fist" && runFrame !== null ? String(runFrame) : "";
  canvas.dataset.staffRunFrame =
    weapon === "staff" && runFrame !== null ? String(runFrame) : "";
  drawOpponent();
  fx.draw(c, false);
  if (feedback.debris)
    for (const p of fragments) {
      c.globalAlpha = Math.min(1, p.t * 3);
      c.fillStyle = p.color;
      c.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
    }
  c.globalAlpha = 1;
  if (showRange && selected) {
    const run = active ?? {
      move: selected,
      age: 0,
      origin: hero,
      dir: facing,
      executed: false,
      sounded: false,
    };
    for (const strike of run.move.strikes)
      drawHitRange(c, strike, attackPosition(run, strike.at), run.dir);
    drawTargetRange();
  }
  for (const label of labels) {
    c.save();
    c.globalAlpha = Math.min(1, (730 - label.age) / 180);
    const y = label.y - label.age * 0.051;
    c.font = label.hit ? "bold 28px sans-serif" : "bold 17px sans-serif";
    c.textAlign = "center";
    c.lineWidth = 4;
    c.strokeStyle = "#130c13";
    c.fillStyle = label.hit ? "#ffd899" : "#b5c6d3";
    c.strokeText(label.text, label.x, y);
    c.fillText(label.text, label.x, y);
    c.restore();
  }
  c.restore();
  updateHud(actor.x);
}

function updateHud(actorX: number) {
  healthFill.style.width = `${target.hp}%`;
  healthTrack.setAttribute("aria-valuenow", String(target.hp));
  targetHp.textContent = `${target.hp} / 100`;
  hitCount.textContent = `命中 ${hits} · 伤害 ${totalDamage}`;
  distance.textContent = `距离 ${Math.round(Math.abs(target.x - actorX))}px`;
  moveName.textContent = active
    ? active.move.label
    : (selected?.label ?? "待命");
  moveTime.textContent = active
    ? `${Math.round(active.age)} / ${Math.round(active.move.duration)}ms${freeze ? " · 命中停顿" : ""}`
    : `${Math.round(selected?.duration ?? 0)}ms · 待命`;
  progress.style.width = `${active ? (active.age / active.move.duration) * 100 : 0}%`;
  lightButton.querySelector("span")!.textContent = `轻${(combo % 3) + 1}`;
  movePanel
    .querySelectorAll<HTMLButtonElement>(".move-card")
    .forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.move === selected?.id),
      );
    });
  const direction = moveInput();
  for (const button of directionButtons)
    button.dataset.held = String(
      Number(button.dataset.direction) === direction,
    );
  canvas.dataset.weapon = weapon;
  canvas.dataset.activeMove = active?.move.id ?? "";
  canvas.dataset.hitCount = String(hits);
  canvas.dataset.targetHp = String(target.hp);
  canvas.dataset.paused = String(paused);
  canvas.dataset.combo = String(combo);
  canvas.dataset.groundDamage = String(groundScars.length);
}

function setPaused(next: boolean) {
  paused = next;
  pauseButton.setAttribute("aria-pressed", String(paused));
  pauseButton.textContent = paused ? "▶ 继续" : "⏸ 暂停";
}

for (const button of weaponButtons)
  button.addEventListener("click", () => {
    if (ready) selectWeapon(button.dataset.weapon as Weapon);
  });
for (const button of speedButtons)
  button.addEventListener("click", () => {
    speed = Number(button.dataset.speed);
    for (const candidate of speedButtons)
      candidate.setAttribute("aria-pressed", String(candidate === button));
  });
lightButton.addEventListener("click", () => requestMove("light"));
element<HTMLButtonElement>("heavy-attack").addEventListener("click", () =>
  requestMove("heavy"),
);
pauseButton.addEventListener("click", () => setPaused(!paused));
element<HTMLButtonElement>("step").addEventListener("click", () => {
  if (!ready) return;
  setPaused(true);
  advance(FRAME);
  render();
});
rangeButton.addEventListener("click", () => {
  showRange = !showRange;
  rangeButton.setAttribute("aria-pressed", String(showRange));
});
element<HTMLButtonElement>("reset").addEventListener("click", reset);

for (const button of directionButtons) {
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, Number(button.dataset.direction));
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(event, (event) => {
      pointers.delete((event as PointerEvent).pointerId);
    });
  }
}
window.addEventListener("keydown", (event) => {
  if (!ready || event.altKey || event.ctrlKey || event.metaKey) return;
  if (["KeyA", "KeyD", "ArrowLeft", "ArrowRight"].includes(event.code)) {
    event.preventDefault();
    keys.add(event.code);
  } else if (event.code === "KeyF" || event.code === "KeyG") {
    event.preventDefault();
    if (!event.repeat) requestMove(event.code === "KeyF" ? "light" : "heavy");
  } else if (
    [
      "Digit1",
      "Digit2",
      "Digit3",
      "Digit4",
      "Numpad1",
      "Numpad2",
      "Numpad3",
      "Numpad4",
    ].includes(event.code)
  ) {
    event.preventDefault();
    if (!event.repeat)
      requestMove(weaponMoves()[Number(event.code.slice(-1)) - 1]);
  } else if (event.code === "Space" && event.target === document.body) {
    event.preventDefault();
    if (!event.repeat) setPaused(!paused);
  }
});
window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});
window.addEventListener("blur", () => {
  keys.clear();
  pointers.clear();
});

let last = 0;
let accumulated = 0;
function frame(now: number) {
  const dt = last ? Math.min(50, now - last) : 0;
  last = now;
  if (!paused) {
    accumulated += dt * speed;
    while (accumulated >= FRAME) {
      advance(FRAME);
      accumulated -= FRAME;
    }
  }
  render();
  requestAnimationFrame(frame);
}

loadArt()
  .then(() => {
    selectWeapon("blade");
    document.title = "斩夜行 · 招式演武场";
    ready = true;
    loading.hidden = true;
    scoreMode("combat");
    requestAnimationFrame(frame);
  })
  .catch((error) => {
    console.error("招式演武场素材加载失败", error);
    setStatus("素材加载失败");
    loading.textContent = "演武场素材未能加载，请检查资源文件并刷新。";
  });

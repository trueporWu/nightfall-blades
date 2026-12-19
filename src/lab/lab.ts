import "./lab.css";
import atlas from "../atlas.json";
import fistAtlas from "./fist-atlas.json";
import { bladeSound, sound, scoreMode, unlock } from "../sound";
import {
  moves,
  samplePose,
  sampleOffset,
  resolveHit,
  drawTrajectory,
  drawImpact,
  drawHitRange,
  type MoveDefinition,
  type Strike,
  type Weapon,
  type Point,
} from "./attack";

const W = 960;
const H = 540;
const GROUND = 444;
const TARGET_RADIUS = 27;
const FRAME = 1000 / 60;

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

const sheets = ["cast", "motion", "reaction", "cuts"] as const;
const originalArt = {} as Record<
  (typeof sheets)[number] | "moon",
  HTMLImageElement
>;
let fistArt: HTMLImageElement;
const swordPoses: Record<string, number> = {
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
  spin: 11,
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
const pivots = [
  0.64, 0.62, 0.45, 0.64, 0.61, 0.57, 0.62, 0.6, 0.54, 0.52, 0.64, 0.49, 0.53,
];
const fistPivots = [0.47, 0.54, 0.51, 0.45, 0.45, 0.43, 0.47, 0.47];

async function image(path: string) {
  const img = new Image();
  img.src = `${import.meta.env.BASE_URL}${path}`;
  await img.decode();
  return img;
}

async function loadArt() {
  await Promise.all([
    ...(["moon", ...sheets] as const).map(async (key) => {
      originalArt[key] = await image(`art/${key}.png`);
    }),
    image("art/lab/fist.png").then((img) => {
      fistArt = img;
    }),
  ]);
}

function originalSprite(
  type: number,
  id: number,
  position: Point,
  height: number,
  dir: number,
  flash = false,
) {
  const [sx, sy, sw, sh] = atlas[type][id];
  const scale = (height / atlas[type][0][3]) * (id === 5 ? 1.18 : 1);
  const sheet =
    id < 3 ? "cast" : id < 7 ? "motion" : id < 10 ? "reaction" : "cuts";
  c.save();
  c.translate(Math.round(position.x), Math.round(position.y));
  c.scale(dir, 1);
  if (flash) c.filter = "brightness(1.9) saturate(0.65)";
  c.drawImage(
    originalArt[sheet],
    sx,
    sy,
    sw,
    sh,
    Math.round(-sw * scale * pivots[id]),
    -Math.round(sh * scale),
    Math.round(sw * scale),
    Math.round(sh * scale),
  );
  c.restore();
}

function fistSprite(pose: string, position: Point, dir: number) {
  const id = fistPoses[pose] ?? 0;
  const [sx, sy, sw, sh] = fistAtlas[id];
  const scale = 119 / fistAtlas[0][3];
  c.save();
  c.translate(Math.round(position.x), Math.round(position.y));
  c.scale(dir, 1);
  c.drawImage(
    fistArt,
    sx,
    sy,
    sw,
    sh,
    Math.round(-sw * scale * fistPivots[id]),
    -Math.round(sh * scale),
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
  executed: Set<number>;
  sounded: Set<number>;
}

interface VisualStrike {
  strike: Strike;
  age: number;
  actor: Point;
  dir: number;
  target?: Point;
}

interface Recoil {
  from: number;
  to: number;
  height: number;
  age: number;
  duration: number;
}

interface FloatLabel {
  x: number;
  y: number;
  age: number;
  text: string;
  hit: boolean;
}

const hero: Point = { x: 399, y: GROUND };
const target = {
  x: 519,
  y: GROUND,
  hp: 100,
  hurt: 0,
  dead: 0,
  lift: 0,
  dir: -1,
  recoil: null as Recoil | null,
};
let weapon: Weapon = "sword";
let facing = 1;
let active: ActiveMove | null = null;
let selected: MoveDefinition;
let queued: MoveDefinition | null = null;
let effects: VisualStrike[] = [];
let labels: FloatLabel[] = [];
let running = false;
let ready = false;
let paused = false;
let speed = 1;
let showRange = false;
let freeze = 0;
let totalDamage = 0;
let hits = 0;
let simulationTime = 0;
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
  target.x = 519;
  target.hp = 100;
  target.dead = target.hurt = target.lift = 0;
  target.recoil = null;
  target.dir = -1;
}

function reset() {
  hero.x = 399;
  hero.y = GROUND;
  facing = 1;
  active = queued = null;
  freeze = 0;
  effects = [];
  labels = [];
  totalDamage = hits = 0;
  running = false;
  keys.clear();
  pointers.clear();
  resetTarget();
  setStatus("待命 · 靠近影卫，选择招式");
}

function timelineFor(move: MoveDefinition) {
  timelineTrack
    .querySelectorAll(".strike-marker")
    .forEach((marker) => marker.remove());
  for (const strike of move.strikes) {
    const marker = document.createElement("span");
    marker.className = "strike-marker";
    marker.style.left = `${(strike.at / move.duration) * 100}%`;
    marker.title = `命中判定 ${strike.at}ms`;
    timelineTrack.append(marker);
  }
}

function selectWeapon(next: Weapon) {
  if (next === weapon && selected) return;
  weapon = next;
  reset();
  element<HTMLSpanElement>("hero-name").textContent =
    next === "sword" ? "剑术 · 赤焰" : "拳术 · 武者";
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
    label.textContent = move.label;
    const detail = document.createElement("span");
    detail.className = "move-detail";
    detail.textContent = `${move.strikes.map((s) => s.damage).join("＋")} 伤害 · ${move.duration}ms`;
    button.append(key, label, detail);
    button.addEventListener("click", () => requestMove(move));
    movePanel.append(button);
  });
}

function beginMove(move: MoveDefinition) {
  selected = move;
  active = {
    move,
    origin: { ...hero },
    dir: facing,
    age: 0,
    executed: new Set(),
    sounded: new Set(),
  };
  running = false;
  timelineFor(move);
  setStatus(`${move.label} · 起手`);
}

function requestMove(move: MoveDefinition) {
  if (!ready || move.weapon !== weapon) return;
  unlock();
  if (active) {
    queued = move;
    return;
  }
  beginMove(move);
}

function contact(run: ActiveMove, strike: Strike) {
  const actor = attackPosition(run, strike.at);
  const center = targetCenter();
  const effect: VisualStrike = { strike, age: 0, actor, dir: run.dir };
  const isHit =
    target.hp > 0 && resolveHit(strike, actor, run.dir, center, TARGET_RADIUS);
  const index = weaponMoves().indexOf(run.move);
  if (weapon === "sword") {
    if (isHit) bladeSound("hit", 0, index, center.x, true);
  } else if (isHit) sound("hurt", center.x);
  if (isHit) {
    effect.target = center;
    const damage = Math.min(target.hp, strike.damage);
    target.hp -= damage;
    totalDamage += damage;
    hits++;
    target.hurt = 260;
    target.dead = target.hp === 0 ? 1300 : 0;
    target.dir = -run.dir;
    target.recoil = {
      from: target.x,
      to: clampX(target.x + strike.knockback.x * run.dir),
      height: Math.max(0, -strike.knockback.y),
      age: 0,
      duration: 310,
    };
    setStatus(`${run.move.label} · 命中 −${damage}`, "hit");
    labels.push({
      x: center.x,
      y: center.y - 31,
      age: 0,
      text: `−${damage}`,
      hit: true,
    });
    freeze = Math.max(freeze, strike.hitstop);
  } else {
    setStatus(`${run.move.label} · 挥空`, "miss");
    labels.push({
      x: actor.x + run.dir * 80,
      y: actor.y - 127,
      age: 0,
      text: "挥空",
      hit: false,
    });
  }
  effects.push(effect);
}

function moveInput() {
  const values = [...pointers.values()];
  const left = keys.has("KeyA") || keys.has("ArrowLeft") || values.includes(-1);
  const right =
    keys.has("KeyD") || keys.has("ArrowRight") || values.includes(1);
  return Number(right) - Number(left);
}

function advance(dt: number) {
  simulationTime += dt;
  labels = labels.filter((label) => (label.age += dt) < 730);
  if (freeze > 0) {
    freeze = Math.max(0, freeze - dt);
    return;
  }
  effects = effects.filter(
    (effect) =>
      (effect.age += dt) <=
      Math.max(effect.strike.effect.duration, effect.target ? 250 : 0),
  );
  if (target.recoil) {
    const r = target.recoil;
    r.age = Math.min(r.duration, r.age + dt);
    const p = r.age / r.duration;
    target.x = r.from + (r.to - r.from) * (1 - (1 - p) ** 2);
    target.lift = r.height * Math.sin(Math.PI * p);
    if (p === 1) target.recoil = null;
  }
  target.hurt = Math.max(0, target.hurt - dt);
  if (target.dead > 0) {
    target.dead -= dt;
    if (target.dead <= 0) resetTarget();
  }
  if (active) {
    const run = active;
    const end = Math.min(run.move.duration, run.age + dt);
    for (const [index, strike] of run.move.strikes.entries()) {
      if (!run.sounded.has(index) && Math.max(0, strike.at - 60) <= end) {
        run.sounded.add(index);
        const actor = attackPosition(run, Math.max(0, strike.at - 60));
        if (weapon === "sword")
          bladeSound("swing", 0, weaponMoves().indexOf(run.move), actor.x);
        else sound("dash", actor.x);
      }
      if (!run.executed.has(index) && strike.at <= end) {
        run.executed.add(index);
        contact(run, strike);
        if (freeze) {
          run.age = strike.at;
          return;
        }
      }
    }
    run.age = end;
    if (end >= run.move.duration) {
      hero.x = attackPosition(run, run.move.duration).x;
      active = null;
      if (queued) {
        const next = queued;
        queued = null;
        beginMove(next);
      }
    }
  } else {
    const dir = moveInput();
    if (dir) {
      facing = dir;
      hero.x = clampX(hero.x + dir * dt * 0.21);
    }
    running = Boolean(dir);
  }
}

function shadow(position: Point, alpha = 1) {
  c.save();
  c.globalAlpha = alpha * 0.54;
  c.fillStyle = "#0c0c10";
  c.beginPath();
  c.ellipse(Math.round(position.x), GROUND + 1, 27, 5.5, 0, 0, 2 * Math.PI);
  c.fill();
  c.restore();
}

function drawScene() {
  c.imageSmoothingEnabled = false;
  c.drawImage(originalArt.moon, 0, 0, W, H);
  c.fillStyle = "#06122917";
  c.fillRect(0, 0, W, H);
  const time = simulationTime / 1000;
  for (let i = 0; i < 20; i++) {
    const x = 480 + 455 * Math.sin(i * 78 + time * 0.036);
    const y = 296 + 64 * Math.cos(i * 817 + time * 0.31);
    c.globalAlpha = 0.33 + 0.29 * Math.sin(time * 2.2 + i);
    c.fillStyle = "#e5f5a0";
    c.fillRect(x | 0, y | 0, 2, 2);
  }
  c.globalAlpha = 1;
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

function render() {
  drawScene();
  const actor = active ? attackPosition(active, active.age) : hero;
  const enemy = { x: target.x, y: target.y - target.lift };
  shadow(actor);
  shadow(enemy, target.lift ? 0.6 : 1);
  if (weapon === "sword") {
    const pose = active
      ? samplePose(active.move, active.age)
      : running
        ? "run"
        : "idle";
    const id =
      running && !active
        ? [1, 3, 4, 3][Math.floor(simulationTime / 83) % 4]
        : (swordPoses[pose] ?? 0);
    originalSprite(0, id, actor, 119, facing);
  } else {
    const pose = active
      ? samplePose(active.move, active.age)
      : running
        ? "run"
        : "idle";
    fistSprite(pose, actor, facing);
  }
  const enemyPose =
    target.lift > 2 ? 8 : target.hp === 0 ? 9 : target.hurt > 0 ? 7 : 0;
  originalSprite(2, enemyPose, enemy, 119, target.dir, target.hurt > 205);
  if (showRange && selected) {
    const run = active ?? {
      move: selected,
      age: 0,
      origin: hero,
      dir: facing,
      executed: new Set<number>(),
      sounded: new Set<number>(),
    };
    for (const strike of run.move.strikes)
      drawHitRange(c, strike, attackPosition(run, strike.at), run.dir);
    drawTargetRange();
  }
  for (const effect of effects) {
    if (effect.age <= effect.strike.effect.duration)
      drawTrajectory(c, effect.strike, effect.age, effect.actor, effect.dir);
    if (effect.target && effect.age <= 250)
      drawImpact(c, effect.strike, effect.age, effect.target, effect.dir);
  }
  for (const label of labels) {
    c.save();
    c.globalAlpha = Math.min(1, (730 - label.age) / 180);
    const y = label.y - label.age * 0.052;
    c.font = label.hit ? "bold 28px sans-serif" : "bold 17px sans-serif";
    c.textAlign = "center";
    c.lineWidth = 4;
    c.strokeStyle = "#130c13";
    c.fillStyle = label.hit ? "#ffd899" : "#b5c6d3";
    c.strokeText(label.text, label.x, y);
    c.fillText(label.text, label.x, y);
    c.restore();
  }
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
    ? `${Math.round(active.age)} / ${active.move.duration}ms${freeze ? " · 命中停顿" : ""}`
    : `${selected?.duration ?? 0}ms · 待命`;
  progress.style.width = `${active ? (active.age / active.move.duration) * 100 : 0}%`;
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
    selectWeapon("sword");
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

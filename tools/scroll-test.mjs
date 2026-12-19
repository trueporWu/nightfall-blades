import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { drawHero } from "../src/scroll/hero.ts";
import {
  route,
  location,
  sectionAt,
  galleryMap,
  silkStop,
  styles,
  elevation,
} from "../src/scroll/route.ts";
import { Game, GROUND, DEPTH_LIMIT, warningReach } from "../src/scroll/game.ts";
import { moves } from "../src/lab/attack.ts";

const dt = 1 / 60;
assert.deepEqual(styles, ["blade", "sword", "fist"]);

// Slider and battle must round-trip in landscape and portrait, without
// a skipped interval or an unreachable end at either side of the scroll.
assert.equal(silkStop(0), 1);
assert.equal(silkStop(route.length), 0);
for (const visible of [0.05, 0.14, 0.2249]) {
  const { toCamera, toSlider } = galleryMap(visible);
  let prev = -1;
  for (let k = 0; k <= 10000; k++) {
    const u = k / 10000;
    const t = toCamera(u);
    assert.ok(t > prev && Math.abs(toSlider(t) - u) < 1e-10);
    prev = t;
  }
  for (let i = 0; i < route.length; i++) {
    const from = toSlider(location(i, 0));
    const to = toSlider(location(i, 1));
    assert.ok(from > to);
    assert.equal(sectionAt(toCamera((from + to) / 2)), i);
    if (i)
      assert.ok(
        Math.abs((1 - visible) * from + visible / 2 - silkStop(i)) < 1e-9,
      );
  }
}

const asset = (name) =>
  readFileSync(new URL("../src/scroll/" + name, import.meta.url));
const json = (name) => JSON.parse(asset(name));

// Decode the pixels, not just the file header. Check every sprite rectangle
// independently so that a missing pose cannot hide in a valid PNG sheet.
async function checkTexture(file, cells) {
  const img = sharp(asset(file));
  const { width, height } = await img.metadata();
  if (!cells) img.resize(64, 36, { fit: "fill" });
  const { data, info } = await img
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(info.channels, 4, file + " expected RGBA");
  const frames = cells ?? [[0, 0, info.width, info.height]];
  assert.ok(frames.length, file);
  for (const [i, cell] of frames.entries()) {
    const label = file + " frame " + i;
    assert.ok(
      Array.isArray(cell) && cell.every(Number.isFinite),
      label + " coordinates",
    );
    const [x, y, w, h, px, py, gx, gy] = cell;
    assert.ok(
      [x, y, w, h].every(Number.isInteger) &&
        x >= 0 &&
        y >= 0 &&
        w > 0 &&
        h > 0 &&
        x + w <= info.width &&
        y + h <= info.height,
      label + " crop",
    );
    if (file.startsWith("foes/")) {
      assert.ok(
        px >= 0 && px <= w && py >= 0 && py <= h,
        label + " local foot pivot",
      );
    } else if (cells && file.startsWith("hero/")) {
      // Hero pivots use absolute coordinates. A stride's foot anchor can
      // sit below the visible shoe when both feet leave the ground.
      assert.ok(
        px >= x && px <= x + w && py >= y && py <= height,
        label + " foot pivot",
      );
      assert.ok(
        gx >= x && gx < x + w && gy >= y && gy < y + h,
        label + " weapon grip",
      );
    }
    let first,
      varied = false;
    for (let row = y; row < y + h && !varied; row++) {
      for (
        let p = (row * info.width + x) * 4, end = p + w * 4;
        p < end;
        p += 4
      ) {
        if (!data[p + 3]) continue;
        const rgb = data.readUIntBE(p, 3);
        first ??= rgb;
        if (rgb !== first) {
          varied = true;
          break;
        }
      }
    }
    assert.ok(varied, label + " is blank or flat");
  }
  return { width, height, sample: data };
}

// The gallery maps one uninterrupted right-to-left route. Street artwork
// has its own scrollable panorama per stage, not ten crops of the scan.
assert.equal(route.length, 10);
assert.equal(new Set(route.map((r) => r.boss)).size, route.length);
let boundary = 1;
const samples = [];
for (const [i, stage] of route.entries()) {
  assert.ok(stage.place && stage.boss && stage.clue);
  const start = location(i, 0),
    end = location(i, 1);
  assert.ok(
    Math.abs(start - boundary) < 1e-9 && end >= 0 && end < start,
    stage.place,
  );
  assert.equal(sectionAt(start, i), i);
  assert.equal(sectionAt(end, i), i);
  let prev = start;
  for (const t of [0.25, 0.5, 0.75]) {
    const position = location(i, t);
    assert.ok(position > end && position < prev, stage.place);
    assert.equal(sectionAt(position), i);
    prev = position;
  }
  boundary = end;
  const { width, height, sample } = await checkTexture("views/" + i + ".webp");
  assert.ok(
    width > (height * 16) / 9,
    stage.place + " needs room for camera movement",
  );
  assert.ok(
    !samples.some((prev) => prev.equals(sample)),
    stage.place + " reuses another panorama",
  );
  samples.push(sample);
}
assert.ok(Math.abs(boundary) < 1e-9);
const scan = await checkTexture("river.webp");
assert.ok(
  Math.abs(scan.width / scan.height - 38414 / 1800) < 0.03,
  "full Song scroll proportions",
);
await checkTexture("dusk.png");
await checkTexture(
  "riverside.png",
  Array.from({ length: 6 }, (_, i) => [
    (i % 3) * 512,
    Math.floor(i / 3) * 512,
    512,
    512,
  ]),
);
const town = json("town/tiles.json");
for (const [name, count] of [
  ["shops", 6],
  ["folk", 10],
]) {
  assert.ok(town[name].length >= count);
  await checkTexture("town/" + name + ".png", town[name]);
}
const { scarf, stride } = json("hero/poses.json");
assert.ok(scarf.height > 0 && stride.height > 0 && stride.run.length === 6);
const stances = [
  "dash",
  "guard",
  "rise",
  "fall",
  "hurt",
  "wind",
  "straight",
  "hook",
  "palm",
  "low",
  "lift",
  "high",
  "chop",
];
await checkTexture(
  "hero/scarf.png",
  stances.map((k) => scarf[k]),
);
await checkTexture("hero/stride.png", stride.run);
await checkTexture("hero/fallen.png");
const spans = [];
for (const i of route.keys()) {
  const sheet = json("foes/" + i + ".json");
  assert.ok(sheet.height > 0);
  assert.equal(sheet.cells.length, 12);
  await checkTexture("foes/" + i + ".png", sheet.cells);
  const [, , width, , pivot] = sheet.cells[9];
  spans.push((width - pivot) / sheet.height);
}

function advance(game, frames, input = {}) {
  const events = [];
  for (let i = 0; i < frames; i++) {
    game.step(dt, input);
    events.push(...game.events);
  }
  return events;
}

// A player using only the public input API. Engage at the appropriate
// weapon's reach; jump over roadblocks and evade telegraphed boss attacks.
function controls(g) {
  const h = g.hero;
  const gap = (f) => Math.abs(f.x - h.x);
  const target = g.foes.filter((f) => f.hp).sort((a, b) => gap(a) - gap(b))[0];
  const axis = g.locked && target ? Math.sign(target.x - h.x) : -1;
  const light =
    g.locked && target && gap(target) < (h.weapon === "fist" ? 87 : 149);
  const danger =
    g.locked &&
    target?.boss &&
    target.pose === "wind" &&
    target.phase > 0.66 &&
    gap(target) < 182;
  const hurdle =
    !g.locked &&
    g.barriers.some((b) => h.x > b.x + b.w && h.x - b.x - b.w < 90);
  const jump = h.grounded && (hurdle || (danger && gap(target) > 95));
  const heavy = target?.tactic === "guard" && light;
  const melee =
    !target?.boss &&
    target?.pose === "wind" &&
    target.phase > 0.68 &&
    gap(target) < 145 &&
    h.grounded &&
    !heavy;
  return {
    axis,
    jump,
    light: light && !heavy,
    heavy,
    dodge: (danger || melee) && !jump && !h.cooldown,
  };
}

assert.throws(() => new Game(10, "sword"), RangeError);
for (const style of styles) {
  // All twelve attack events must come from the lab definitions, with no
  // damage at long distance and no ground cracks from an airborne sword.
  const g = new Game(0, style);
  const sequence = advance(g, 45, { light: true });
  const expected = moves.filter((m) => m.weapon === style && m.index < 3);
  for (const type of ["swing", "strike"]) {
    assert.deepEqual(
      sequence.filter((e) => e.type === type).map((e) => e.move),
      expected,
    );
  }
  assert.equal(
    sequence.some((e) => e.type === "hit"),
    false,
  );
  for (const jump of [true, false]) {
    const game = new Game(0, style);
    const start = game.hero.x;
    game.step(dt, { heavy: true, axis: 1, jump });
    const events = advance(game, 13);
    const strike = events.find((e) => e.type === "strike");
    assert.equal(
      strike.move,
      moves.find((m) => m.weapon === style && m.index === 3),
    );
    assert.equal(strike.dir, 1);
    assert.equal(strike.y < GROUND, jump);
    assert.equal(
      events.some((e) => e.type === "crack"),
      !jump && style === "sword",
    );
    if (!jump)
      assert.ok(
        Math.abs(strike.x - start - strike.move.swing.cut.step) < 0.001,
      );
  }
}

{
  const g = new Game(0);
  advance(g, 180);
  assert.ok(
    !g.locked && g.hero.hp === 100,
    "opening view waits for the player",
  );
  g.step(dt, { light: true });
  g.step(dt, { weapon: "sword" });
  assert.equal(g.hero.weapon, "blade", "do not swap the atlas during a cut");
  advance(g, 15);
  assert.equal(g.hero.weapon, "sword");
  g.step(dt, { weapon: "fist", heavy: true });
  assert.equal(g.hero.attack.move.weapon, "fist");
  g.step(dt, { jump: true });
  assert.ok(g.hero.vy < 0 && g.hero.attack);
  advance(g, 8);
  g.step(dt, { jump: true });
  assert.ok(!g.events.some((e) => e.type === "jump"), "no repeated air jumps");
  advance(g, 48);
  assert.equal(g.hero.y, GROUND);
}

{
  const g = new Game(0);
  const h = g.hero;
  advance(g, 24, { axis: -1 });
  for (let i = 0; i < 240 && h.hp === 100; i++) g.step(dt);
  assert.ok(h.hp < 100 && h.invuln > 0);
  for (let i = 0; i < 240 && !g.wave; i++) g.step(dt, controls(g));
  assert.equal(g.wave, 1);
  const hp = h.hp;
  const p = g.platforms[0];
  const item = g.pickups[0];
  for (let i = 0; i < 65; i++) {
    const axis = Math.abs(item.x - h.x) > 4 ? Math.sign(item.x - h.x) : 0;
    g.step(dt, { axis, jump: i === 0 });
  }
  assert.ok(h.grounded && h.y === p.y, "land on the awning from below");
  assert.ok(!g.pickups.includes(item) && h.hp === Math.min(100, hp + 30));
  advance(g, 48, { axis: 1 });
  assert.equal(h.y, GROUND);
}

{
  const g = new Game(1);
  advance(g, 47, { axis: -1 });
  for (const [i, distance] of [44, 35].entries()) {
    g.step(dt, { axis: -1, jump: true });
    advance(g, distance - 1, { axis: -1 });
    advance(g, 28);
    assert.ok(g.hero.grounded && g.hero.y === g.platforms[i].y);
  }
  g.step(dt, { jump: true });
  for (let i = 0; i < 60; i++) {
    g.step(dt);
    assert.ok(g.hero.y >= 158, "raised blade still fits the viewport");
  }
}

{
  const g = new Game(2);
  const h = g.hero;
  for (let i = 0; i < 500 && !g.wave; i++) g.step(dt, controls(g));
  const b = g.barriers[0];
  advance(g, 150, { axis: -1 });
  g.step(dt, { axis: -1, dodge: true });
  advance(g, 60, { axis: -1, heavy: true });
  assert.ok(
    !g.locked && h.x > b.x + b.w,
    "no walking, dashing or swinging through a barrier",
  );
  advance(g, 30);
  for (const axis of [-1, 1]) {
    for (let i = 0; i < 56; i++)
      g.step(dt, { axis: i < 35 ? axis : 0, jump: i === 0 });
    assert.ok(axis === -1 ? h.x < b.x : h.x > b.x + b.w);
    assert.ok(!g.locked && h.y === GROUND);
    advance(g, 24, { axis: -axis });
    assert.ok(axis === -1 ? h.x < b.x : h.x > b.x + b.w);
  }
  advance(g, 300, { axis: 1 });
  assert.equal(
    g.camera,
    g.width - 960,
    "unlocked retreat can revisit earlier ground",
  );
  assert.equal(g.wave, 1);
}

{
  const g = new Game(0);
  advance(g, 28, { axis: -1 });
  const cam = g.camera;
  advance(g, 180, { axis: 1 });
  assert.equal(
    g.camera,
    cam,
    "cannot evade an encounter by retreating off-screen",
  );
  advance(g, 2700);
  assert.equal(g.status, "lost");
  assert.equal(g.hero.hp, 0);
  const time = g.time;
  g.step(dt, { axis: -1, jump: true });
  assert.equal(g.time, time);
  assert.deepEqual(g.events, []);
}

// The opening swordsman learns from actual hits. Two equally fast
// openings differ only in the third input: a heavy breaks his guard.
for (const punish of [false, true]) {
  const g = new Game(0),
    enemy = g.foes[0];
  let guard,
    block,
    riposte,
    broken = false;
  for (let i = 0; i < 200 && enemy.hp; i++) {
    const hp = enemy.hp;
    const light = Math.abs(g.hero.x - enemy.x) < 146;
    const heavy = punish && enemy.tactic === "guard";
    g.step(dt, { axis: -1, light, heavy });
    if (enemy.tactic === "guard") guard ??= g.time;
    for (const e of g.events) {
      if (e.type === "block") {
        assert.equal(enemy.hp, hp);
        assert.equal(enemy.pose, "wind");
        assert.equal(enemy.tactic, "counter");
        block ??= g.time;
      }
      if (e.type === "enemy" && enemy.tactic === "counter") riposte = g.time;
      if (e.type === "hit" && e.move.index === 3 && guard) broken = true;
    }
  }
  assert.ok(guard && !enemy.hp, "guard must eventually reopen");
  if (punish) assert.ok(broken && !block && !riposte && g.hero.hp === 100);
  else
    assert.ok(
      block - guard > 0.2 && riposte - block >= 0.35 && g.hero.hp < 100,
    );
}

{
  // The second fighter actually crosses the player and lands behind them.
  // The two distinct strikes should be staggered, even from opposite sides.
  const g = new Game(1);
  advance(g, 24, { axis: -1 });
  let leap = false,
    surround = false;
  const contact = [];
  for (let i = 0; i < 190; i++) {
    g.step(dt);
    const [front, back] = g.foes;
    if (back.airborne && back.tactic === "flank" && back.y < GROUND - 125)
      leap = true;
    if (!back.airborne && back.x > g.hero.x && front.x < g.hero.x)
      surround = true;
    for (const e of g.events)
      if (e.type === "enemy") contact.push([g.time, e.dir]);
  }
  assert.ok(leap && surround);
  assert.equal(contact.length, 2);
  assert.ok(
    contact[1][0] - contact[0][0] >= 0.45 && contact[0][1] === -contact[1][1],
  );
}

{
  const g = new Game(0);
  advance(g, 47, { axis: -1 });
  let chase = false,
    attack = false,
    returnToGround = false;
  for (let frame = 0; frame < 230; frame++) {
    g.step(dt, { axis: frame < 44 ? -1 : 0, jump: frame === 0 });
    const f = g.foes[0];
    if (f.tactic === "climb" && f.airborne) chase = true;
    if (
      chase &&
      f.y === g.platforms[0].y &&
      g.events.some((e) => e.type === "hurt")
    )
      attack = true;
    if (attack && !f.airborne && f.y === GROUND) returnToGround = true;
  }
  assert.ok(
    chase && attack && returnToGround,
    "pursue a platform camper and follow them back down",
  );
}

for (const level of [2, 5]) {
  const g = new Game(level);
  const archer = g.foes[0];
  let start,
    end,
    firedAgain = false;
  for (let i = 0; i < 225; i++) {
    g.step(dt, { axis: i < 63 ? -1 : 0, jump: i === 34 });
    if (archer.tactic === "kite" && archer.airborne) start ??= archer.x;
    if (start && !archer.airborne) end ??= archer.x;
    if (
      end &&
      g.events.some((e) => e.type === "enemy" && e.kind === archer.kind)
    )
      firedAgain = true;
  }
  assert.ok(
    start - end > 120 && firedAgain,
    "create firing distance, then resume attacking",
  );
}

// Compare the very same incoming blow on the centre line and both
// shoulders of the road. A fighter may reacquire the player only *after*
// the committed attack. A fired arrow/fan retains its original lane.
for (const level of [0, 2, 5]) {
  for (const direction of [-1, 0, 1]) {
    const g = new Game(level);
    const enemy = g.foes[0];
    advance(g, 24, { axis: -1 });
    for (let i = 0; i < 130 && enemy.pose !== "wind"; i++) g.step(dt);
    assert.equal(enemy.pose, "wind");
    assert.equal(enemy.aim.depth, 0);
    let crossed = false;
    for (let i = 0; i < (level === 0 ? 45 : 105); i++) {
      g.step(dt, { depth: direction });
      for (const s of g.shots) {
        if (Math.abs(s.x - g.hero.x) < 36 && Math.abs(s.depth) < 5)
          crossed = true;
        if (s.kind === enemy.kind && s.age <= dt) {
          const [dx, dy] = s.kind === 2 ? [0.36, 0.66] : [0.5, 0.7];
          assert.ok(
            Math.abs(s.x - s.vx * s.age - enemy.x - enemy.dir * 108 * dx) <
              0.01,
          );
          assert.ok(Math.abs(s.y - s.vy * s.age - enemy.y + 108 * dy) < 0.01);
        }
      }
    }
    assert.equal(g.hero.depth, direction * DEPTH_LIMIT);
    assert.equal(
      g.hero.hp === 100,
      direction !== 0,
      "sidestep a committed strike",
    );
    if (direction) {
      if (level !== 0) assert.ok(crossed);
      advance(g, 115);
      assert.ok(g.hero.hp < 100, "enemies reacquire the new lane");
    }
  }
}

for (const style of styles)
  for (const depth of [-1, 0, 1]) {
    const g = new Game(0, style),
      f = g.foes[0];
    advance(g, 24, { axis: -1 });
    for (let i = 0; i < 130 && f.pose !== "wind"; i++) g.step(dt);
    advance(g, 15, { depth });
    g.step(dt, { light: true });
    const events = advance(g, 6);
    assert.ok(Math.abs(g.hero.x - f.x) < 76);
    assert.equal(
      events.some((e) => e.type === "hit"),
      depth === 0,
      "an off-lane strike cannot hit",
    );
  }

{
  const g = new Game(0);
  advance(g, 47, { axis: -1, depth: 1 });
  g.step(dt, { axis: -1, jump: true });
  assert.equal(g.hero.depth, DEPTH_LIMIT);
  advance(g, 43, { axis: -1 });
  assert.ok(g.hero.grounded && g.hero.y === g.platforms[0].y);
  assert.equal(g.hero.depth, 0);
  advance(g, 8, { depth: 1 });
  assert.equal(g.hero.depth, 0, "a deck is a shared landing plane");
}

// Play to the centre of the arched span, then spring from both the
// obstacle at the crown and the high awning beside it. Record actual
// unarmed draw geometry without requiring a DOM or a browser.
{
  const g = new Game(4);
  const h = g.hero,
    crest = g.width / 2;
  const rise = elevation(g, crest);
  assert.ok(rise < 0 && elevation(g, 0) > rise && elevation(g, g.width) > rise);
  const toward = (x) => (Math.abs(x - h.x) < 4 ? 0 : Math.sign(x - h.x));
  for (let frame = 0; frame < 2400; frame++) {
    const input = controls(g);
    if (!g.locked && Math.abs(h.x - crest) < 170) input.axis = toward(crest);
    g.step(dt, input);
    if (!toward(crest) && h.grounded) break;
  }
  assert.ok(
    h.grounded && !toward(crest) && Math.abs(elevation(g, h.x) - rise) < 2,
    "reach the crest",
  );
  const canopy = g.platforms.find(
    (p) => p.x <= crest + 80 && p.x + p.w >= crest - 80,
  );
  assert.ok(canopy, "expected a reachable awning at the crown");
  const roofX = Math.max(
    canopy.x + 16,
    Math.min(crest, canopy.x + canopy.w - 16),
  );
  for (const target of [crest, roofX, roofX]) {
    let airborne = false;
    for (let frame = 0; frame < 90; frame++) {
      g.step(dt, { axis: toward(target), depth: -1, jump: frame === 0 });
      if (h.grounded) break;
      airborne = true;
      const y = h.y + h.depth + elevation(g, h.x);
      let centre;
      drawHero(
        {
          save() {},
          restore() {},
          translate() {},
          scale() {},
          drawImage(_img, _sx, _sy, _sw, _sh, _dx, dy, _dw, height) {
            centre = y + dy + height / 2;
          },
        },
        "fist",
        0,
        0,
        1,
        h.vy < 0 ? "rise" : "fall",
        g.time,
      );
      assert.ok(
        centre >= 0 && centre < 540,
        "jumping body must stay in the bridge viewport",
      );
    }
    assert.ok(airborne && h.grounded);
    if (target === roofX) assert.equal(h.y, canopy.y, "return to awning");
  }
}
console.log(
  "Verified ten contiguous scroll intervals, distinct panoramas, sprite crops and bridge jump clearance.",
);

const bosses = new Set();
const shotTypes = new Set();
const actions = new Set();
const scenarios = [30, 60, 90, 120, 144].map((fps) => ({
  fps,
  depth: undefined,
}));
scenarios.push({ fps: 60, depth: 1 }, { fps: 60, depth: -1 });
for (const { fps, depth } of scenarios) {
  for (const style of styles) {
    for (let level = 0; level < 10; level++) {
      const g = new Game(level, style);
      assert.equal(
        g.barriers.length,
        [2, 4, 6, 8, 9].includes(level) ? g.waves - 1 : 0,
      );
      const defeated = new Set();
      let clears = 0,
        duels = 0,
        phaseChanges = 0;
      for (let frame = 0; frame < fps * 60 && g.status === "play"; frame++) {
        const prior = g.camera;
        const locked = g.locked;
        g.step(1 / fps, { ...controls(g), depth });
        for (const obj of [g.hero, ...g.foes, ...g.shots, ...g.events])
          assert.ok(Math.abs(obj.depth) <= DEPTH_LIMIT);
        if (locked && g.locked) assert.equal(g.camera, prior);
        const screenX = g.hero.x - g.camera;
        assert.ok(screenX >= 41 && screenX <= 919 && g.hero.y <= GROUND);
        for (const f of g.foes) {
          if (g.locked) assert.ok(f.x >= g.camera && f.x <= g.camera + 960);
          assert.ok(f.y >= 150 && f.y <= GROUND + 1e-6);
          if (f.pose === "wind") {
            assert.ok(warningReach(f) >= f.reach);
            assert.ok(f.duration >= 0.22 && f.duration < 1);
          } else assert.equal(warningReach(f), f.reach);
          if (f.kind !== 2 && f.kind !== 5) {
            const tip = spans[f.kind] * (f.boss ? 128 : 108);
            assert.ok(
              Math.abs(f.reach - (tip + 18)) < 1.1,
              "reach follows the visible weapon",
            );
          }
          if (f.boss) assert.equal(f.kind, level);
          if (f.hp === 0) defeated.add(f.id);
        }
        for (const shot of g.shots) shotTypes.add(shot.kind);
        for (const e of g.events) {
          actions.add(e.type);
          if (e.type === "clear") clears++;
          if (e.type === "boss") duels++;
          if (e.type === "rage") {
            phaseChanges++;
            assert.ok(
              e.boss && g.foes[0].angry && g.foes[0].hp <= g.foes[0].maxHp / 2,
            );
          }
          if (e.type === "death" && e.boss) bosses.add(e.kind);
          if (e.type === "hit") assert.ok(e.damage > 0 && g.freeze > 0);
        }
      }
      assert.equal(g.status, "won", `${style} stage ${level + 1} at ${fps} Hz`);
      assert.equal(g.camera, 0);
      assert.equal(g.foes.length + g.shots.length, 0);
      assert.equal(duels, 1);
      assert.equal(phaseChanges, 1);
      assert.equal(clears, g.waves);
      assert.equal(g.kills, defeated.size);
    }
  }
}
assert.equal(bosses.size, 10);
assert.deepEqual(shotTypes, new Set([2, 5]));
for (const type of ["jump", "land", "dodge", "hurt", "hit", "enemy", "clear"])
  assert.ok(actions.has(type), type);
console.log(
  "Scroll campaign passed " +
    scenarios.length * styles.length * 10 +
    " full runs including both road edges, 30/60/90/120/144 Hz, 10 human duels per style, jumps, ledges, barriers, healing, evasion, projectiles, defeat, guard breaks, counters, pincer attacks, pursuit, kiting and second phases.",
);

import assert from "node:assert/strict";
import { createFx, createFrame } from "pixelfx";
import * as heavyCleave from "pixelfx/fx/melee/heavy-cleave";
import * as swordSlash from "pixelfx/fx/melee/sword-slash";
import * as staffWind from "pixelfx/fx/melee/staff-swing";
import { Swing } from "../src/swing.ts";
import {
  moves,
  sampleSwingPose,
  samplePose,
  sampleOffset,
  sampleTrajectory,
  trajectoryPoints,
  resolveHit,
} from "../src/lab/attack.ts";

const actor = { x: 430, y: 390 };
const close = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 0.000001, message);
const weapons = ["blade", "sword", "fist", "staff"];
const bladeFrames = {
  2: "slash",
  5: "overhead",
  10: "anticipation",
  11: "uppercut",
  12: "downslash",
};
const expectedBladeTrails = ["slash", "double", "heavy", "heavy"];
assert.equal(moves.length, 16);
assert.equal(new Set(moves.map((m) => m.id)).size, 16);

for (const weapon of weapons) {
  const profile = moves.filter((m) => m.weapon === weapon);
  assert.equal(profile.length, 4);
  assert.deepEqual(
    profile.map((m) => m.index),
    [0, 1, 2, 3],
  );
  for (const m of profile) {
    const upstream = new Swing(m.index, 1, false);
    close(m.wind, upstream.wind * 1000, `${m.id} original wind`);
    close(m.recovery, upstream.recovery * 1000, `${m.id} original recovery`);
    close(
      m.duration,
      (upstream.wind + upstream.recovery) * 1000,
      `${m.id} original total duration`,
    );
    close(
      m.soundAt,
      upstream.wind * upstream.cut.start * 1000,
      `${m.id} original sound event`,
    );
    assert.equal(
      m.strikes.length,
      1,
      `${m.id}: a single damage event per original cut`,
    );
    const s = m.strikes[0];
    close(s.at, m.wind, `${m.id} hit follows original wind`);
    close(s.hitstop, upstream.cut.stop * 1000, `${m.id} original hitstop`);
    assert.equal(s.launch, m.index >= 2);
    assert.deepEqual(
      s.knockback,
      m.index >= 2 ? { x: 920, y: 475 } : { x: 124, y: 0 },
    );
    assert.equal(s.impulse, [3, 4, 6, 8][m.index]);
    assert.ok(s.damage > 0);
    assert.equal(
      m.comboNext,
      m.index === 3 ? undefined : profile[(m.index + 1) % 3].id,
    );
    if (weapon === "blade") {
      assert.equal(s.damage, m.index >= 2 ? 39 : 19);
      assert.equal(s.effect.trail, expectedBladeTrails[m.index]);
      assert.equal(s.effect.impact, m.index === 3 ? "crit" : "spark");
      assert.equal(s.effect.color, 0);
      assert.deepEqual(s.effect.offset, { x: 0, y: 0 });
    }
    if (weapon === "blade" || weapon === "sword") {
      assert.equal(s.reach, upstream.reach);
      assert.equal(s.backReach, 45);
    }
    if (weapon === "staff") {
      assert.ok(s.reach > upstream.reach && s.reach <= 190);
      assert.equal(s.backReach, 50);
    }

    // Compare every real-time millisecond of the new timeline to fresh, direct upstream samples.
    // Include fractional phase thresholds and both out-of-range boundaries too.
    const ages = [
      ...Array.from({ length: m.duration + 1 }, (_, i) => i),
      -1,
      m.duration + 1,
    ];
    ages.push(
      m.wind * 0.18,
      m.wind * 0.82,
      m.duration - m.recovery * 0.26,
      m.duration - m.recovery * 0.8,
      m.soundAt,
    );
    for (const age of ages) {
      const elapsed = Math.max(0, Math.min(m.duration, age));
      const expected = upstream.pose(
        Math.max(0, (m.wind - elapsed) / 1000),
        Math.max(0, (m.duration - elapsed) / 1000),
      );
      assert.equal(
        sampleSwingPose(m, age),
        expected,
        `${m.id} same pose phase at ${age}`,
      );
      if (!m.groundPoses)
        assert.equal(
          samplePose(m, age),
          m.poseMap[expected],
          `${m.id} semantic atlas mapping`,
        );
      if (weapon === "blade")
        assert.equal(samplePose(m, age), bladeFrames[expected]);
      const offset = sampleOffset(m, age);
      close(
        offset.x,
        upstream.offset(Math.max(0, Math.min(1, age / (upstream.wind * 1000)))),
        `${m.id} original displacement at ${age}`,
      );
      close(offset.y, 0, `${m.id} ordinary ground attack`);
    }
    close(
      sampleOffset(m, m.duration).x,
      upstream.offset(1),
      `${m.id} no synthetic movement during recovery`,
    );

    const right = trajectoryPoints(s, actor, 1),
      left = trajectoryPoints(s, actor, -1);
    assert.equal(right.length, left.length);
    right.forEach((p, i) => {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
      close(p.x + left[i].x, actor.x * 2, `${m.id} trail mirror x`);
      close(p.y, left[i].y, `${m.id} trail mirror y`);
    });
    assert.deepEqual(
      sampleTrajectory(s.trajectory, -1),
      sampleTrajectory(s.trajectory, 0),
    );
    assert.deepEqual(
      sampleTrajectory(s.trajectory, 2),
      sampleTrajectory(s.trajectory, 1),
    );
    for (const dir of [1, -1]) {
      const target = (dx, lift = 0) => ({
        x: actor.x + dx * dir,
        y: actor.y - 60 - lift,
      });
      assert.ok(resolveHit(s, actor, dir, target(0), 27));
      assert.ok(resolveHit(s, actor, dir, target(s.reach / 2), 27));
      assert.ok(resolveHit(s, actor, dir, target(s.reach), 27));
      assert.equal(
        resolveHit(s, actor, dir, target(s.reach + 0.01), 27),
        false,
        "do not extend original reach by target radius",
      );
      assert.ok(resolveHit(s, actor, dir, target(-s.backReach), 27));
      assert.equal(
        resolveHit(s, actor, dir, target(-s.backReach - 0.01), 27),
        false,
      );
      assert.ok(resolveHit(s, actor, dir, target(30, 118), 27));
      assert.equal(resolveHit(s, actor, dir, target(30, 118.01), 27), false);
    }
  }
}

for (let index = 0; index < 4; index++) {
  const corresponding = weapons.map((weapon) =>
    moves.find((m) => m.weapon === weapon && m.index === index),
  );
  assert.ok(
    corresponding[0].strikes[0].reach > corresponding[2].strikes[0].reach,
  );
  for (let age = 0; age <= corresponding[0].duration; age++) {
    const phases = corresponding.map((m) => sampleSwingPose(m, age));
    const offsets = corresponding.map((m) => sampleOffset(m, age));
    assert.ok(phases.every((phase) => phase === phases[0]));
    assert.ok(
      offsets.every(
        (offset) => offset.x === offsets[0].x && offset.y === offsets[0].y,
      ),
    );
  }
}

// Sword-only ground atlas phases follow the reference motion within the
// existing wind/recovery clock. All four still have precisely one contact.
const swordMoves = moves.filter((move) => move.weapon === "sword");
assert.deepEqual(
  swordMoves.map((move) => move.label),
  ["轻击一 · 横斩", "轻击二 · 撩剑式", "轻击三 · 重劈", "重击 · 重剑劈"],
);
const swordSequences = [
  ["heavyCoil", "heavySweep", "heavyEnd"],
  ["risePrep", "riseCut", "riseEnd"],
  ["riseEnd", "returnCut", "returnEnd"],
  ["riseEnd", "returnCut", "returnEnd"],
];
swordMoves.forEach((move, index) => {
  const [prep, cut, finish] = swordSequences[index];
  const finishAt = move.wind + move.recovery * 0.3;
  assert.equal(samplePose(move, 0), prep);
  assert.equal(samplePose(move, move.wind - 0.001), prep);
  assert.equal(samplePose(move, move.strikes[0].at), cut);
  assert.equal(samplePose(move, finishAt - 0.001), cut);
  assert.equal(samplePose(move, finishAt), finish);
  assert.equal(samplePose(move, move.duration), finish);
  const strike = move.strikes[0];
  assert.equal(strike.effect.trail, "slash", "single authored crescent");
  const { radius, slashArc } = strike.effect.options;
  const path = strike.trajectory;
  assert.equal(path.kind, "arc");
  close(radius * 2, path.radiusX, "effect and visible trajectory share radius");
  close(slashArc.cx * 2, path.center.x, "effect shared origin x");
  close(slashArc.cy * 2, path.center.y, "effect shared origin y");
  close(slashArc.sy * path.radiusX, path.radiusY, "effect shared ellipse");
  close(slashArc.a0, path.start, "effect shared start angle");
  close(slashArc.a1, path.end, "effect shared end angle");
});
assert.equal(
  samplePose(swordMoves[1], swordMoves[1].duration),
  samplePose(swordMoves[2], 0),
  "third cut inherits the raised end pose of the rising cut",
);
const [sweep, rise, down, swordHeavy] = swordMoves.map(
  (move) => move.strikes[0],
);
assert.ok(sampleTrajectory(sweep.trajectory, 0).x < 0, "sweep winds up behind");
assert.ok(sampleTrajectory(sweep.trajectory, 1).x > 0, "sweep cuts forward");
for (const dir of [1, -1]) {
  const path = trajectoryPoints(sweep, actor, dir);
  assert.ok((path[0].x - actor.x) * dir < 0, "mirrored sweep begins behind");
  assert.ok((path.at(-1).x - actor.x) * dir > 0, "mirrored sweep ends ahead");
}
assert.ok(rise.trajectory.start > rise.trajectory.end, "rising direction");
assert.ok(down.trajectory.start < down.trajectory.end, "reverse direction");
assert.deepEqual(
  sampleTrajectory(rise.trajectory, 0),
  sampleTrajectory(down.trajectory, 1),
);
assert.deepEqual(
  sampleTrajectory(rise.trajectory, 1),
  sampleTrajectory(down.trajectory, 0),
);
assert.ok(sweep.trajectory.radiusY < sweep.trajectory.radiusX * 0.25);
assert.ok(
  down.effect.options.slashArc.W > sweep.effect.options.slashArc.W &&
    down.effect.options.slashArc.W > rise.effect.options.slashArc.W,
  "third light is more substantial than both preceding cuts",
);

assert.deepEqual(
  moves.filter((move) => move.strikes[0].groundDamage).map((move) => move.id),
  ["sword-heavy", "staff-heavy"],
  "only sword and staff G leave a temporary ground scar",
);
assert.strictEqual(swordMoves[3].groundPoses, swordMoves[2].groundPoses);
assert.strictEqual(swordHeavy.trajectory, down.trajectory);
assert.equal(swordHeavy.effect.trail, "slash");
assert.ok(
  swordHeavy.effect.options.slashArc.W > down.effect.options.slashArc.W,
);
assert.equal(down.effect.options.slashArc.W * 2, 34);
assert.equal(swordHeavy.effect.options.slashArc.W * 2, 48);
assert.equal(swordHeavy.effect.impact, "crit");
assert.equal(swordHeavy.effect.impactAge, 0.079);
assert.ok(
  swordHeavy.impulse > down.impulse && swordHeavy.hitstop > down.hitstop,
);
assert.deepEqual(swordHeavy.groundDamage, { offset: 90, radius: 80 });

// Inspect real PixelFX raster frames, not merely geometry labels. The same
// module starts from below/above for rising/return, then shows a broad arc
// at the 0.06s contact age. The low sweep remains far above the floor.
function effectPixels(module, options, age, flip = false) {
  const width = 240,
    height = 160,
    x = 120,
    y = 120;
  const frame = createFrame(width, height);
  const fx = createFx(module, { x, y, seed: 5, flip, ...options });
  fx.update(age);
  fx.draw(frame);
  const points = [];
  for (let i = 0; i < frame.color.length; i++)
    if (frame.color[i])
      points.push({
        x: i % width,
        y: Math.floor(i / width),
        color: frame.color[i],
      });
  return points;
}
function slashPixels(options, age, flip = false) {
  const pixels = effectPixels(swordSlash, options, age, flip);
  assert.ok(pixels.length, "non-empty PixelFX arc");
  return pixels;
}
const riseStart = slashPixels(rise.effect.options, 0.003);
const downStart = slashPixels(down.effect.options, 0.003);
assert.ok(
  riseStart.every((p) => p.y > 100),
  "rise starts low",
);
assert.ok(
  downStart.every((p) => p.y < 80),
  "return starts high",
);
for (const strike of [rise, down, swordHeavy]) {
  const contact = slashPixels(strike.effect.options, 0.06);
  assert.ok(
    contact.some((p) => p.y < 69),
    "full vertical contact arc above",
  );
  assert.ok(
    contact.some((p) => p.y > 105),
    "full vertical contact arc below",
  );
}
const horizontal = slashPixels(sweep.effect.options, 0.06);
for (const flip of [false, true]) {
  const dir = flip ? -1 : 1;
  const early = slashPixels(sweep.effect.options, 0.003, flip);
  const forward = slashPixels(sweep.effect.options, 0.015, flip);
  assert.ok(
    early.every((p) => (p.x - 120) * dir < 0),
    "horizontal crescent first appears on the rear side",
  );
  assert.ok(
    forward.some((p) => (p.x - 120) * dir > 55),
    "horizontal crescent advances in the direction the fighter faces",
  );
}
assert.ok(
  horizontal.some((p) => p.x <= 65),
  "low sweep reaches behind",
);
assert.ok(
  horizontal.some((p) => p.x > 180),
  "low sweep reaches forward",
);
assert.ok(
  horizontal.every((p) => p.y < 115 && p.y > 78),
  "low sweep stays near the body, off the ground",
);
assert.ok(
  slashPixels(down.effect.options, 0.06).length >
    slashPixels(rise.effect.options, 0.06).length,
  "third cut has more substantial trail",
);
for (const flip of [false, true]) {
  const early = slashPixels(swordHeavy.effect.options, 0.003, flip);
  assert.ok(
    early.every((p) => p.y < 80),
    "G starts above in either facing direction",
  );
  assert.ok(
    slashPixels(swordHeavy.effect.options, 0.06, flip).length >
      slashPixels(down.effect.options, 0.06, flip).length,
    "G uses the same wide downward arc with visibly greater thickness",
  );
}

// The staff has its own poses, longer center reach, a dedicated blunt air trail and
// grounded sequence, while sharing the original round of four Swing phases.
const staffMoves = moves.filter((move) => move.weapon === "staff");
const staffSequences = [
  ["sweepPrep", "sweepCut", "sweepEnd"],
  ["sweepEnd", "thrustCut", "sweepEnd"],
  ["highPrep", "chopCut", "chopEnd"],
  ["highPrep", "chopCut", "chopEnd"],
];
assert.deepEqual(
  staffMoves.map((move) => move.label),
  ["轻击一 · 横扫棍", "轻击二 · 戳棍", "轻击三 · 劈棍", "重击 · 震地棍"],
);
staffMoves.forEach((move, index) => {
  const [prep, cut, finish] = staffSequences[index];
  const finishAt = move.wind + move.recovery * 0.3;
  assert.equal(samplePose(move, 0), prep);
  assert.equal(samplePose(move, move.wind - 0.001), prep);
  assert.equal(samplePose(move, move.strikes[0].at), cut);
  assert.equal(samplePose(move, finishAt - 0.001), cut);
  assert.equal(samplePose(move, finishAt), finish);
  assert.equal(samplePose(move, move.duration), finish);
  assert.equal(move.duration, swordMoves[index].duration);
  const strike = move.strikes[0];
  assert.ok(strike.reach > swordMoves[index].strikes[0].reach);
  assert.ok(strike.reach <= 190);
  assert.equal(strike.effect.trail, "staffWind");
  assert.equal(strike.effect.impact, "blunt");
  const { staffPath, staffWidth, staffPower, slashArc } = strike.effect.options;
  const path = strike.trajectory;
  assert.equal(
    slashArc,
    undefined,
    "staff does not reuse the sword's crescent effect",
  );
  assert.equal(path.kind, staffPath.kind);
  if (path.kind === "arc") {
    close(
      staffPath.rx * 2,
      path.radiusX,
      "staff effect shares trajectory radius x",
    );
    close(
      staffPath.ry * 2,
      path.radiusY,
      "staff effect shares trajectory radius y",
    );
    close(staffPath.cx * 2, path.center.x, "staff effect shares origin x");
    close(staffPath.cy * 2, path.center.y, "staff effect shares origin y");
    close(staffPath.start, path.start, "staff effect shares start angle");
    close(staffPath.end, path.end, "staff effect shares end angle");
  } else {
    assert.equal(path.kind, "line");
    close(staffPath.x0 * 2, path.from.x, "thrust effect shares start x");
    close(staffPath.y0 * 2, path.from.y, "thrust effect shares start y");
    close(staffPath.x1 * 2, path.to.x, "thrust effect shares end x");
    close(staffPath.y1 * 2, path.to.y, "thrust effect shares end y");
  }
  assert.ok(staffWidth >= 10 && staffWidth <= 18);
  assert.ok(staffPower >= 1 && staffPower <= 2);
});
assert.equal(
  samplePose(staffMoves[0], staffMoves[0].duration),
  samplePose(staffMoves[1], 0),
);
assert.equal(
  samplePose(staffMoves[1], staffMoves[1].duration),
  samplePose(staffMoves[1], 0),
);
const [staffSweep, staffThrust, staffChop, staffHeavy] = staffMoves.map(
  (move) => move.strikes[0],
);
assert.deepEqual(
  staffMoves.map((move) => move.strikes[0].reach),
  [180, 182, 188, 190],
  "visual alignment does not change staff combat reach",
);
assert.ok(sampleTrajectory(staffSweep.trajectory, 0).x < 0);
assert.ok(sampleTrajectory(staffSweep.trajectory, 1).x > 0);
assert.equal(staffThrust.trajectory.kind, "line");
assert.ok(staffThrust.trajectory.from.x > 0);
assert.ok(staffThrust.trajectory.to.x > staffThrust.trajectory.from.x);
close(
  staffThrust.trajectory.to.y,
  staffThrust.trajectory.from.y,
  "thrust stays level",
);
assert.ok(
  sampleTrajectory(staffChop.trajectory, 0).y <
    sampleTrajectory(staffChop.trajectory, 1).y,
);
assert.ok(
  sampleTrajectory(staffChop.trajectory, 1).x > 0,
  "chop lands in front",
);
assert.strictEqual(staffChop.trajectory, staffHeavy.trajectory);
assert.strictEqual(staffMoves[2].groundPoses, staffMoves[3].groundPoses);
assert.ok(
  staffHeavy.effect.options.staffWidth > staffChop.effect.options.staffWidth &&
    staffHeavy.effect.options.staffPower > staffChop.effect.options.staffPower,
);
assert.deepEqual(staffHeavy.groundDamage, { offset: 110, radius: 80 });
assert.ok(
  staffHeavy.groundDamage.offset > 0 &&
    staffHeavy.groundDamage.offset < staffHeavy.reach,
);
assert.ok(
  staffHeavy.impulse > staffChop.impulse &&
    staffHeavy.hitstop > staffChop.hitstop,
);
const staffPixels = (strike, age, flip) =>
  effectPixels(staffWind, strike.effect.options, age, flip);
const meanAlpha = (pixels) =>
  pixels.reduce((sum, pixel) => sum + (pixel.color >>> 24), 0) / pixels.length;
for (const flip of [false, true]) {
  const dir = flip ? -1 : 1;
  const earlySweep = staffPixels(staffSweep, 0.006, flip);
  assert.ok(
    earlySweep.length && earlySweep.every((pixel) => (pixel.x - 120) * dir < 0),
    "horizontal staff wind sets off behind the body",
  );
  const earlyThrust = staffPixels(staffThrust, 0.006, flip);
  assert.ok(
    earlyThrust.length &&
      earlyThrust.every(
        (pixel) => (pixel.x - 120) * dir > 0 && pixel.y > 70 && pixel.y < 100,
      ),
    "the thrust sets off from the hand at chest height",
  );
  for (const strike of [staffChop, staffHeavy]) {
    const early = staffPixels(strike, 0.006, flip);
    assert.ok(
      early.length && early.every((pixel) => pixel.y < 65),
      "staff chop begins above the fighter",
    );
  }
  const contacts = [staffSweep, staffThrust, staffChop, staffHeavy].map(
    (strike) => staffPixels(strike, 0.08, flip),
  );
  contacts.forEach((pixels, index) => {
    assert.ok(pixels.length, "visible blunt trail at the contact beat");
    const softPixels = pixels.filter((pixel) => pixel.color >>> 24 < 255);
    assert.ok(
      softPixels.length > pixels.length / 2,
      "the staff trail is translucent wind",
    );
    assert.ok(
      !pixels.some((pixel) => (pixel.color & 0xffffff) === 0xffffff),
      "the staff trail has no solid white blade core",
    );
    assert.ok(
      pixels.some((pixel) => (pixel.x - 120) * dir > 36),
      "staff contact remains in front for both facings",
    );
    const forwardExtent =
      Math.max(...pixels.map((pixel) => (pixel.x - 120) * dir)) * 2;
    const nominalExtent = Math.max(
      ...trajectoryPoints(staffMoves[index].strikes[0], { x: 0, y: 0 }, 1).map(
        (point) => point.x,
      ),
    );
    assert.ok(
      forwardExtent >= nominalExtent - 20 &&
        forwardExtent <= nominalExtent + 36 &&
        forwardExtent <= 140,
      "staff wind stays near the visible staff head instead of extending to combat reach",
    );
    const swordPixels = slashPixels(
      swordMoves[index].strikes[0].effect.options,
      0.06,
      flip,
    );
    assert.ok(
      swordPixels.some((pixel) => pixel.color >>> 24 === 255) &&
        meanAlpha(pixels) < meanAlpha(swordPixels) * 0.65,
      "the soft staff wind differs from the sword's solid blade core",
    );
  });
  assert.ok(
    contacts[0].every((pixel) => (pixel.x - 120) * dir > -40),
    "short staff sweep winds down on the forward side rather than filling the whole arc",
  );
  assert.ok(
    contacts[1].some((pixel) => (pixel.x - 120) * dir > 40),
    "straight thrust reaches forward in both facings",
  );
  assert.ok(
    contacts[1].every((pixel) => pixel.y > 60 && pixel.y < 107),
    "straight thrust's wind stays near the horizontal line",
  );
  assert.ok(
    contacts[3].length > contacts[2].length &&
      meanAlpha(contacts[3]) > meanAlpha(contacts[2]),
    "heavy staff makes a larger air impulse",
  );
  assert.ok(
    staffPixels(staffHeavy, 0.42, flip).length < contacts[3].length,
    "staff air trail fades away after contact",
  );
}

const bladeHeavy = moves.find((move) => move.id === "blade-heavy");
assert.equal(samplePose(bladeHeavy, bladeHeavy.wind), "downslash");

function cleavePixels(options) {
  const frame = createFrame(200, 130);
  const fx = createFx(heavyCleave, { x: 70, y: 90, seed: 5, ...options });
  fx.update(0.38);
  fx.draw(frame);
  return frame.color;
}
const floorCut = cleavePixels({ endHeight: 0 });
const bodyCut = cleavePixels({ endHeight: 24 });
assert.deepEqual(floorCut, cleavePixels({}), "original ground cleave default");
assert.ok(floorCut.slice(89 * 200).some(Boolean), "blade reaches the floor");
assert.ok(!bodyCut.slice(89 * 200).some(Boolean), "sword arc crosses the body");
assert.ok(bodyCut.slice(25 * 200, 89 * 200).some(Boolean), "visible sword arc");
console.log(
  "Attack lab: 16 moves, original Swing timing, sword and staff ground sequences, mirrored trails, and G ground destruction passed.",
);

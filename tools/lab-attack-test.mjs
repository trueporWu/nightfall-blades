import assert from "node:assert/strict";
import { createFx, createFrame } from "pixelfx";
import * as heavyCleave from "pixelfx/fx/melee/heavy-cleave";
import * as swordSlash from "pixelfx/fx/melee/sword-slash";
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
const weapons = ["blade", "sword", "fist"];
const bladeFrames = {
  2: "slash",
  5: "overhead",
  10: "anticipation",
  11: "uppercut",
  12: "downslash",
};
const expectedBladeTrails = ["slash", "double", "heavy", "heavy"];
assert.equal(moves.length, 12);
assert.equal(new Set(moves.map((m) => m.id)).size, 12);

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
    if (weapon !== "fist") {
      assert.equal(s.reach, upstream.reach);
      assert.equal(s.backReach, 45);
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
      if (weapon !== "sword")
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
const swordSequences = [
  ["risePrep", "riseCut", "riseEnd"],
  ["riseEnd", "returnCut", "returnEnd"],
  ["heavyCoil", "heavySweep", "heavyEnd"],
  ["heavyCoil", "heavySweep", "heavyEnd"],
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
  samplePose(swordMoves[0], swordMoves[0].duration),
  samplePose(swordMoves[1], 0),
  "return cut inherits the raised end pose of the rising cut",
);
const [rise, down, sweep, swordHeavy] = swordMoves.map(
  (move) => move.strikes[0],
);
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
assert.deepEqual(
  sweep.trajectory,
  swordHeavy.trajectory,
  "F3 / G same low sweep",
);
assert.ok(sweep.trajectory.radiusY < sweep.trajectory.radiusX * 0.25);
assert.ok(
  swordHeavy.effect.options.slashArc.W > sweep.effect.options.slashArc.W,
);

// Inspect real PixelFX raster frames, not merely geometry labels. The same
// module starts from below/above for rising/return, then shows a broad arc
// at the 0.06s contact age. The low sweep remains far above the floor.
function slashPixels(options, age) {
  const width = 240,
    height = 160,
    x = 120,
    y = 120;
  const frame = createFrame(width, height);
  const fx = createFx(swordSlash, { x, y, seed: 5, ...options });
  fx.update(age);
  fx.draw(frame);
  const points = [];
  for (let i = 0; i < frame.color.length; i++)
    if (frame.color[i]) points.push({ x: i % width, y: Math.floor(i / width) });
  assert.ok(points.length, "non-empty PixelFX arc");
  return points;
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
for (const strike of [rise, down]) {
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
for (const strike of [sweep, swordHeavy]) {
  const contact = slashPixels(strike.effect.options, 0.06);
  assert.ok(
    contact.some((p) => p.x < 60),
    "low sweep reaches behind",
  );
  assert.ok(
    contact.some((p) => p.x > 180),
    "low sweep reaches forward",
  );
  assert.ok(
    contact.every((p) => p.y < 115 && p.y > 78),
    "low sweep stays near the body, off the ground",
  );
}
assert.ok(
  slashPixels(swordHeavy.effect.options, 0.06).length >
    slashPixels(sweep.effect.options, 0.06).length,
  "independent heavy has more substantial trail",
);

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
  "Attack lab: 12 moves, original Swing timing, sword ground poses and direction-specific PixelFX frame tests passed.",
);

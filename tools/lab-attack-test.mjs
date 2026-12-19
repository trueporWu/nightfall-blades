import assert from "node:assert/strict";
import {
  moves,
  samplePose,
  sampleOffset,
  sampleTrajectory,
  trajectoryPoints,
  resolveHit,
} from "../src/lab/attack.ts";

const actor = { x: 430, y: 390 };
const close = (actual, expected, description) =>
  assert.ok(Math.abs(actual - expected) < 0.001, description);
const move = (id) => {
  const found = moves.find((m) => m.id === id);
  assert.ok(found, id);
  return found;
};

assert.equal(moves.filter((m) => m.weapon === "sword").length, 4);
assert.equal(moves.filter((m) => m.weapon === "fist").length, 4);
assert.equal(new Set(moves.map((m) => m.id)).size, moves.length);

for (const m of moves) {
  assert.ok(m.duration > 0, m.id);
  assert.equal(m.poses[0].at, 0);
  assert.equal(m.offsets[0].at, 0);
  assert.equal(m.offsets.at(-1).at, m.duration);

  for (let i = 0; i < m.poses.length; i++) {
    const key = m.poses[i];
    assert.equal(samplePose(m, key.at), key.pose);
    if (i > 0) {
      assert.ok(m.poses[i - 1].at < key.at, `${m.id} pose order`);
      assert.equal(samplePose(m, key.at - 0.01), m.poses[i - 1].pose);
    }
  }
  assert.equal(samplePose(m, -1), m.poses[0].pose);
  assert.equal(samplePose(m, m.duration + 1), m.poses.at(-1).pose);

  for (let i = 0; i < m.offsets.length; i++) {
    const key = m.offsets[i];
    const exact = sampleOffset(m, key.at);
    close(exact.x, key.x, `${m.id} offset x`);
    close(exact.y, key.y, `${m.id} offset y`);
    if (i === 0) continue;
    const previous = m.offsets[i - 1];
    assert.ok(key.at > previous.at, `${m.id} offset order`);
    const mid = sampleOffset(m, (key.at + previous.at) / 2);
    close(mid.x, (key.x + previous.x) / 2, `${m.id} offset x midpoint`);
    close(mid.y, (key.y + previous.y) / 2, `${m.id} offset y midpoint`);
  }
  assert.deepEqual(sampleOffset(m, -1), {
    x: m.offsets[0].x,
    y: m.offsets[0].y,
  });
  assert.deepEqual(sampleOffset(m, m.duration + 1), {
    x: m.offsets.at(-1).x,
    y: m.offsets.at(-1).y,
  });

  let previousStrike = -1;
  for (const s of m.strikes) {
    assert.ok(
      s.at > previousStrike && s.at < m.duration,
      `${m.id} strike order`,
    );
    previousStrike = s.at;
    assert.ok(s.damage > 0 && s.hitRadius > 0 && s.hitstop > 0);
    assert.ok(s.effect.duration > 0 && s.effect.width > 0);
    const rightPath = trajectoryPoints(s, actor, 1);
    const leftPath = trajectoryPoints(s, actor, -1);
    assert.equal(leftPath.length, rightPath.length);
    rightPath.forEach((p, i) => {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), m.id);
      close(p.x + leftPath[i].x, actor.x * 2, `${m.id} horizontal mirror`);
      close(p.y, leftPath[i].y, `${m.id} vertical mirror`);
      // Collision tests the shared geometry, including endpoints and the midpoint.
      if (i % 8 === 0 || i === rightPath.length - 1) {
        assert.ok(resolveHit(s, actor, 1, p, 0), `${m.id} contact right`);
        assert.ok(
          resolveHit(s, actor, -1, leftPath[i], 0),
          `${m.id} contact left`,
        );
      }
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
      assert.equal(
        resolveHit(
          s,
          actor,
          dir,
          { x: actor.x + 320 * dir, y: actor.y - 60 },
          20,
        ),
        false,
      );
      assert.equal(
        resolveHit(
          s,
          actor,
          dir,
          { x: actor.x + 60 * dir, y: actor.y + 120 },
          20,
        ),
        false,
      );
    }
  }
}

for (const dir of [1, -1]) {
  const jab = move("fist-jab").strikes[0];
  const thrust = move("sword-thrust").strikes[0];
  const closeTarget = { x: actor.x + dir * 70, y: actor.y - 65 };
  const distantTarget = { x: actor.x + dir * 140, y: actor.y - 65 };
  assert.ok(
    resolveHit(jab, actor, dir, closeTarget, 12),
    "fists connect nearby",
  );
  assert.equal(
    resolveHit(jab, actor, dir, distantTarget, 12),
    false,
    "fists miss at sword range",
  );
  assert.ok(
    resolveHit(thrust, actor, dir, distantTarget, 12),
    "swords have longer reach",
  );

  const spin = move("sword-spin");
  assert.equal(spin.strikes.length, 2);
  const spinTarget = { x: actor.x + dir * 123, y: actor.y - 62 };
  assert.ok(spin.strikes[0].at < spin.strikes[1].at);
  assert.ok(resolveHit(spin.strikes[0], actor, dir, spinTarget, 20));
  assert.ok(resolveHit(spin.strikes[1], actor, dir, spinTarget, 20));
}

console.log(
  "Attack lab: 8 moves, mirrored paths, strike timing, reach and misses passed.",
);

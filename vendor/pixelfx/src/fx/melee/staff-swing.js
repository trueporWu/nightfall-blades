import { Particles, P, Rng, fit, clamp, ease, mix, rand, smooth } from "../../core/index.js";

export const meta = {
  name: "Staff wind",
  desc: "Short, rounded air disturbances and dusty speed marks follow a blunt weapon's motion.",
  tags: ["melee", "staff", "blunt", "wind", "dust", "directional", "one-shot"],
  size: [232, 148],
  origin: [116, 124],
  duration: 0.5,
  loop: false,
  fps: 30,
  bg: "ground",
  actor: 2,
  options: {
    palette: ["#776859", "#a89b87", "#d1c4aa", "#eee6d1"],
    staffPath: { kind: "arc", cx: 4, cy: -30, rx: 62, ry: 14, start: 2.97, end: 0.17 },
    staffWidth: 12,
    staffPower: 1,
    seed: 1,
  },
};

const CONTACT = 0.08;
const SWEEP_SAMPLES = 64;

function pathPoint(path, progress) {
  if (path.kind === "line") {
    return {
      x: path.x0 + (path.x1 - path.x0) * progress,
      y: path.y0 + (path.y1 - path.y0) * progress,
    };
  }
  const angle = path.start + (path.end - path.start) * progress;
  const x = Math.cos(angle) * path.rx, y = Math.sin(angle) * path.ry;
  const rotation = path.rotation ?? 0;
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  return { x: path.cx + x * cos - y * sin, y: path.cy + x * sin + y * cos };
}

// Express distances along the path in pixels rather than radians, so a low,
// flattened swing retains the same spaced-out air marks as a vertical swing.
function trackPath(path) {
  const points = Array.from({ length: SWEEP_SAMPLES + 1 }, (_, i) => pathPoint(path, i / SWEEP_SAMPLES));
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  const length = lengths.at(-1);
  return {
    length,
    at(distance) {
      const d = clamp(distance, 0, length);
      let i = 1;
      while (i < SWEEP_SAMPLES && lengths[i] < d) i++;
      const a = points[i - 1], b = points[i];
      const dx = b.x - a.x, dy = b.y - a.y;
      const span = lengths[i] - lengths[i - 1];
      const f = span ? (d - lengths[i - 1]) / span : 0;
      return { x: a.x + dx * f, y: a.y + dy * f, tx: span ? dx / span : 1, ty: span ? dy / span : 0 };
    },
  };
}

function segmentDistanceSquared(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, span2 = dx * dx + dy * dy;
  const u = span2 ? clamp(((x - a.x) * dx + (y - a.y) * dy) / span2) : 0;
  return (x - a.x - dx * u) ** 2 + (y - a.y - dy * u) ** 2;
}

// Rounded ends and gradual opacity across a wake; no opaque edge, light rim,
// or joined crescent. The same capsule renderer handles arc and line paths.
function airMark(p, points, width, color, opacity) {
  if (opacity <= 0.02 || width <= 0) return;
  const radius = width / 2, radius2 = radius * radius;
  const left = Math.min(...points.map((v) => v.x)) - radius;
  const right = Math.max(...points.map((v) => v.x)) + radius;
  const top = Math.min(...points.map((v) => v.y)) - radius;
  const bottom = Math.max(...points.map((v) => v.y)) + radius;
  p.each(left, top, right, bottom, (x, y, sx, sy) => {
    let d2 = radius2;
    for (let i = 1; i < points.length; i++) {
      d2 = Math.min(d2, segmentDistanceSquared(x, y, points[i - 1], points[i]));
    }
    if (d2 >= radius2) return;
    const soft = 1 - d2 / radius2;
    const grain = 0.79 + 0.21 * rand(Math.floor(x), Math.floor(y), 39);
    p.blendPx(sx, sy, color, opacity * soft ** 0.68 * grain);
  });
}

function wakeMark(p, track, from, to, width, color, opacity, offset, drift) {
  from = Math.max(0, from);
  if (to <= from) return;
  const n = Math.max(1, Math.ceil((to - from) / 5));
  const points = Array.from({ length: n + 1 }, (_, i) => {
    const q = track.at(from + (to - from) * i / n);
    return { x: q.x - q.ty * offset + q.tx * drift, y: q.y + q.tx * offset + q.ty * drift };
  });
  airMark(p, points, width, color, opacity);
}

export function create(o) {
  const C = fit(o.palette, 4), rng = new Rng(o.seed);
  const dust = new Particles({ rng });
  const power = clamp(o.staffPower, 1, 2), width = Math.max(3, o.staffWidth);
  const track = trackPath(o.staffPath);
  const marked = Math.min(9, Math.round(4 + power * 2));
  let t = 0, emitted = 0;
  const progress = (age) => track.length * ease.outCubic(clamp(age / CONTACT));

  return {
    update(dt) {
      t += dt;
      // The moving rod pushes fine dust out of its way, rather than shedding
      // sparks. Emit a fixed number along the path regardless of frame rate.
      const reached = progress(t);
      while (emitted < marked) {
        const at = track.length * (0.28 + (emitted + 1) / marked * 0.72);
        if (at > reached) break;
        const q = track.at(at), side = rng.sign(), spread = rng.range(1, width * 0.4) * side;
        const speed = rng.range(18, 46) * power;
        dust.spawn(P.DUST, q.x - q.ty * spread, q.y + q.tx * spread, q.tx * speed - q.ty * 13 * side, q.ty * speed + q.tx * 13 * side, rng.range(0.18, 0.33), C[0], rng.range(0.8, 2.2) * power);
        emitted++;
      }
      dust.update(dt);
    },
    draw(p) {
      dust.draw(p);
      const fade = Math.min(1, t / 0.018) * (1 - smooth(CONTACT + 0.018, CONTACT + 0.16, t));
      if (fade <= 0.01 || track.length <= 0) return;
      const head = progress(t), after = clamp((t - CONTACT) / 0.16);
      const drift = after * width * 0.9;
      const length = Math.min(track.length * 0.28, width * 2.4);
      const gap = width * 1.15;
      const middle = head - length - gap, tail = middle - length * 0.64 - gap;
      const alpha = fade * (0.72 + (power - 1) * 0.12);

      // Three distinct blunt wakes with empty space between them, followed by
      // shorter, offset wind lines. They stay short even on long trajectories.
      wakeMark(p, track, head - length, head, width, C[2], alpha, 0, drift);
      wakeMark(p, track, middle - length * 0.64, middle, width * 0.72, C[1], alpha * 0.7, 0, drift * 0.6);
      wakeMark(p, track, tail - length * 0.36, tail, width * 0.48, C[0], alpha * 0.5, 0, drift * 0.3);
      wakeMark(p, track, head - length * 0.85, head - length * 0.22, width * 0.16, C[3], alpha * 0.62, width * 0.68, drift);
      wakeMark(p, track, head - length * 1.16, head - length * 0.58, width * 0.12, C[2], alpha * 0.46, -width * 0.62, drift);
      wakeMark(p, track, middle - length * 0.45, middle - length * 0.12, width * 0.12, C[2], alpha * 0.38, -width * 0.48, drift * 0.6);

      // At the tip a compressed patch of air breaks up across the direction
      // of travel, with no sharp point or damage-like flash on a miss.
      const press = smooth(CONTACT * 0.65, CONTACT, t) * fade;
      if (press > 0.01) {
        const q = track.at(head), span = width * (0.43 + after * 0.23);
        const x = q.x + q.tx * (width * 0.28 + drift), y = q.y + q.ty * (width * 0.28 + drift);
        airMark(p, [{ x: x - q.ty * span, y: y + q.tx * span }, { x: x + q.ty * span, y: y - q.tx * span }], width * 0.35, mix(C[2], C[3], 0.65), press * 0.38);
      }
    },
  };
}

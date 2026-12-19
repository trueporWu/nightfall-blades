import riverUrl from "./river.webp";
import objectsUrl from "./riverside.png";
import shopsUrl from "./town/shops.png";
import folkUrl from "./town/folk.png";
import tiles from "./town/tiles.json";
import { elevation, route } from "./route";
export { elevation } from "./route";
import { GROUND, type Game } from "./game";

type Ctx = CanvasRenderingContext2D;
function image(url: string) {
  const img = new Image();
  img.src = url;
  return img;
}
const streets = import.meta.glob<string>("./views/*.webp", {
  import: "default",
  eager: true,
  query: "?url",
});
const backgrounds = route.map((_, i) =>
  image(streets["./views/" + i + ".webp"]),
);
const props = image(objectsUrl),
  shops = image(shopsUrl),
  folk = image(folkUrl);
export const scan = image(riverUrl);

export async function loadScene() {
  await Promise.all(
    [scan, props, shops, folk, ...backgrounds].map((img) => img.decode()),
  );
}

export function vista(
  c: Ctx,
  level: number,
  progress: number,
  w = 960,
  h = 540,
) {
  // Follow the corresponding part of the unmirrored Song scroll from right
  // to left. The historical view and the street share their endpoints.
  const source = backgrounds[level];
  const span = (source.naturalHeight * 16) / 9;
  const pos = 1 - progress;
  const x = Math.round(pos * (source.naturalWidth - span));
  c.save();
  c.imageSmoothingEnabled = w < 500;
  c.drawImage(source, x, 0, span, source.naturalHeight, 0, 0, w, h);
  c.restore();
}

function tile(
  c: Ctx,
  type: "shops" | "folk",
  index: number,
  x: number,
  y: number,
  height: number,
  dir = 1,
) {
  const [sx, sy, w, h] = tiles[type][index];
  const width = Math.round((height * w) / h);
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.scale(dir, 1);
  c.drawImage(
    type === "shops" ? shops : folk,
    sx,
    sy,
    w,
    h,
    -Math.round(width / 2),
    -height,
    width,
    height,
  );
  c.restore();
}

function prop(c: Ctx, id: number, x: number, y: number, w: number) {
  const foot = [485, 472, 480, 435, 428, 449][id];
  c.drawImage(
    props,
    (id % 3) * 512,
    Math.floor(id / 3) * 512,
    512,
    512,
    Math.round(x - w / 2),
    Math.round(y - (foot * w) / 512),
    w,
    w,
  );
}

function box(
  c: Ctx,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
}

function bridge(c: Ctx, g: Game, front: boolean) {
  // Two railings, the bow of the walkable span and the boat behind it are
  // independent layers. Use the local slope for every plank and post.
  const cam = Math.round(g.camera);
  for (let i = Math.floor(cam / 48) - 1; i <= (cam + 1020) / 48; i++) {
    const wx = i * 48,
      x = wx - cam;
    const y = GROUND + elevation(g, wx);
    const slope = (elevation(g, wx + 48) - elevation(g, wx)) / 48;
    c.save();
    c.translate(x, y);
    c.transform(1, slope, 0, 1, 0, 0);
    if (!front) {
      box(c, "#47211b", 0, -64, 49, 130);
      for (let j = 0; j < 2; j++) {
        const l = j * 24;
        box(
          c,
          ["#9c5b35", "#ab683f", "#b77644", "#bd7b49"][(i * 7 + j + 100) % 4],
          l + 1,
          -63,
          23,
          127,
        );
        box(c, "#df9b5b", l + 2, -61, 3, 124);
        for (let k = 0; k < 5; k++) {
          box(
            c,
            "#68371d74",
            l + 7 + ((k * 11 + i * 15 + 30) % 14),
            -57 + ((k * 49 + i * 7 + 27) % 80),
            2,
            12 + ((k * 19) % 26),
          );
        }
        // Split grain and worn edges follow the boards as the camera moves.
        for (let n = 0; n < 9; n++) {
          const seed = ((i + 8) * 51 + j * 203 + n * 79) % 997;
          const a = l + 3 + (seed % 17);
          const b = -60 + ((seed * 17) % 93);
          box(
            c,
            n % 2 ? "#fece8070" : "#431e1a52",
            a,
            b,
            1 + (seed % 2),
            6 + ((seed * 13) % 24),
          );
          if (!(seed % 5)) box(c, "#55271680", a - 1, b + 5, 4, 4);
        }
        for (const t of [-57, 55]) {
          box(c, "#402320", l + 10, t, 4, 4);
          box(c, "#f0c483", l + 10, t, 2, 1);
        }
      }
      box(c, "#4e211d55", 0, -63, 48, 12);
      box(c, "#3b181845", 0, 38, 48, 25);
      box(c, "#ffcd771f", 0, -38, 48, 51);
      // Interlocking timbers beneath the near edge of the arch.
      for (let n = 0; n < 12; n++) {
        const y = 81 + (i % 2 ? n : 11 - n) * 3;
        box(c, "#2b1919", n * 4, y, 5, 14);
        box(c, "#804126", n * 4, y + 2, 5, 8);
        box(c, "#b66e38", n * 4, y + 2, 5, 2);
      }
      box(c, "#341917", 0, 63, 49, 27);
      box(c, "#713620", 0, 65, 49, 12);
      box(c, "#ce8246", 0, 65, 49, 3);
      box(c, "#a04f2a", 0, 80, 49, 5);
    }
    const base = front ? 65 : -57,
      ht = front ? 20 : 38;
    box(c, "#392021", 0, base - ht, 49, 9);
    box(c, "#cc7339", 0, base - ht + 1, 49, 4);
    box(c, "#ffbf62", 0, base - ht, 49, 1);
    if (i % 2 === 0) {
      box(c, "#3c201c", -4, base - ht - 11, 14, ht + 16);
      box(c, "#914327", -2, base - ht - 8, 9, ht + 11);
      box(c, "#cf8650", -2, base - ht - 8, 3, ht + 10);
      box(c, "#502420", -6, base - ht - 13, 18, 7);
      box(c, "#f5a558", -5, base - ht - 12, 16, 3);
      box(c, "#563320", -5, base - 5, 16, 6);
      box(c, "#cf8851", -4, base - 5, 14, 2);
      box(c, "#2f181b", -3, base - ht - 17, 12, 4);
      box(c, "#e09447", -2, base - ht - 17, 10, 2);
      for (let n = 0; n < 3; n++)
        box(
          c,
          n === 1 ? "#5c331e" : "#d4a563",
          -3,
          base - ht + 7 + n * 2,
          12,
          2,
        );
    }
    c.restore();
  }
}

function traffic(c: Ctx, g: Game, near: boolean, viewing = false) {
  const cam = Math.round(g.camera);
  const period = g.width + 620;
  const total = near ? 4 : g.level < 2 ? 6 : 12;
  for (let i = 0; i < total; i++) {
    const dir = i % 3 === 0 ? -1 : 1;
    const speed = (near ? 67 : 39) + 10 * (i % 4);
    const world =
      (((((i * period) / total + g.time * speed * dir + (near ? 850 : 0)) %
        period) +
        period) %
        period) -
      310;
    const x = world - cam;
    if (x < -110 || x > 1070) continue;
    const frame =
      ((i + g.level) % 2) * 4 + (Math.floor((g.time * speed) / 11 + i) % 4);
    const y = GROUND + elevation(g, world) + (near ? 94 : -53 + (i % 3) * 3);
    if (near && !viewing) {
      // Follow the near curb. Fade only when passing a combatant.
      const gap = Math.min(
        ...[g.hero, ...g.foes].map((f) => Math.abs(world - f.x)),
      );
      c.globalAlpha = Math.min(1, 0.18 + Math.max(0, gap - 52) / 96);
    }
    c.fillStyle = "#48261673";
    c.beginPath();
    c.ellipse(x, y, 22, 4, 0, 0, Math.PI * 2);
    c.fill();
    tile(c, "folk", frame, x, y, near ? 99 : 68, dir);
    c.globalAlpha = 1;
  }
}

function stalls(c: Ctx, g: Game, viewing: boolean) {
  const cam = Math.round(g.camera);
  for (const [i, p] of g.platforms.entries()) {
    const x = Math.round(p.x + p.w / 2);
    if (x - cam < -195 || x - cam > 1155) continue;
    const rise = elevation(g, x);
    const top = p.y + rise,
      street = GROUND + rise;
    const high = GROUND - p.y > 170;
    // Keep the bridge and the riverbank clear of masonry. A taller
    // single-storey pavilion supports the high deck in open areas.
    const pavilion = high && g.level <= 4;
    const type =
      high && !pavilion ? (i + g.level) % 3 : 3 + ((i + g.level) % 3);
    const height = street - top - (high ? 18 : 14);
    const slope = (elevation(g, p.x + p.w) - elevation(g, p.x)) / p.w;
    c.save();
    c.translate(x - cam, top);
    c.transform(1, slope, 0, 1, 0, 0);
    c.fillStyle = "#331b1860";
    c.beginPath();
    c.ellipse(0, height - 9, p.w * 0.62, 9, 0, 0, Math.PI * 2);
    c.fill();
    if (pavilion) {
      prop(c, 1, 0, height, 214);
      // The trestles hold a raised timber walkway above the vendor.
      for (const side of [-1, 1]) {
        const post = side * (p.w / 2 - 7);
        box(c, "#362121", post - 5, 0, 10, height - 4);
        box(c, "#924529", post - 3, 0, 6, height - 6);
        box(c, "#dd9145", post - 3, 1, 2, height - 8);
        for (const y of [11, 49, height - 22]) {
          box(c, "#44231c", post - 7, y, 14, 8);
          box(c, "#d09750", post - 6, y + 1, 12, 2);
          box(c, "#a57040", post - 6, y + 4, 12, 2);
        }
      }
      box(c, "#38221b", -p.w / 2 - 5, 0, p.w + 10, 12);
      box(c, "#91502e", -p.w / 2 - 4, 2, p.w + 8, 6);
      for (let a = -p.w / 2 + 2; a < p.w / 2; a += 17)
        box(c, "#de9f51", a, 4, 11, 3);
    } else {
      const w = (tiles.shops[type][2] / tiles.shops[type][3]) * height;
      c.save();
      c.scale((p.w + (high ? 44 : 14)) / w, 1);
      tile(c, "shops", type, 0, height - 6, height);
      c.restore();
    }
    box(c, "#ffe3a7", -p.w / 2, 0, p.w, 2);
    box(c, "#5f321a", -p.w / 2, 2, p.w, 2);
    c.restore();
  }
  for (const wall of g.barriers) {
    const x = wall.x + wall.w / 2,
      y = wall.y + elevation(g, x);
    if (x - cam < -100 || x - cam > 1060) continue;
    const height = GROUND - wall.y;
    prop(c, 3, x - cam, y + height, height * 1.5);
    if (!viewing && Math.abs(x - g.hero.x) < 400 && !g.locked)
      badge(c, "↑ 跳跃", x - cam, y - 29 + Math.sin(g.time * 5) * 4, "#ffe1a3");
  }
}

export function drawScene(c: Ctx, g: Game, viewing = false) {
  const cam = Math.round(g.camera),
    t = g.time;
  vista(c, g.level, 1 - g.camera / (g.width - 960), 960, 540);

  if (g.level === 4) {
    // One freight boat crosses the span in depth while the rest of the
    // river traffic belongs to the painted distant bank.
    const x = ((((t * 62 - cam * 0.37 + 2400) % 1500) + 1500) % 1500) - 220;
    tile(c, "folk", 9, x, 365 + Math.round(Math.sin(t * 2.5) * 2), 119);
    bridge(c, g, false);
  } else {
    // The static wheel ruts and loose stones move at the player's actual
    // ground speed independently of the distant parallax.
    for (let i = 0; i < 85; i++) {
      const x = ((i * 79 - (cam % 980) + 980) % 980) - 10,
        y = 399 + ((i * 31) % 112);
      box(c, "#69351455", x, y, 3 + (i % 12), 2);
      box(c, "#ffe79796", x, y - 1, 3 + (i % 6), 1);
    }
    if ([1, 3, 6, 7, 9].includes(g.level)) {
      const x = ((g.width - 960 - cam + 195) % 1470) - 155;
      tile(c, "folk", 8, x, 399, 82, g.level % 2 === 0 ? 1 : -1);
    }
  }
  for (let i = 0; i < 8; i++) {
    const wx = g.width - 64 - i * 735,
      x = wx - cam;
    if (x < -160 || x > 1120) continue;
    const id =
      g.level < 2
        ? [0, 4, 5][i % 3]
        : g.level < 4
          ? [4, 2, 3][i % 3]
          : [2, 3, 2, 4][i % 4];
    prop(c, id, x, 393 + elevation(g, wx), [245, 216, 165, 90, 129, 225][id]);
  }
  traffic(c, g, false);
  stalls(c, g, viewing);
  if (viewing) return;
  for (const p of g.pickups) {
    const x = Math.round(p.x - cam),
      y = Math.round(p.y + elevation(g, p.x) + 4 * Math.sin(t * 3));
    if (x < -35 || x > 995) continue;
    const glow = c.createRadialGradient(x, y, 4, x, y, 30);
    glow.addColorStop(0, "#fffebeeb");
    glow.addColorStop(1, "#fff77300");
    c.fillStyle = glow;
    c.fillRect(x - 30, y - 30, 60, 60);
    box(c, "#482315", x - 6, y - 14, 12, 9);
    box(c, "#482315", x - 10, y - 6, 20, 18);
    box(c, "#f4c061", x - 4, y - 12, 8, 6);
    box(c, "#b43426", x - 8, y - 4, 16, 14);
    box(c, "#fff1c1", x - 5, y + 1, 10, 4);
    box(c, "#fff1c1", x - 2, y - 2, 4, 10);
  }
}

export function foreground(c: Ctx, g: Game, viewing = false) {
  if (g.level === 4) bridge(c, g, true);
  else traffic(c, g, true, viewing);
  for (let i = 0; i < 22; i++) {
    const x = (((i * 63 + g.time * 29 - g.camera * 0.4) % 990) + 990) % 990;
    const y = ((i * 43 + g.time * 21) % 486) + 6 * Math.cos(i * 2 + g.time * 2);
    box(c, i % 3 ? "#ffe5a8" : "#c8593e", x, y, 5, 2);
    box(c, i % 3 ? "#d6a653" : "#ffad76", x + 2, y - 2, 3, 2);
  }
}
export function badge(
  c: Ctx,
  text: string,
  x: number,
  y: number,
  color: string,
) {
  c.save();
  c.font = 'bold 16px "Song",serif';
  c.textAlign = "center";
  const w = c.measureText(text).width + 24;
  const mid = Math.min(948 - w / 2, Math.max(w / 2 + 12, x));
  box(c, "#241d19de", mid - w / 2, y - 18, Math.round(w), 27);
  box(c, color, mid - w / 2, y + 8, Math.round(w), 1);
  c.fillStyle = color;
  c.fillText(text, mid, y + 1);
  c.restore();
}

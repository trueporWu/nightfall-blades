import { Effects } from "../fx";
import { bladeSound, sound } from "../sound";
import { drawFoe } from "./foes";
import { drawHero } from "./hero";
import { Game, GROUND, warningReach, type Shot } from "./game";
import { badge, drawScene, elevation, foreground } from "./scene";
import { route } from "./route";

type Ctx = CanvasRenderingContext2D;

function shadow(c: Ctx, x: number, y: number, r: number) {
  c.fillStyle = "#1d13166e";
  c.beginPath();
  c.ellipse(x, y, r, 6, 0, 0, Math.PI * 2);
  c.fill();
}

function projectile(c: Ctx, s: Shot, cam: number, y: number) {
  c.save();
  c.translate(s.x - cam, y);
  c.rotate(Math.atan2(s.vy, s.vx));
  c.fillStyle = "#fff6b6bb";
  c.fillRect(-41, -1, 40, 3);
  if (s.kind === 2) {
    c.fillStyle = "#362427";
    c.fillRect(-24, -3, 44, 6);
    c.fillStyle = "#f1b455";
    c.fillRect(-23, -1, 40, 2);
    c.fillStyle = "#c92d1b";
    c.fillRect(-26, -5, 12, 4);
    c.fillRect(-26, 1, 12, 4);
    c.fillStyle = "#542932";
    c.beginPath();
    c.moveTo(7, -8);
    c.lineTo(23, 0);
    c.lineTo(7, 8);
    c.fill();
    c.fillStyle = "#f9f1c4";
    c.fillRect(9, -2, 8, 4);
  } else {
    c.rotate(s.age * 16);
    c.fillStyle = "#fbe1a4";
    c.strokeStyle = "#532b21";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, 10);
    c.arc(0, 10, 26, -2.8, -0.35);
    c.closePath();
    c.fill();
    c.stroke();
    for (let i = 0; i < 6; i++) {
      const a = -2.8 + i * 0.48;
      c.beginPath();
      c.moveTo(0, 10);
      c.lineTo(Math.cos(a) * 23, 10 + Math.sin(a) * 23);
      c.stroke();
    }
    c.strokeStyle = "#b4301a";
    c.lineWidth = 4;
    c.beginPath();
    c.arc(0, 10, 21, -2.8, -0.35);
    c.stroke();
  }
  c.restore();
}

export class Fight {
  fx = new Effects();
  private shake = 0;
  private stepAt = 0;
  private labels: {
    x: number;
    y: number;
    time: number;
    value: string;
    color: string;
  }[] = [];

  private cracks: { x: number; y: number; radius: number; time: number }[] = [];
  private chain = 0;
  private lastHit = -2;
  private moveName = "";
  constructor(readonly game: Game) {}

  update(dt: number) {
    const g = this.game,
      h = g.hero;
    this.fx.step(dt);
    this.shake = Math.max(0, this.shake - 35 * dt);
    this.labels = this.labels.filter((l) => g.time - l.time < 0.61);
    this.cracks = this.cracks.filter((mark) => g.time - mark.time < 2);
    if (
      h.grounded &&
      Math.abs(h.vx) > 100 &&
      !h.hurt &&
      !h.dodge &&
      g.time >= this.stepAt
    ) {
      sound("step", h.x - g.camera);
      this.stepAt = g.time + 0.165;
    }
    if (g.time - this.lastHit > 1.16) this.chain = 0;
    for (const ev of g.events) {
      const { dir } = ev,
        y = ev.y + ev.depth + elevation(g, ev.x),
        x = ev.x - g.camera;
      switch (ev.type) {
        case "swing":
          if (ev.move.weapon === "fist") sound("dash", x);
          else
            bladeSound(
              "swing",
              ev.move.weapon === "blade" ? 0 : 1,
              ev.move.index,
              x,
            );
          break;
        case "strike": {
          const fx = ev.move.strikes[0].effect;
          this.fx.add(
            fx.trail,
            x + fx.offset.x * dir,
            y + fx.offset.y,
            dir,
            fx.color,
            undefined,
            fx.options,
          );
          break;
        }
        case "hurt":
          sound("hurt", x);
          this.shake = 4;
          this.chain = 0;
          this.fx.add("blunt", x, y + 48, dir);
          this.labels.push({
            x: ev.x,
            y: y - 63,
            time: g.time,
            value: "−" + ev.damage,
            color: "#ff8162",
          });
          break;
        case "hit": {
          const strike = ev.move.strikes[0],
            fx = strike.effect;
          this.fx.add(
            fx.impact,
            x + fx.impactOffset.x * dir,
            y + 60 + fx.impactOffset.y,
            dir,
            fx.color,
            fx.impactAge,
          );
          if (ev.move.weapon === "fist")
            sound(strike.launch ? "heavy" : "hurt", x);
          else
            bladeSound(
              "hit",
              ev.move.weapon === "blade" ? 0 : 1,
              ev.move.index,
              x,
              true,
            );
          this.shake = Math.max(this.shake, strike.impulse * 0.6);
          this.labels.push({
            x: ev.x,
            y: y - 64,
            time: g.time,
            value: String(ev.damage),
            color: strike.launch ? "#ffcd3f" : "#fff9d7",
          });
          this.moveName = ev.move.label.split(" · ").pop()!;
          this.lastHit = g.time;
          this.chain++;
          break;
        }
        case "crack":
          this.cracks.push({ x: ev.x, y, radius: ev.radius, time: g.time });
          this.shake = 7;
          this.fx.add("slam", x, y, dir, 1, 0, { reach: ev.radius * 0.75 });
          sound("stone", x);
          break;
        case "block":
          this.fx.add("block", x, y, dir);
          sound("guard", x);
          this.chain = 0;
          this.labels.push({
            x: ev.x,
            y: y - 135,
            time: g.time,
            value: "格挡",
            color: "#8cf6ef",
          });
          break;
        case "rage":
          sound("charge", x);
          this.labels.push({
            x: ev.x,
            y: y - 150,
            time: g.time,
            value: "变招",
            color: "#ffd66c",
          });
          break;
        case "enemy":
          sound([1, 4, 5].includes(ev.kind) ? "dash" : "swift", x);
          break;
        case "heal":
          this.fx.add("heal", x, y);
          sound("heal", x);
          break;
        case "jump":
        case "land":
        case "dodge":
          this.fx.add("dust", x, y, dir);
          sound(ev.type === "dodge" ? "dash" : ev.type, x);
          break;
        case "death":
          sound("land", x);
          break;
        case "boss":
          sound("leader", x);
          break;
        case "clear":
          sound(g.status === "won" ? "win" : "pickup", x);
          break;
      }
    }
  }
  draw(c: Ctx) {
    const g = this.game,
      h = g.hero,
      cam = Math.round(g.camera);
    c.save();
    c.imageSmoothingEnabled = false;
    c.fillStyle = "#211b17";
    c.fillRect(0, 0, 960, 540);
    if (
      this.shake > 1 &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      c.translate(
        Math.round(Math.sin(g.time * 94) * this.shake),
        Math.round(Math.cos(g.time * 132) * this.shake * 0.6),
      );
    }
    drawScene(c, g);
    for (const mark of this.cracks) {
      c.save();
      c.globalAlpha = Math.min(1, (2 + mark.time - g.time) * 3);
      c.strokeStyle = "#281d1c";
      c.lineWidth = 3;
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        c.beginPath();
        c.moveTo(mark.x - cam, mark.y);
        for (let j = 1; j <= 5; j++)
          c.lineTo(
            mark.x - cam + ((mark.radius * j) / 5) * Math.cos(a),
            mark.y + j * 3 * Math.sin(a) + (j % 2) * 4,
          );
        c.stroke();
      }
      c.restore();
    }
    this.fx.draw(c, true);
    const drawPlayer = () => {
      const x = h.x - cam,
        y = h.y + h.depth + elevation(g, h.x);
      shadow(c, x, y + (h.grounded ? 0 : GROUND - h.y), h.grounded ? 44 : 27);
      const pose = !h.hp
        ? "dead"
        : h.hurt
          ? "hurt"
          : h.dodge
            ? "dodge"
            : !h.grounded
              ? h.vy < 0
                ? "rise"
                : "fall"
              : Math.abs(h.vx) + Math.abs(h.vDepth) > 1
                ? "run"
                : "idle";
      if (h.dodge) {
        for (let j = 3; j > 0; j--) {
          c.globalAlpha = 0.33 / j;
          drawHero(c, h.weapon, x - h.dir * j * 23, y, h.dir, "dodge", g.time);
        }
      }
      c.globalAlpha =
        h.invuln && !h.dodge && Math.floor(g.time * 17) % 2 ? 0.5 : 1;
      drawHero(
        c,
        h.weapon,
        x,
        y,
        h.dir,
        pose,
        g.time,
        h.attack?.move,
        h.attack?.age,
      );
      c.globalAlpha = 1;
    };
    const sorted = [...g.foes].sort((a, b) => a.depth - b.depth);
    let painted = false;
    for (const f of sorted) {
      const x = f.x - cam;
      if (x < -180 || x > 1140) continue;
      if (!painted && f.depth > h.depth) {
        drawPlayer();
        painted = true;
      }
      const y = f.y + f.depth + elevation(g, f.x);
      const top = y - (f.boss ? 159 : 135);
      shadow(
        c,
        x,
        y + (f.airborne || f.vy ? GROUND - f.y : 0),
        f.boss ? 51 : 38,
      );
      if (f.pose === "wind") {
        const w = warningReach(f) * f.dir;
        const depth = f.kind === 2 || f.kind === 5 ? f.aim.depth - f.depth : 0;
        const dy = elevation(g, f.x + w) - elevation(g, f.x) + depth;
        c.save();
        c.translate(x, y);
        c.transform(1, dy / w, 0, 1, 0, 0);
        c.fillStyle = "#b8292052";
        c.fillRect(0, -5, w, 8);
        c.fillStyle = "#ffdda6";
        c.fillRect(0, -6, w * f.phase, 3);
        c.fillStyle = "#d22c1a";
        c.fillRect(0, -4, w * f.phase, 4);
        c.restore();
        badge(c, f.tactic === "counter" ? "反击" : "!", x, top - 18, "#ff9666");
      } else if (f.tactic === "guard") {
        badge(c, "架势", x, top - 18, "#86f4fa");
      }
      drawFoe(c, f, x, y);
      if (f.hp && !f.boss) {
        c.fillStyle = "#26171a";
        c.fillRect(x - 31, top, 62, 8);
        c.fillStyle = "#fb7753";
        c.fillRect(x - 29, top + 2, Math.ceil((f.hp / f.maxHp) * 58), 4);
      }
    }
    if (!painted) drawPlayer();
    const x = h.x - cam;
    if (
      !g.locked &&
      !g.wave &&
      !h.attack &&
      h.grounded &&
      h.hp === h.maxHp &&
      x > 665
    ) {
      badge(
        c,
        "← 向左行进",
        x,
        h.y + h.depth + elevation(g, h.x) - 145 + Math.sin(g.time * 4) * 3,
        "#ffe5a1",
      );
    } else if (
      !g.locked &&
      g.wave > 0 &&
      g.status === "play" &&
      g.foes[0]?.x < cam
    ) {
      badge(c, "◀  前行", 62, 220 + Math.sin(g.time * 5) * 4, "#ffe5a1");
    }
    for (const shot of g.shots)
      projectile(c, shot, cam, shot.y + shot.depth + elevation(g, shot.x));
    this.fx.draw(c, false);
    foreground(c, g);
    for (const l of this.labels) {
      const t = g.time - l.time;
      c.save();
      c.font = "bold 24px Georgia,serif";
      c.textAlign = "center";
      c.globalAlpha = Math.min(1, (0.61 - t) * 5);
      c.lineWidth = 4;
      c.strokeStyle = "#2d1316";
      c.strokeText(l.value, l.x - cam, l.y - t * 90);
      c.fillStyle = l.color;
      c.fillText(l.value, l.x - cam, l.y - t * 90);
      c.restore();
    }
    if (this.chain > 0)
      badge(
        c,
        this.moveName + (this.chain > 1 ? "  × " + this.chain : ""),
        100,
        104,
        "#ffda8b",
      );
    if (g.time < 4 && !g.locked && !g.wave) {
      badge(c, route[g.level].clue, 480, 109, "#fff0c6");
    }
    c.restore();
  }
}

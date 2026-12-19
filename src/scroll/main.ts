import "./scroll.css";
import { muted, scoreMode, sound, toggle, unlock } from "../sound";
import { Game, DODGE_COOLDOWN, type Input, type Style } from "./game";
import { arms, loadFoes } from "./foes";
import { loadHero } from "./hero";
import { loadScene, vista } from "./scene";
import { createGallery } from "./gallery";
import { Fight } from "./fight";
import { decorate, icon } from "./icons";
import { chapter, labels, location, route, styles } from "./route";

const el = (id: string) => document.getElementById(id)!;
const canvas = el("world") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
ctx.scale(2, 2);
const screen = el("screen");
const progressKey = "bianjing.scroll.v1";
const completed = new Set<number>();
let weapon: Style = "blade";
try {
  const save = JSON.parse(localStorage.getItem(progressKey) ?? "{}");
  if (styles.includes(save.weapon)) weapon = save.weapon;
  route.forEach((_, i) => {
    if (save.cleared?.includes(i)) completed.add(i);
  });
} catch {
  /* Storage is optional. Invalid or blocked data should not prevent play. */
}
function save() {
  try {
    localStorage.setItem(
      progressKey,
      JSON.stringify({ weapon, cleared: [...completed] }),
    );
  } catch {}
}
function nextLevel() {
  return Math.max(
    0,
    route.findIndex((_, i) => !completed.has(i)),
  );
}

decorate();
let fight: Fight;
let view: "home" | "play" | "appreciate" = "home";
let dialog: "levels" | "guide" | "pause" | "result" | null = null;
let inspecting = false;
let loaded = false;
let pending: (() => void) | undefined;
let beat = 0;
let resultDelay = 0;
const keys = new Set<string>();
const fingers = new Map<number, string>();
let taps: Input = {};
function resetInput() {
  keys.clear();
  fingers.clear();
  taps = {};
  document
    .querySelectorAll(".pressed")
    .forEach((b) => b.classList.remove("pressed"));
}
function ready(action: () => void) {
  if (loaded) action();
  else {
    pending = action;
    el("loading").hidden = false;
  }
}
Promise.all([loadHero(), loadFoes(), loadScene()])
  .then(() => {
    loaded = true;
    el("loading").hidden = true;
    pending?.();
    pending = undefined;
  })
  .catch((err) => {
    console.error(err);
    el("loading").hidden = false;
    el("loading").innerHTML =
      '画卷载入失败　<button class="action">重新载入</button>';
    el("loading").querySelector("button")!.onclick = () =>
      window.location.reload();
  });

function go(to: typeof view) {
  resetInput();
  view = to;
  screen.dataset.view = to;
  for (const id of ["play", "appreciate", "home"]) el(id).hidden = id !== to;
  el("back").hidden = to !== "appreciate";
  dialog = null;
  el("veil").hidden = true;
  el("world").hidden = to !== "play";
  el("start").innerHTML =
    icon("swords") +
    (completed.size && completed.size < 10 ? "继续闯关" : "开始游戏");
  if (to !== "play") scoreMode("menu");
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
}
go("home");
function launch(i: number) {
  ready(() => {
    go("play");
    unlock();
    sound("bell");
    fight = new Fight(new Game(i, weapon));
    beat = -1;
    resultDelay = 0;
    el("chapter").textContent = chapter(i);
    el("place").textContent = route[i].place;
    canvas.dataset.level = String(i + 1);
    updateHud();
    fight.draw(ctx);
  });
}
function updateHud() {
  const g = fight.game,
    h = g.hero;
  if (weapon !== h.weapon) {
    weapon = h.weapon;
    save();
  }
  const focused = g.foes.find((f) => f.boss && f.hp > 0);
  const boss = focused && g.locked ? focused : undefined;
  const state = [
    g.level,
    h.hp,
    h.weapon,
    g.wave,
    g.locked,
    g.kills,
    boss?.hp,
    g.status,
  ].join("/");
  if (canvas.dataset.state !== state) {
    canvas.dataset.state = state;
    el("hp").textContent = h.hp + " / " + h.maxHp;
    el("health").style.width = (100 * h.hp) / h.maxHp + "%";
    el("weapon").textContent = labels[h.weapon];
    el("dots").innerHTML = Array.from(
      { length: g.waves },
      (_, i) =>
        '<i class="' +
        (i < g.wave ? "past" : i === g.wave ? "now" : "") +
        '"></i>',
    ).join("");
    el("leader").hidden = !boss;
    if (boss) {
      el("enemy").textContent =
        route[g.level].boss +
        "　·　" +
        arms[boss.kind] +
        (boss.angry ? "　·　变招" : "");
      el("leader").querySelector("i")!.style.width =
        (100 * boss.hp) / boss.maxHp + "%";
    }
    el("status").textContent =
      chapter(g.level) +
      "　" +
      route[g.level].place +
      "　" +
      labels[h.weapon] +
      "　气血 " +
      h.hp +
      "　击败 " +
      g.kills +
      " 人" +
      (boss ? "　首领 " + route[g.level].boss + "　气血 " + boss.hp : "");
  }
  const scene = boss ? 2 : g.locked ? 1 : 0;
  if (scene !== beat) {
    beat = scene;
    scoreMode(
      (["explore", "combat", "boss"] as const)[scene],
      g.level < 2 ? 0 : g.level < 6 ? 1 : 2,
    );
  }
  el("energy").style.width = 100 * (1 - h.cooldown / DODGE_COOLDOWN) + "%";
  canvas.dataset.motion = h.attack
    ? h.attack.move.id
    : !h.grounded
      ? "jump"
      : h.dodge
        ? "dodge"
        : h.vx || h.vDepth
          ? "run"
          : "idle";
}
function panel(
  id: NonNullable<typeof dialog>,
  title: string,
  html: string,
  actions: [string, () => void][] = [],
) {
  resetInput();
  dialog = id;
  el("veil").hidden = false;
  el("heading").textContent = title;
  el("body").innerHTML = html;
  el("close").hidden = id === "result";
  if (actions.length) {
    const line = document.createElement("div");
    line.className = "actions";
    actions.forEach(([label, fn], index) => {
      const button = document.createElement("button");
      button.className = index === 0 ? "action primary" : "action";
      button.textContent = label;
      button.onclick = fn;
      line.append(button);
    });
    el("body").append(line);
  }
  if (view === "play") {
    scoreMode(id === "result" ? "result" : "pause");
    beat = -1;
  }
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur();
}
function close() {
  if (inspecting) {
    inspecting = false;
    go("play");
    beat = -1;
    return;
  }
  if (dialog === "result" || view === "appreciate") go("home");
  else if (dialog) {
    dialog = null;
    el("veil").hidden = true;
    resetInput();
  } else if (view === "play") pause();
}
function pause() {
  if (dialog || fight.game.status !== "play") return;
  const i = fight.game.level;
  panel(
    "pause",
    "暂停",
    "<p>" +
      chapter(i) +
      "　" +
      route[i].place +
      "</p><p>" +
      route[i].clue +
      "</p>",
    [
      ["继续游戏", close],
      ["重试本关", () => launch(i)],
      ["返回标题", () => go("home")],
    ],
  );
}
function result() {
  const g = fight.game,
    i = g.level;
  const won = g.status === "won",
    all = completed.size === route.length;
  const actions: [string, () => void][] = [];
  if (won && !all && i < route.length - 1)
    actions.push(["下一关", () => launch(i + 1)]);
  else if (won && !all) actions.push(["继续闯关", () => launch(nextLevel())]);
  else if (won) actions.push(["长卷鉴赏", gallery]);
  actions.push(["重试本关", () => launch(i)], ["返回标题", () => go("home")]);
  panel(
    "result",
    won ? (all ? "十关全胜" : "过关") : "落败",
    "<p>" +
      chapter(i) +
      "　" +
      route[i].place +
      "　·　" +
      route[i].boss +
      "「" +
      arms[i] +
      "」</p>" +
      "<p>击败 " +
      g.kills +
      " 人　·　历时 " +
      Math.round(g.time) +
      " 秒　·　已通 " +
      completed.size +
      " / 10 关</p><p>" +
      (won
        ? all
          ? "赈粮归仓，汴河两岸又响起了叫卖声。"
          : i < 9
            ? route[i + 1].clue
            : "高擎岳已败，仍有未平的路段。"
        : "留意红色预警，跳起或闪避后再还击。") +
      "</p>",
    actions,
  );
}

el("levels").onclick = () =>
  ready(() => {
    panel("levels", "关卡选择", '<div class="levels"></div>');
    const list = document.querySelector(".levels")!;
    route.forEach(({ place, boss }, i) => {
      const button = document.createElement("button");
      button.innerHTML =
        '<canvas width="240" height="112"></canvas><small>' +
        chapter(i) +
        "</small><b>" +
        place +
        "</b><span>" +
        boss +
        " · " +
        arms[i] +
        "</span>" +
        (completed.has(i) ? "<em>已通</em>" : "");
      const c = button.querySelector("canvas")!.getContext("2d")!;
      vista(c, i, 0.5, 240, 112);
      button.onclick = () => launch(i);
      list.append(button);
    });
  });
el("help").onclick = () => {
  const keys = [
    ["沿街 / 前后走位", "A D W S"],
    ["起跳", "空格"],
    ["轻击 · 长按连招", "F"],
    ["独立重击", "G"],
    ["无敌闪避", "Shift"],
    ["切换刀 / 剑 / 拳", "1 2 3"],
    ["暂停 / 继续", "Esc"],
    ["原画与像素图对照", "V"],
  ];
  panel(
    "guide",
    "操作指南",
    '<p>从右向左追查失窃的赈粮，清敌后继续入城。</p><div class="guide">' +
      keys
        .map(
          ([label, buttons]) =>
            "<div>" +
            label +
            "<span>" +
            buttons
              .split(" ")
              .map((key) => "<kbd>" + key + "</kbd>")
              .join("") +
            "</span></div>",
        )
        .join("") +
      "</div><p>跳过货垛，跃上棚顶取药。红线亮起时，跳跃或闪避。</p><p>敌人亮出架势，用重击破防或绕到背后。侧移可避开箭和飞扇。</p>",
    [["知道了", close]],
  );
};

const album = createGallery();
function gallery(level?: number) {
  ready(() => {
    inspecting = false;
    go("appreciate");
    el("back").setAttribute("aria-label", "返回标题");
    if (level === undefined) album.open();
    else album.open(location(level, 0.5), level);
  });
}
el("gallery").onclick = () => gallery();
function openGalleryLink() {
  const match = /^#gallery(?:\/(10|[1-9]))?$/.exec(window.location.hash);
  if (match && view === "home")
    gallery(match[1] ? Number(match[1]) - 1 : undefined);
}
window.addEventListener("hashchange", openGalleryLink);
openGalleryLink();
function inspect() {
  if (dialog || view !== "play") return;
  const g = fight.game;
  inspecting = true;
  go("appreciate");
  scoreMode("pause");
  el("back").setAttribute("aria-label", "返回战斗");
  album.open(
    location(g.level, 1 - g.camera / (g.width - 960)),
    g.level,
    g.time,
  );
}
el("compare").onclick = inspect;
el("start").onclick = () => launch(nextLevel());
el("pause").onclick = pause;
el("close").onclick = el("back").onclick = close;
function audio() {
  el("audio").innerHTML = icon(muted ? "mute" : "audio");
  el("audio").setAttribute("aria-label", muted ? "打开声音" : "静音");
}
audio();
el("audio").onclick = () => {
  toggle();
  audio();
  sound("menu");
};
if (!document.fullscreenEnabled) el("fullscreen").hidden = true;
el("fullscreen").onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
};
document.onfullscreenchange = () => {
  const full = !!document.fullscreenElement;
  el("fullscreen").innerHTML = icon(full ? "shrink" : "expand");
  el("fullscreen").setAttribute("aria-label", full ? "退出全屏" : "全屏");
};

function press(action: string) {
  if (action === "change")
    taps.weapon = styles[(styles.indexOf(weapon) + 1) % 3];
  if (
    action === "jump" ||
    action === "dodge" ||
    action === "light" ||
    action === "heavy"
  )
    taps[action] = true;
}
const controls: Record<string, string> = {
  KeyA: "left",
  ArrowLeft: "left",
  KeyD: "right",
  ArrowRight: "right",
  KeyW: "away",
  KeyS: "near",
  ArrowDown: "near",
  Space: "jump",
  ArrowUp: "away",
  KeyF: "light",
  KeyJ: "light",
  KeyG: "heavy",
  KeyK: "heavy",
  ShiftLeft: "dodge",
  ShiftRight: "dodge",
  KeyL: "dodge",
  KeyQ: "change",
};
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
  if (e.code === "KeyV" && !e.repeat) {
    if (inspecting) close();
    else inspect();
    return;
  }
  if (e.code === "Escape") {
    if (!e.repeat) close();
    return;
  }
  if (view === "appreciate") {
    if (["ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
      album.nudge(e.code === "ArrowLeft" ? -1 : 1);
    }
    return;
  }
  if (e.code === "Enter" && !(e.target instanceof HTMLButtonElement)) {
    if (!e.repeat) {
      if (dialog) el("body").querySelector("button")?.click();
      else if (view === "home") el("start").click();
      else pause();
    }
    return;
  }
  if (view !== "play" || dialog) return;
  const action = controls[e.code];
  if (action) {
    e.preventDefault();
    if (!e.repeat) press(action);
    keys.add(e.code);
  }
  if (/^Digit[123]$/.test(e.code))
    taps.weapon = styles[Number(e.code.slice(-1)) - 1];
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
for (const b of document.querySelectorAll<HTMLElement>("[data-hold]")) {
  b.onpointerdown = (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    const action = b.dataset.hold!;
    fingers.set(e.pointerId, action);
    b.classList.add("pressed");
    press(action);
  };
  b.onlostpointercapture = (e) => {
    fingers.delete(e.pointerId);
    b.classList.remove("pressed");
  };
}
function read(): Input {
  const held = new Set([
    ...Array.from(keys, (k) => controls[k]),
    ...fingers.values(),
  ]);
  const input = {
    ...taps,
    axis: Number(held.has("right")) - Number(held.has("left")),
    depth: Number(held.has("near")) - Number(held.has("away")),
    light: taps.light || held.has("light"),
    heavy: taps.heavy || held.has("heavy"),
  };
  taps = {};
  return input;
}
window.addEventListener("blur", () => {
  resetInput();
  if (view === "play" && !dialog) pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && view === "play" && !dialog) pause();
});
let last = performance.now();
function tick(now: number) {
  const dt = Math.min(0.055, (now - last) / 1000);
  last = now;
  if (view === "appreciate") album.paint(now);
  if (view === "play" && !dialog && dt > 0) {
    const g = fight.game;
    if (g.status === "play") {
      g.step(dt, read());
      fight.update(dt);
      updateHud();
      if (fight.game.status === "won") {
        completed.add(g.level);
        save();
      }
    } else {
      resultDelay += dt;
      if (resultDelay > 0.5) result();
    }
    fight.draw(ctx);
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

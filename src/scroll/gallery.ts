import { galleryMap, location, route, sectionAt, silkStop } from "./route";
import { Game } from "./game";
import { drawScene, foreground, scan } from "./scene";

export function createGallery() {
  const el = (id: string) => document.getElementById(id)!;
  const paper = el("unroll");
  const original = el("original") as HTMLImageElement;
  const range = el("appreciate").querySelector("input")!;
  const strip = el("strip");
  original.src = scan.src;

  // Only one horizontal scroll offset. Each visible section uses the same
  // live scenery passes and game coordinates as its playable counterpart.
  // The display games are never stepped and cannot alter a paused fight.
  const stages = route.map((_, i) => {
    const left = silkStop(i + 1);
    const right = silkStop(i);
    const panel = document.createElement("div");
    panel.style.left = left * 100 + "%";
    panel.style.width = (right - left) * 100 + "%";
    const view = document.createElement("canvas");
    view.width = 960;
    view.height = 540;
    panel.append(view);
    strip.prepend(panel);
    return { left, right, view, scene: new Game(i) };
  });
  let lastPaint = 0;
  let focus = 1;
  let start = 0;
  let leftEdge = 1;
  let rightEdge = 1;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  function paint(now: number, force = false) {
    if (!force && (still.matches || now - lastPaint < 1000 / 24)) return;
    lastPaint = now;
    for (const { left, right, scene, view } of stages) {
      if (right < leftEdge || left > rightEdge) continue;
      const progress =
        (focus - location(scene.level, 1)) /
        (location(scene.level, 0) - location(scene.level, 1));
      scene.camera = Math.max(0, Math.min(1, progress)) * (scene.width - 960);
      scene.time = still.matches ? 0 : (now - start) / 1000;
      const c = view.getContext("2d")!;
      c.imageSmoothingEnabled = false;
      drawScene(c, scene, true);
      foreground(c, scene, true);
    }
  }
  const travel = () => Math.max(1, paper.scrollWidth - paper.clientWidth);
  let positions = galleryMap(0);
  function scroll(to: number) {
    range.value = String(Math.round(to));
    const t = range.valueAsNumber / 10000;
    paper.scrollLeft = t * travel();
    leftEdge = paper.scrollLeft / paper.scrollWidth;
    rightEdge = leftEdge + paper.clientWidth / paper.scrollWidth;
    focus = positions.toCamera(t);
    const i = sectionAt(focus);
    paint(performance.now(), true);
    const title = route[i].place;
    el("caption").textContent = title;
    range.setAttribute(
      "aria-valuetext",
      title + "，距卷首 " + Math.round((1 - t) * 100) + "%",
    );
  }
  function position(at: number, level?: number) {
    positions = galleryMap(paper.clientWidth / paper.scrollWidth);
    let value = positions.toSlider(at) * 10000;
    if (level !== undefined) {
      // Round inwards so entering from an exact checkpoint never flashes
      // the previous scene's name on the shared boundary.
      const lo = Math.ceil(10000 * positions.toSlider(location(level, 1)));
      const hi = Math.floor(10000 * positions.toSlider(location(level, 0)));
      value = Math.max(lo, Math.min(hi, value));
    }
    scroll(value);
  }
  function open(at = 1, level?: number, time = 0) {
    start = performance.now() - time * 1000;
    position(at, level);
  }
  let grab: { id: number; x: number; from: number } | null = null;
  paper.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    paper.setPointerCapture(e.pointerId);
    grab = { id: e.pointerId, x: e.clientX, from: range.valueAsNumber };
  };
  paper.onpointermove = (e) => {
    if (grab?.id === e.pointerId)
      scroll(grab.from + ((grab.x - e.clientX) * 10000) / travel());
  };
  paper.onlostpointercapture = () => (grab = null);
  paper.onwheel = (e) => {
    e.preventDefault();
    const delta =
      Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
    const scale =
      e.deltaMode === 0 ? 1 : e.deltaMode === 1 ? 18 : paper.clientWidth;
    scroll(range.valueAsNumber + (delta * scale * 10000) / travel());
  };
  range.oninput = () => scroll(range.valueAsNumber);
  new ResizeObserver(() => {
    if (paper.clientWidth) position(focus, sectionAt(focus));
  }).observe(paper);
  el("end").onclick = () => scroll(0);
  el("begin").onclick = () => scroll(10000);
  return {
    open,
    paint,
    nudge: (dir: number) => scroll(range.valueAsNumber + dir * 55),
  };
}

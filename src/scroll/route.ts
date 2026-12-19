// The painting unrolls from the right. Percentages locate scenes in the
// scan, not distances in the playable world. A single window straddles
// every boundary, so the next stage resumes on precisely the same view.
export const route = [
  {
    place: "郊野春行",
    boss: "柴九",
    clue: "城郊驮队遇劫，沿柳堤追查失窃的赈粮。",
  },
  {
    place: "柳堤驿路",
    boss: "陆长青",
    clue: "驿卒认出粮袋上的漕印，指向河畔的脚店。",
  },
  {
    place: "汴水初渡",
    boss: "韩青羽",
    clue: "弓手封了渡口，翻过货垛，寻找运粮船。",
  },
  {
    place: "漕舟竞发",
    boss: "燕三娘",
    clue: "空船吃水却深，暗舱里藏着半本运单。",
  },
  {
    place: "虹桥风波",
    boss: "石破山",
    clue: "桥下船夫遥指北岸，另一半运单就在桥头。",
  },
  {
    place: "桥头百货",
    boss: "白砚秋",
    clue: "两页运单的印记相合，去脚行找掌柜。",
  },
  { place: "十字街口", boss: "秦朔", clue: "脚行换了车马，沿着新辙追到城外。" },
  {
    place: "东角子门",
    boss: "柳双飞",
    clue: "城门即将落锁，拦下携假印入城的信使。",
  },
  {
    place: "市楼寻踪",
    boss: "沈孤舟",
    clue: "假印藏在酒旗之下，真账却已送往长街。",
  },
  {
    place: "汴京长街",
    boss: "高擎岳",
    clue: "打败私吞赈粮的武将，让粮车重回百姓手里。",
  },
] as const;
export const numerals = "一二三四五六七八九十";
export const chapter = (i: number) => "第" + numerals[i] + "关";
export const styles = ["blade", "sword", "fist"] as const;
export const labels = { blade: "刀", sword: "剑", fist: "拳" };
// Window positions as fractions of the total *travel* (excluding the viewport).
const stops = [
  1, 0.894, 0.781, 0.678, 0.573, 0.489, 0.405, 0.298, 0.201, 0.112, 0,
];
export function location(level: number, progress: number) {
  return (
    stops[level] +
    (stops[level + 1] - stops[level]) * Math.max(0, Math.min(1, progress))
  );
}

// Stops measure the travel of a 16:9 camera. Convert those to positions
// on the full painting. In the gallery, the first and last scene extend
// to the mount and the viewport centre stops half a screen from each end.
const frame = 16 / 9 / (15366 / 720);
export function silkStop(i: number) {
  if (i === 0) return 1;
  if (i === route.length) return 0;
  return frame / 2 + stops[i] * (1 - frame);
}

// Piecewise linear map between the battle camera and the shared slider.
// The inner boundaries stay fixed on the silk at every screen size.
export function galleryMap(visibleFraction: number) {
  const edge = visibleFraction / 2;
  const slider = stops.map((_, i) =>
    i === 0 || i === route.length
      ? stops[i]
      : (silkStop(i) - edge) / (1 - visibleFraction),
  );
  function project(t: number, from: number[], to: number[]) {
    if (t >= 1) return 1;
    if (t <= 0) return 0;
    const i = from.findIndex((point) => point < t);
    const u = (t - from[i]) / (from[i - 1] - from[i]);
    return to[i] + u * (to[i - 1] - to[i]);
  }
  return {
    toSlider: (t: number) => project(t, stops, slider),
    toCamera: (t: number) => project(t, slider, stops),
  };
}

// Neighbouring stages share an endpoint. Prefer the active stage on entry
// from a fight, including when the slider has rounded to the shared stop.
export function sectionAt(t: number, preferred?: number) {
  if (
    preferred !== undefined &&
    route[preferred] &&
    t <= stops[preferred] &&
    t >= stops[preferred + 1]
  )
    return preferred;
  const i = route.findIndex((_, i) => t >= stops[i + 1]);
  return i < 0 ? route.length - 1 : i;
}

// Height relative to the flat collision plane, shared by the deck and actors.
export function elevation(g: { level: number; width: number }, x: number) {
  if (g.level !== 4) return 0;
  const t = Math.min(1, Math.max(0, (x / g.width - 0.13) / 0.74));
  return -Math.round(76 * Math.sin(t * Math.PI) ** 2);
}

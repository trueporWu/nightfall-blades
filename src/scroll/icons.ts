const strokes = {
  swords:
    "M3 3l5 1 12 12-4 4L4 8z M15 20l5-5 M18.5 18.5 22 22 M13.5 7.5 16 5l5-2-1 5-3 3 M10 15l-5 5 M4 15l5 5 M5.5 18.5 2 22",
  mountain:
    "M2 19 10 5l8 14H2 M14 12l3-5 6 12h-5 M7 10l3 3 3-3 M5 5a1.6 1.6 0 1 0 0 .01",
  scroll:
    "M4 3h15a2 2 0 0 1 0 4h-2 M5 3a2 2 0 0 1 2 2v12 M17 5a2 2 0 0 1 2-2 M17 5v14a2 2 0 0 1-2 2H5a2 2 0 0 1 0-4h12 M9.5 8h5 M9.5 11h5 M9.5 14h3 M4 3a2 2 0 0 0 0 4h3",
  book: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14 M5 9h4 M5 12h3 M15 9h4 M15 12h3",
  close: "M5 5l14 14 M19 5 5 19",
  pause: "M8 5v14 M16 5v14",
  audio: "M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6 M19 5q6 7 0 14",
  mute: "M3 9h4l5-4v14l-5-4H3z M16 9l6 6 M16 15l6-6",
  expand: "M4 10V4h6 M14 4h6v6 M4 14v6h6 M14 20h6v-6",
  shrink: "M10 4v6H4 M20 10h-6V4 M4 14h6v6 M14 20v-6h6",
  left: "M14 5l-7 7 7 7",
};
export function icon(name: keyof typeof strokes) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="' +
    (name === "pause" ? 3.5 : 1.65) +
    '" fill="none"><path d="' +
    strokes[name] +
    '"/></svg>'
  );
}
export function decorate() {
  document
    .querySelectorAll<HTMLElement>("[data-icon]")
    .forEach((el) =>
      el.insertAdjacentHTML(
        "afterbegin",
        icon(el.dataset.icon as keyof typeof strokes),
      ),
    );
  for (let i = 0; i < 22; i++) {
    const petal = document.createElement("i");
    petal.style.cssText =
      "top:" +
      ((i * 23) % 91) +
      "%;animation-duration:" +
      ((i % 7) + 9) +
      "s;animation-delay:-" +
      i * 0.91 +
      "s";
    document.querySelector(".petals")!.append(petal);
  }
}

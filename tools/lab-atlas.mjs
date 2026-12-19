import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import sharp from "sharp";

// Recover the true cells from the transparent bands rather than a fixed grid:
// generated long punches and lunges can extend past their nominal column.
const { data, info } = await sharp("public/art/lab/fist.png")
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const { width, height } = info;
const opaque = (x, y) => data[(y * width + x) * 4 + 3] > 125;

function runs(length, occupied) {
  const spans = [];
  let start = -1;
  for (let i = 0; i <= length; i++) {
    if (i < length && occupied(i)) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      spans.push([start, i]);
      start = -1;
    }
  }
  return spans;
}

const rows = runs(height, (y) => {
  for (let x = 0; x < width; x++) if (opaque(x, y)) return true;
  return false;
});
assert.equal(rows.length, 2, "Expected two separated sprite rows");

const frames = [];
for (const [top, bottom] of rows) {
  const columns = runs(width, (x) => {
    for (let y = top; y < bottom; y++) if (opaque(x, y)) return true;
    return false;
  });
  assert.equal(columns.length, 4, "Expected four separated sprites per row");
  for (const [left, right] of columns) {
    let yMin = bottom;
    let yMax = top;
    for (let y = top; y < bottom; y++)
      for (let x = left; x < right; x++)
        if (opaque(x, y)) {
          yMin = Math.min(yMin, y);
          yMax = Math.max(yMax, y + 1);
        }
    // Retain a small antialiased margin without invading adjacent poses.
    const x0 = Math.max(0, left - 2);
    const y0 = Math.max(0, yMin - 2);
    frames.push([
      x0,
      y0,
      Math.min(width, right + 2) - x0,
      Math.min(height, yMax + 2) - y0,
    ]);
  }
}
writeFileSync("src/lab/fist-atlas.json", JSON.stringify(frames) + "\n");
console.log("Fist poses:", frames);

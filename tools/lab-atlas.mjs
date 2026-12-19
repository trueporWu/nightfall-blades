import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const weapon = process.argv[2] ?? "fist";
assert(
  ["fist", "sword", "sword-combo", "sword-run", "fist-run", "staff", "staff-run"].includes(weapon),
  "Expected fist, sword, sword-combo, sword-run, fist-run, staff or staff-run",
);
const output = `public/art/lab/${weapon}.png`;
const rowCount = 2;
const columnCount = weapon.endsWith("-run") ? 3 : 4;

// Long straight swords can project into the adjoining column. When given a
// source sheet, separate its alpha-connected figures and repack them
// with transparent gaps before calculating the normal atlas rectangles.
async function repack(source) {
  const { data, info } = await sharp(source)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const size = width * height;
  const ids = new Int32Array(size);
  const queue = new Int32Array(size);
  const components = [];
  let id = 0;
  for (let i = 0; i < size; i++) {
    if (ids[i] || data[4 * i + 3] <= 5) continue;
    let read = 0;
    let count = 1;
    let left = width;
    let top = height;
    let right = 0;
    let bottom = 0;
    ids[i] = ++id;
    queue[0] = i;
    while (read < count) {
      const p = queue[read++];
      const x = p % width;
      const y = Math.floor(p / width);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++)
        for (
          let nx = Math.max(0, x - 1);
          nx <= Math.min(width - 1, x + 1);
          nx++
        ) {
          const q = ny * width + nx;
          if (!ids[q] && data[4 * q + 3] > 5) {
            ids[q] = id;
            queue[count++] = q;
          }
        }
    }
    if (count > size / 200) components.push({ id, left, top, right, bottom });
  }
  assert.equal(
    components.length,
    rowCount * columnCount,
    "Unexpected number of character silhouettes",
  );
  components.sort((a, b) => a.top + a.bottom - b.top - b.bottom);
  const rows = Array.from({ length: rowCount }, (_, index) =>
    components
      .slice(index * columnCount, (index + 1) * columnCount)
      .sort((a, b) => a.left - b.left),
  );
  const gap = 12;
  const rowHeight = rows.map((row) =>
    Math.max(...row.map((r) => r.bottom - r.top)),
  );
  const packedWidth = Math.max(
    ...rows.map((row) =>
      row.reduce((sum, r) => sum + r.right - r.left + gap, gap),
    ),
  );
  const packedHeight = rowHeight.reduce(
    (sum, height) => sum + height,
    gap * (rowCount + 1),
  );
  const packed = Buffer.alloc(packedWidth * packedHeight * 4);
  let y = gap;
  for (const [rowIndex, row] of rows.entries()) {
    let x = gap;
    for (const r of row) {
      const destY = y + rowHeight[rowIndex] - (r.bottom - r.top);
      for (let sy = r.top; sy < r.bottom; sy++)
        for (let sx = r.left; sx < r.right; sx++) {
          const pixel = sy * width + sx;
          if (ids[pixel] !== r.id) continue;
          const dest =
            ((destY + sy - r.top) * packedWidth + x + sx - r.left) * 4;
          data.copy(packed, dest, pixel * 4, pixel * 4 + 4);
        }
      x += r.right - r.left + gap;
    }
    y += rowHeight[rowIndex] + gap;
  }
  await sharp(packed, {
    raw: { width: packedWidth, height: packedHeight, channels: 4 },
  })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile(output);
}

if (process.argv[3]) await repack(process.argv[3]);

// Recover the true cells from the transparent bands rather than a fixed grid:
// generated long punches and lunges can extend past their nominal column.
const { data, info } = await sharp(output)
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
assert.equal(
  rows.length,
  rowCount,
  "Unexpected number of separated sprite rows",
);

const frames = [];
for (const [top, bottom] of rows) {
  const columns = runs(width, (x) => {
    for (let y = top; y < bottom; y++) if (opaque(x, y)) return true;
    return false;
  });
  assert.equal(
    columns.length,
    columnCount,
    "Unexpected number of sprites per row",
  );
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
writeFileSync(`src/lab/${weapon}-atlas.json`, JSON.stringify(frames) + "\n");
console.log(`${weapon} poses:`, frames);

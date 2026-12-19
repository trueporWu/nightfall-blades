// node tools/scroll-texture.mjs /path/to/Alongtheriver_QingMing.jpg
// No trimming, flipping, extension or generative fill. Scale once for the
// browser texture limit. The in-game palette is applied by the renderer.
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";

const file = await readFile(process.argv[2]);
const digest = createHash("sha256").update(file).digest("hex");
if (
  digest !== "ad9ccd836874141c985c8db89589d7f6960719eda8281966646eb41a6ed02950"
)
  throw Error("Expected the full 38414 × 1800 Zhang Zeduan scan of 2014-08-27");
const result = await sharp(file)
  .resize({ height: 720 })
  .webp({ quality: 94, effort: 5 })
  .toFile("src/scroll/river.webp");
console.log(result);

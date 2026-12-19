import { defineConfig, mergeConfig } from "vite";
import gameConfig from "./vite.config.mjs";
import { cpSync, readFileSync, writeFileSync } from "node:fs";

// Keep the scroll, the attack lab and the upstream offline game independent.
export default defineConfig(
  mergeConfig(gameConfig, {
    base: "./",
    build: { outDir: "output/scroll", rollupOptions: { input: "scroll.html" } },
    plugins: [
      {
        name: "scroll-public-files",
        apply: "build",
        writeBundle({ dir }) {
          for (const file of ["audio", "foley.wav", "THIRD_PARTY_NOTICES.txt"])
            cpSync("public/" + file, dir + "/" + file, { recursive: true });
          cpSync("docs/scroll.md", dir + "/SCROLL.md");
          const notices = [
            "LICENSE",
            "ASSETS.md",
            "docs/scroll.md",
            "public/THIRD_PARTY_NOTICES.txt",
          ];
          writeFileSync(
            dir + "/NOTICES.txt",
            notices.map((file) => readFileSync(file, "utf8")).join("\n\n"),
          );
        },
      },
    ],
  }),
);

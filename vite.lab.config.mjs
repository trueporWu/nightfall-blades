import { defineConfig, mergeConfig } from "vite";
import gameConfig from "./vite.config.mjs";

// The attack lab has a separate HTML entry and output directory. Its
// experimental assets stay outside the release game's offline manifest.
export default defineConfig(
  mergeConfig(gameConfig, {
    base: "./",
    build: {
      outDir: "output/attack-lab",
      copyPublicDir: true,
      rollupOptions: { input: "lab.html" },
    },
  }),
);

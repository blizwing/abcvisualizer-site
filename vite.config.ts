import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

const page = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  build: {
    target: "es2022",
    // No inline scripts at all: the CSP only allows script-src 'self'.
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    sourcemap: false,
    rollupOptions: {
      // Two pages: "/" (no JavaScript) and "/adb/" (the USB wizard).
      input: { main: page("index.html"), adb: page("adb/index.html") },
    },
  },
});

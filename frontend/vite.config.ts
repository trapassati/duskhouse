import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// One minified ES module, written into the integration, so the repository can
// be installed as it is. Library mode is not used: it skips minification.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  define: { "process.env.NODE_ENV": JSON.stringify(mode) },
  build: {
    outDir: "../custom_components/duskhouse/frontend",
    emptyOutDir: true,
    target: "es2022",
    modulePreload: false,
    assetsInlineLimit: 100_000,
    rollupOptions: {
      input: "src/main.tsx",
      output: {
        format: "es",
        entryFileNames: "duskhouse-panel.js",
        codeSplitting: false,
      },
    },
  },
}));

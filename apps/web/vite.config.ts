import { defineConfig } from "vite";

export default defineConfig({
  server: {
    port: 5173,
    host: true,
    strictPort: true
  },
  preview: {
    port: 4173,
    host: true
  },
  build: {
    target: "es2022",
    outDir: "dist",
    sourcemap: true,
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: {
        manualChunks: {
          playcanvas: ["playcanvas"],
          colyseus: ["colyseus.js"]
        }
      }
    }
  }
});

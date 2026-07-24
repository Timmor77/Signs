import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  optimizeDeps: {
    include: ["react", "react-dom/client"],
    // L'optimiseur de deps ne sait pas relocaliser le .wasm d'onnxruntime :
    // on le sert directement depuis node_modules en developpement.
    exclude: ["onnxruntime-web"],
  },
  server: {
    host: "0.0.0.0",
    allowedHosts: ["terminal.local"],
    warmup: {
      clientFiles: ["./src/main.jsx"],
    },
    proxy: {
      "/api": "http://127.0.0.1:8000",
    },
  },
  plugins: [react()],
});

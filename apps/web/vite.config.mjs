import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // GitHub Pages sert le projet depuis /Signs/, pas depuis la racine. Le
  // workflow de deploiement passe BASE_PATH ; en local on reste a la racine.
  // Cote code, les assets se resolvent via import.meta.env.BASE_URL, qui suit
  // cette valeur automatiquement.
  base: process.env.BASE_PATH || "/",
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

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Politique de securite, ajoutee a la version publiee seulement (le serveur de
// developpement a besoin de scripts en ligne). `connect-src 'self'` est la
// ligne importante : meme en cas de bug ou de dependance malveillante, le
// navigateur refuse d'envoyer une image vers un autre serveur.
function contentSecurityPolicy() {
  const api = process.env.VITE_API_URL ? ` ${new URL(process.env.VITE_API_URL, "http://localhost").origin}` : "";
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "worker-src 'self' blob:",
    `connect-src 'self'${api}`,
    "img-src 'self' data: blob:",
    "media-src 'self' blob: mediastream:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  return {
    name: "signs-csp",
    apply: "build",
    transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" }],
  };
}

export default defineConfig({
  // GitHub Pages sert le projet depuis /Signs/, pas depuis la racine. Le
  // workflow de deploiement passe BASE_PATH ; en local on reste a la racine.
  // Cote code, les assets se resolvent via import.meta.env.BASE_URL, qui suit
  // cette valeur automatiquement.
  base: process.env.BASE_PATH || "/",
  optimizeDeps: {
    include: ["react", "react-dom/client", "@mediapipe/tasks-vision"],
  },
  server: {
    // Django n'accepte les ecritures que depuis ce port (CORS_ALLOWED_ORIGINS) :
    // sur un autre, la connexion passe mais la synchronisation est refusee.
    port: 4173,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: ["terminal.local"],
    warmup: {
      clientFiles: ["./src/main.jsx"],
    },
    proxy: {
      "/api": "http://127.0.0.1:8000",
    },
  },
  // Le moteur de reconnaissance tourne dans un worker qui charge MediaPipe a la
  // demande : il lui faut des modules ES.
  worker: { format: "es" },
  plugins: [react(), contentSecurityPolicy()],
});

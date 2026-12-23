// Routage par ancre (#/alphabet/F) : fonctionne sur un hebergement statique,
// donne une adresse a chaque ecran et rend le bouton Retour utile.
import { useSyncExternalStore } from "react";

export function parseHash(hash) {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const parts = path.split("/").filter(Boolean).map((part) => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
  return { page: parts[0] || "accueil", params: parts.slice(1), query: new URLSearchParams(query), key: hash || "#/" };
}

export const href = (...parts) => `#/${parts.filter(Boolean).map(encodeURIComponent).join("/")}`;

export function navigate(target, { replace = false } = {}) {
  if (replace) {
    window.history.replaceState(null, "", target);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else window.location.hash = target;
}

const subscribe = (listener) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};

export function useHash() {
  return useSyncExternalStore(subscribe, () => window.location.hash);
}

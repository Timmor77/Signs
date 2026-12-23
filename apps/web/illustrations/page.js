import "@fontsource-variable/bricolage-grotesque/opsz.css";
import { SCENES, paint } from "./scenes.js";

await document.fonts.load('800 100px "Bricolage Grotesque Variable"', "ABC");
const main = document.querySelector("main");
for (const [name, { title }] of Object.entries(SCENES)) {
  const canvas = paint(name);
  canvas.id = name;
  const link = Object.assign(document.createElement("a"), { textContent: "Télécharger en PNG", download: `${name}.png`, href: "#" });
  link.addEventListener("click", () => { link.href = canvas.toDataURL("image/png"); });
  const caption = document.createElement("figcaption");
  caption.append(title, link);
  const figure = document.createElement("figure");
  figure.append(canvas, caption);
  main.append(figure);
}
document.body.dataset.ready = "true";

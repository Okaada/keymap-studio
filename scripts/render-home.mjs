// Pré-renderiza o teclado de vitrine na home (dist/index.html): a página continua
// sem JavaScript e o teclado já vem no HTML. Roda no fim de `npm run build:web`.
import { readFile, writeFile } from "node:fs/promises";
import { parseKeymap } from "../src/keymap/parser.js";
import { effectiveCatalog } from "../src/keymap/validate.js";
import { legendOf, kindOf } from "../web/legend.js";

const MARK = "<!--SHOWCASE-->";
const GAP = 6, PAD = 22;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pct = (n) => +n.toFixed(3) + "%";

const layout = JSON.parse(await readFile("src/layout/lily58.layout.json", "utf8"));
const model = parseKeymap(await readFile("keymaps/lily58.example.keymap", "utf8"));
const catalog = effectiveCatalog(model.customBehaviors);

// Recorta no retângulo que as teclas ocupam (o viewBox do layout sobra embaixo).
const x0 = Math.min(...layout.keys.map((k) => k.x - k.w / 2)) - PAD;
const y0 = Math.min(...layout.keys.map((k) => k.y - k.h / 2)) - PAD;
const W = Math.max(...layout.keys.map((k) => k.x + k.w / 2)) + PAD - x0;
const H = Math.max(...layout.keys.map((k) => k.y + k.h / 2)) + PAD * 1.6 - y0; // folga: teclas de polegar giradas

const keys = layout.keys.map((k, pos) => {
  const b = model.layers[0].bindings[pos] || { ref: "none", params: [] };
  const leg = legendOf(b, catalog);
  const style = [
    `left:${pct(((k.x - k.w / 2 + GAP / 2 - x0) / W) * 100)}`,
    `top:${pct(((k.y - k.h / 2 + GAP / 2 - y0) / H) * 100)}`,
    `width:${pct(((k.w - GAP) / W) * 100)}`,
    `height:${pct(((k.h - GAP) / H) * 100)}`,
    k.r ? `rotate:${k.r}deg` : "",
  ].filter(Boolean).join(";");
  return `<span class="key ${leg.cls || kindOf(b, catalog)}" style="${style}"><span class="tap">${esc(leg.tap)}</span>` +
    (leg.hold ? `<span class="hold">${esc(leg.hold)}</span>` : "") + "</span>";
});

const tabs = model.layers.map((l, i) => `<span class="${i ? "" : "active"}">${esc(l.displayName || l.name)}</span>`).join("");
const html = `<div class="showcase" aria-hidden="true">
        <div class="sc-bar"><span class="sc-tabs">${tabs}</span><span class="sc-file">config/lily58.keymap</span></div>
        <div class="sc-board" style="aspect-ratio:${Math.round(W)}/${Math.round(H)}">${keys.join("")}</div>
      </div>`;

const file = "dist/index.html";
const page = await readFile(file, "utf8");
if (!page.includes(MARK)) throw new Error(`${file}: marcador ${MARK} não encontrado`);
await writeFile(file, page.replace(MARK, html));
console.log(`home: teclado de vitrine com ${keys.length} teclas`);

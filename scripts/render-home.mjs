// Pré-renderiza o teclado de vitrine na home (dist/index.html): a página continua
// sem JavaScript e o teclado já vem no HTML. Roda no fim de `npm run build:web`.
import { readFile, writeFile } from "node:fs/promises";
import { parseKeymap } from "../src/keymap/parser.js";
import { effectiveCatalog } from "../src/keymap/validate.js";
import { boardHtml } from "../web/legend.js";

const MARK = "<!--SHOWCASE-->";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const layout = JSON.parse(await readFile("src/layout/lily58.layout.json", "utf8"));
const model = parseKeymap(await readFile("keymaps/lily58.example.keymap", "utf8"));
const catalog = effectiveCatalog(model.customBehaviors);

const board = boardHtml(layout, model.layers[0].bindings, catalog);

const tabs = model.layers.map((l, i) => `<span class="${i ? "" : "active"}">${esc(l.displayName || l.name)}</span>`).join("");
const html = `<div class="showcase" aria-hidden="true">
        <div class="sc-bar"><span class="sc-tabs">${tabs}</span><span class="sc-file">config/lily58.keymap</span></div>
        <div class="sc-board" style="aspect-ratio:${board.ratio}">${board.html}</div>
      </div>`;

for (const file of ["dist/index.html", "dist/en/index.html"]) {
  const page = await readFile(file, "utf8");
  if (!page.includes(MARK)) throw new Error(`${file}: marcador ${MARK} não encontrado`);
  await writeFile(file, page.replace(MARK, html));
}
console.log(`home: teclado de vitrine com ${layout.keys.length} teclas`);

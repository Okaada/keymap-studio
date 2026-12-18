import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { parseKeymap } from "../src/keymap/parser.js";
import { serializeKeymap, snapshotBindings, snapshotDisplayNames } from "../src/keymap/serializer.js";
import { validateKeymap, effectiveCatalog } from "../src/keymap/validate.js";
import { buildCharMap, layerKeyPos } from "../web/charmap.js";

const read = (p) => readFile(new URL(p, import.meta.url), "utf8");
const layouts = (await readdir(new URL("../src/layout/", import.meta.url))).filter((f) => f.endsWith(".layout.json")).map((f) => f.replace(".layout.json", ""));

test("há layout para os cinco teclados", () => {
  assert.deepEqual(layouts.sort(), ["avalanche", "corne", "lily58", "roBa", "sofle"]);
});

for (const kb of layouts) {
  test(`${kb}: layout coerente e keymap de exemplo válido`, async () => {
    const layout = JSON.parse(await read(`../src/layout/${kb}.layout.json`));
    assert.equal(layout.keys.length, layout.keyCount);
    // as linhas cobrem todas as posições, em ordem e sem buraco
    assert.deepEqual(layout.rows.flat(), layout.rows.flatMap(([a, b], i) => [i ? layout.rows[i - 1][1] : 0, b]));
    assert.equal(layout.rows.at(-1)[1], layout.keyCount);
    // nenhuma tecla em cima de outra (centros distintos) e todas dentro do viewBox
    assert.equal(new Set(layout.keys.map((k) => `${k.x},${k.y}`)).size, layout.keyCount);
    for (const k of layout.keys) assert.ok(k.x - k.w / 2 >= 0 && k.x + k.w / 2 <= layout.viewBox.w && k.y + k.h / 2 <= layout.viewBox.h);

    const text = await read(`../keymaps/${kb}.example.keymap`);
    const model = parseKeymap(text);
    const v = validateKeymap(model, layout.keyCount);
    assert.ok(v.valid, JSON.stringify(v.errors));
    assert.equal(serializeKeymap(model, snapshotBindings(model), layout.rows, snapshotDisplayNames(model)), text, "round-trip");
    // o treino funciona: letras alcançáveis e toda layer usada tem tecla de acesso
    const catalog = effectiveCatalog(model.customBehaviors);
    const map = buildCharMap(model.layers, catalog);
    for (const c of "abcdefghijklmnopqrstuvwxyz ") assert.ok(map.has(c), `falta "${c}"`);
    for (const { layer } of map.values()) if (layer) assert.notEqual(layerKeyPos(model.layers, catalog, layer), null, `layer ${layer}`);
  });
}

import { keymapSvg } from "../web/legend.js";

test("imagem do keymap: uma tecla por posição em cada layer, texto escapado", async () => {
  const layout = JSON.parse(await read("../src/layout/lily58.layout.json"));
  const model = parseKeymap(await read("../keymaps/lily58.example.keymap"));
  const catalog = effectiveCatalog(model.customBehaviors);
  const { svg, width, height } = keymapSvg(layout, model.layers, catalog, "a<b&c");
  assert.equal(svg.match(/<rect class="k"/g).length, layout.keyCount * model.layers.length);
  assert.ok(svg.startsWith("<svg xmlns=") && svg.endsWith("</svg>") && width > 0 && height > 0);
  assert.ok(svg.includes("a&lt;b&amp;c") && !svg.includes("a<b"));
  for (const l of model.layers) assert.ok(svg.includes(l.displayName || l.name));
  assert.equal(svg.match(/<g/g).length, svg.match(/<\/g>/g).length);
  const light = keymapSvg(layout, model.layers, catalog, "x", true).svg; // cheatsheet: mesmo desenho, fundo claro
  assert.ok(light.includes('fill="#ffffff"/>') && !light.includes("#0a0b0f"));
  assert.equal(light.match(/<rect class="k"/g).length, svg.match(/<rect class="k"/g).length);
});

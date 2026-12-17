import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseKeymap } from "../src/keymap/parser.js";
import { effectiveCatalog } from "../src/keymap/validate.js";
import { keycodeChar, buildCharMap, locate, layerKeyPos } from "../web/charmap.js";

test("keycodeChar: letras, dígitos, nomes e LS()", () => {
  assert.equal(keycodeChar("A"), "a");
  assert.equal(keycodeChar("N7"), "7");
  assert.equal(keycodeChar("LBRC"), "{");
  assert.equal(keycodeChar("LS(N1)"), "!");
  assert.equal(keycodeChar("LS(A)"), "A");
  assert.equal(keycodeChar("LSHFT"), null);
  assert.equal(keycodeChar(undefined), null);
});

test("charmap no keymap de exemplo: letras na base, shift derivado, tecla de layer", async () => {
  const model = parseKeymap(await readFile(new URL("../keymaps/lily58.example.keymap", import.meta.url), "utf8"));
  const catalog = effectiveCatalog(model.customBehaviors);
  const map = buildCharMap(model.layers, catalog);
  for (const c of "abcdefghijklmnopqrstuvwxyz0123456789 ") assert.ok(map.has(c), `falta "${c}"`);
  assert.equal(map.get("q").layer, 0);
  assert.deepEqual(locate(map, "Q"), { ...map.get("q"), shift: true });
  assert.equal(locate(map, "é"), null);
  // toda layer alcançada pelo mapa (fora a base) tem uma tecla de acesso na base
  for (const { layer } of map.values()) if (layer) assert.notEqual(layerKeyPos(model.layers, catalog, layer), null, `layer ${layer}`);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseKeymap } from "../src/keymap/parser.js";
import { effectiveCatalog } from "../src/keymap/validate.js";
import { keycodeChar, buildCharMap, locate, layerKeyPos, heatByPos, heatLevel } from "../web/charmap.js";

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

test("ABNT2: o mesmo keycode digita outro caractere; teclas mortas ficam fora do treino", () => {
  const k = (t) => keycodeChar(t, "abnt2");
  assert.deepEqual(["SEMI", "COLON", "FSLH", "QMARK", "RBKT", "RBRC", "BSLH", "PIPE", "GRAVE", "TILDE"].map(k), ["ç", "Ç", ";", ":", "[", "{", "]", "}", "'", '"']);
  assert.deepEqual(["LBKT", "LBRC", "SQT", "DQT", "LS(N6)"].map(k), ["´", "`", "~", "^", "¨"]);
  assert.deepEqual(["INT1", "LS(INT1)", "NUBS", "LS(NON_US_BSLH)"].map(k), ["/", "?", "\\", "|"]);
  assert.deepEqual(["A", "N2", "AT", "COMMA", "MINUS", "KP_DIVIDE", "SPACE"].map(k), ["a", "2", "@", ",", "-", "/", " "]);
  assert.equal(keycodeChar("INT1"), null, "no layout US essa tecla não existe");
  assert.equal(keycodeChar("SEMI", "nao-existe"), ";");

  const layers = [{ bindings: ["SEMI", "FSLH", "SQT", "N6", "A", "INT1"].map((p) => ({ ref: "kp", params: [p] })) }];
  const catalog = [{ ref: "kp", params: [{ type: "keycode" }] }];
  const map = buildCharMap(layers, catalog, "abnt2");
  assert.deepEqual([...map.keys()], ["ç", ";", "6", "a", "/"]);
  assert.deepEqual(locate(map, "Ç"), { layer: 0, pos: 0, shift: true });
  assert.deepEqual(locate(map, ":"), { layer: 0, pos: 1, shift: true });
  assert.deepEqual(locate(map, "?"), { layer: 0, pos: 5, shift: true });
  for (const dead of ["~", "^", "¨"]) assert.equal(locate(map, dead), null, dead);
  // layout US segue como antes
  const us = buildCharMap(layers, catalog);
  assert.deepEqual(locate(us, ":"), { layer: 0, pos: 0, shift: true });
  assert.deepEqual(locate(us, '"'), { layer: 0, pos: 2, shift: true });
});

test("mapa de erros: soma por tecla física e faixas pela taxa de erro", () => {
  const layers = [{ bindings: ["A", "SEMI", "N1"].map((p) => ({ ref: "kp", params: [p] })) }, { bindings: ["LBRC", "A", "A"].map((p) => ({ ref: "kp", params: [p] })) }];
  const map = buildCharMap(layers, [{ ref: "kp", params: [{ type: "keycode" }] }]);
  const heat = heatByPos({ a: { h: 8, m: 0 }, A: { h: 1, m: 1 }, ";": { h: 3, m: 1 }, ":": { h: 0, m: 2 }, "{": { h: 9, m: 1 }, "é": { h: 0, m: 9 }, "1": { h: 2, m: 0 } }, map);
  assert.deepEqual(Object.fromEntries(heat), { "0:0": { h: 9, m: 1 }, "0:1": { h: 3, m: 3 }, "1:0": { h: 9, m: 1 }, "0:2": { h: 2, m: 0 } });
  assert.deepEqual([heat.get("0:0"), heat.get("0:1"), heat.get("0:2"), undefined].map(heatLevel), [2, 4, null, null]);
  assert.deepEqual([{ h: 5, m: 0 }, { h: 99, m: 1 }, { h: 17, m: 3 }].map(heatLevel), [0, 1, 3]);
  assert.equal(heatByPos(null, map).size, 0);
});

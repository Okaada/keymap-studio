import { test } from "node:test";
import assert from "node:assert/strict";
import { fromDts, fromQmk, layoutIncludes, gridFromKeymap, pickByCount, buildLayout } from "../src/layout/derive.js";

const DTS = `
#include <layouts/foostan/corne/42keys.dtsi>
/ {
    small: small {
        compatible = "zmk,physical-layout";
        keys  //                     w   h    x    y     rot    rx    ry
            = <&key_physical_attrs 100 100    0    0       0     0     0>
            , <&key_physical_attrs 100 100  100    0       0     0     0>
            ;
    };
    big: big {
        compatible = "zmk,physical-layout";
        keys = <&key_physical_attrs 100 100 0 0 0 0 0>, <&key_physical_attrs 100 100 100 0 0 0 0>,
               <&key_physical_attrs 150 100 0 100 0 0 0>, /* polegar */ <&key_physical_attrs 100 100 200 100 (-3000) 250 150>;
    };
};`;

test("derive: lê os physical layouts de um devicetree e escolhe pelo nº de teclas", () => {
  const c = fromDts(DTS);
  assert.deepEqual(c.map((k) => k.length), [2, 4]);
  assert.deepEqual(c[1][3], { w: 1, h: 1, x: 2, y: 1, r: -30, rx: 2.5, ry: 1.5 });
  assert.equal(pickByCount(c, 4), c[1]);
  assert.equal(pickByCount(c, 5), null);
  assert.deepEqual(layoutIncludes(DTS), ["foostan/corne/42keys.dtsi"]);
});

test("derive: monta o layout em px, com linhas e sem sair do quadro", () => {
  const l = buildLayout("x", "teste", fromDts(DTS)[1]);
  assert.equal(l.keyCount, 4);
  assert.deepEqual(l.rows, [[0, 2], [2, 4]]);
  assert.deepEqual(l.keys[0], { x: 28, y: 28, w: 56, h: 56, r: 0 });
  assert.deepEqual(l.keys[2], { x: 42, y: 84, w: 84, h: 56, r: 0 });
  // tecla girada em torno do próprio centro: o centro não se move
  assert.deepEqual(l.keys[3], { x: 140, y: 84, w: 56, h: 56, r: -30 });
  for (const k of l.keys) assert.ok(k.x - k.w / 2 >= -30 && k.y - k.h / 2 >= -30 && k.x < l.viewBox.w && k.y < l.viewBox.h);
});

test("derive: info.json do QMK, com rotação em torno de rx/ry", () => {
  const json = { layouts: { LAYOUT: { layout: [{ x: 0, y: 0 }, { x: 1, y: 0, w: 2 }, { x: 4, y: 0, r: 90, rx: 4, ry: 0 }] } } };
  const c = fromQmk(json);
  assert.equal(c.length, 1);
  const l = buildLayout("x", "qmk", c[0]);
  // (4.5, 0.5) girado 90° em torno de (4, 0) → (3.5, 0.5)
  assert.deepEqual(l.keys[2], { x: 196, y: 28, w: 56, h: 56, r: 90 });
  assert.deepEqual(fromQmk({ layouts: { A: { layout: [{ x: "1", y: 0 }] } } }), []);
  assert.deepEqual(fromQmk(null), []);
});

test("derive: grade a partir das linhas do keymap", () => {
  const g = gridFromKeymap("\n  &kp A &kp B &kp C &kp D // linha 1 &kp X\n  &kp E &kp F\n\n");
  assert.equal(g.length, 6);
  assert.deepEqual(g[4], { x: 1, y: 1 });
  const l = buildLayout("x", "grade", g, { approx: true });
  assert.deepEqual(l.rows, [[0, 4], [4, 6]]);
  assert.equal(l.approx, true);
  assert.equal(gridFromKeymap("&kp A ".repeat(30)).filter((k) => k.y === 2).length, 6);
});

test("derive: recusa lixo", () => {
  assert.deepEqual(fromDts("keys = <&key_physical_attrs 100 100 0 0>;"), []);
  assert.throws(() => buildLayout("x", "s", []));
});

import { sanitizeLayout } from "../src/layout/derive.js";
import { encodeShare, decodeShare } from "../src/keymap/share.js";
import { readFile } from "node:fs/promises";

test("link: layout de fora é refeito só com números e fica igual ao original", async () => {
  const ref = JSON.parse(await readFile(new URL("../src/layout/lily58.layout.json", import.meta.url), "utf8"));
  const l = sanitizeLayout("lily58", { ...ref, evil: "<img>", keys: ref.keys.map((k) => ({ ...k, onclick: "x" })) });
  assert.equal(l.keyCount, ref.keyCount);
  assert.deepEqual(l.rows, ref.rows);
  assert.deepEqual(Object.keys(l.keys[0]), ["x", "y", "w", "h", "r"]);
  assert.equal(l.evil, undefined);
  const dx = l.keys[0].x - ref.keys[0].x, dy = l.keys[0].y - ref.keys[0].y; // só desloca o conjunto
  l.keys.forEach((k, i) => assert.ok(Math.abs(k.x - ref.keys[i].x - dx) < 0.01 && Math.abs(k.y - ref.keys[i].y - dy) < 0.01 && k.r === ref.keys[i].r));
  assert.throws(() => sanitizeLayout("x", { keys: [{ x: "a", y: 0, w: 1, h: 1, r: 0 }] }));
  assert.throws(() => sanitizeLayout("x", { keys: [{ x: 0, y: 0, w: 0, h: 1, r: 0 }] }));
  assert.throws(() => sanitizeLayout("x", {}));
});

test("link: codifica e decodifica; recusa lixo e link grande demais", async () => {
  const text = await readFile(new URL("../keymaps/lily58.example.keymap", import.meta.url), "utf8");
  const code = await encodeShare({ keyboard: "lily58", text });
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  assert.ok(code.length < text.length / 2, `link com ${code.length} caracteres para ${text.length} de keymap`);
  assert.deepEqual(await decodeShare(code), { keyboard: "lily58", text, layout: null });
  await assert.rejects(decodeShare(""));
  await assert.rejects(decodeShare("abc$"));
  await assert.rejects(decodeShare(code.slice(0, 50)));
  await assert.rejects(decodeShare(await encodeShare({ keyboard: "../x", text })));
  await assert.rejects(decodeShare(await encodeShare({ keyboard: "a", text: 5 })));
  await assert.rejects(decodeShare(await encodeShare({ keyboard: "a", text: "x".repeat(300_000) })), /grande demais/);
});

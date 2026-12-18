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

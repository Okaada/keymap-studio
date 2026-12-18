import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, isAbsolute, resolve } from "node:path";

import { parseKeymap, bindingToString } from "../src/keymap/parser.js";
import { serializeKeymap, snapshotBindings, snapshotDisplayNames } from "../src/keymap/serializer.js";
import { validateKeymap, validateBehaviors, validateNewBehavior } from "../src/keymap/validate.js";
import { applyIncoming } from "../src/keymap/apply.js";
import { diffText } from "../src/keymap/diff.js";
import { openSession, applyEdits, checkImport } from "../src/keymap/session.js";
import { visualDiff } from "../src/keymap/visualDiff.js";
import { resolveActive } from "../src/profiles/profiles.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
// Resolve o keymap/layout pelo perfil ativo (ou migra do config legado).
const active = await resolveActive(ROOT);
const layout = JSON.parse(await readFile(active.layoutPath, "utf8"));
const keymapPath = active.keymapPath;
const SAMPLE = await readFile(keymapPath, "utf8");

test("parse: encontra as layers e 58 bindings cada", () => {
  const m = parseKeymap(SAMPLE);
  assert.ok(m.layers.length >= 1);
  for (const l of m.layers) assert.equal(l.bindings.length, layout.keyCount);
});

test("parse: descobre behaviors custom (holdtap, mo_mt) com aridade", () => {
  const m = parseKeymap(SAMPLE);
  const refs = Object.fromEntries(m.customBehaviors.map((c) => [c.ref, c.arity]));
  assert.equal(refs.holdtap, 2);
  assert.equal(refs.mo_mt, 2);
});

test("round-trip no-op: serializar sem editar devolve arquivo idêntico", () => {
  const m = parseKeymap(SAMPLE);
  const snap = snapshotBindings(m);
  const out = serializeKeymap(m, snap, layout.rows);
  assert.equal(out, SAMPLE);
});

test("edição de 1 tecla: só o bindings daquela layer muda", () => {
  const m = parseKeymap(SAMPLE);
  const snap = snapshotBindings(m);
  // troca a posição 1 da primeira layer
  m.layers[0].bindings[1] = { ref: "kp", params: ["EXCL"] };
  const out = serializeKeymap(m, snap, layout.rows);

  assert.notEqual(out, SAMPLE);
  // reparse confirma o novo valor e preserva as demais layers
  const m2 = parseKeymap(out);
  assert.equal(bindingToString(m2.layers[0].bindings[1]), "&kp EXCL");
  for (let i = 1; i < m.layers.length; i++) {
    assert.deepEqual(snapshotBindings(m2)[i], snap[i]);
  }
  // a 1ª layer continua com 58 posições
  assert.equal(m2.layers[0].bindings.length, layout.keyCount);
});

test("round-trip estável: reparse+serialize da saída editada é idempotente", () => {
  const m = parseKeymap(SAMPLE);
  const snap = snapshotBindings(m);
  m.layers[0].bindings[1] = { ref: "kp", params: ["EXCL"] };
  const out1 = serializeKeymap(m, snap, layout.rows);
  const m2 = parseKeymap(out1);
  const out2 = serializeKeymap(m2, snapshotBindings(m2), layout.rows);
  assert.equal(out2, out1);
});

test("rename: insere display-name numa layer sem nome", () => {
  const m = parseKeymap(SAMPLE);
  const snap = snapshotBindings(m);
  const dns = snapshotDisplayNames(m);
  m.layers[0].displayName = "Base";
  const out = serializeKeymap(m, snap, layout.rows, dns);

  assert.ok(out.includes('display-name = "Base";'));
  const m2 = parseKeymap(out);
  assert.equal(m2.layers[0].displayName, "Base");
  // demais layers e bindings intactos
  for (let i = 1; i < m.layers.length; i++) assert.equal(m2.layers[i].displayName, null);
  assert.deepEqual(snapshotBindings(m2), snap);
});

test("rename: atualiza display-name existente sem tocar no resto", () => {
  const m0 = parseKeymap(SAMPLE);
  m0.layers[1].displayName = "Nav";
  const withDn = serializeKeymap(m0, snapshotBindings(m0), layout.rows, snapshotDisplayNames(m0));

  const m = parseKeymap(withDn);
  const snap = snapshotBindings(m);
  const dns = snapshotDisplayNames(m);
  m.layers[1].displayName = "Navigation2";
  const out = serializeKeymap(m, snap, layout.rows, dns);

  const m2 = parseKeymap(out);
  assert.equal(m2.layers[1].displayName, "Navigation2");
  assert.equal(out.match(/display-name/g).length, 1); // ainda só 1 display-name
});

test("rename: no-op (sem renomear) devolve arquivo idêntico", () => {
  const m = parseKeymap(SAMPLE);
  const out = serializeKeymap(m, snapshotBindings(m), layout.rows, snapshotDisplayNames(m));
  assert.equal(out, SAMPLE);
});

test("rename + edição de binding na mesma layer coexistem", () => {
  const m = parseKeymap(SAMPLE);
  const snap = snapshotBindings(m);
  const dns = snapshotDisplayNames(m);
  m.layers[0].displayName = "Base";
  m.layers[0].bindings[1] = { ref: "kp", params: ["EXCL"] };
  const out = serializeKeymap(m, snap, layout.rows, dns);

  const m2 = parseKeymap(out);
  assert.equal(m2.layers[0].displayName, "Base");
  assert.equal(bindingToString(m2.layers[0].bindings[1]), "&kp EXCL");
  assert.equal(m2.layers[0].bindings.length, layout.keyCount);
});

test("behaviors: parseia hold-taps com config", () => {
  const m = parseKeymap(SAMPLE);
  const ht = m.behaviors.find((b) => b.ref === "holdtap");
  assert.ok(ht);
  assert.equal(ht.isHoldTap, true);
  assert.equal(ht.config.tappingTermMs, 200);
  assert.equal(ht.config.flavor, "tap-preferred");
  assert.equal(ht.config.quickTapMs, 175);
});

test("behaviors: atualizar tapping-term-ms só muda o valor", () => {
  const m = parseKeymap(SAMPLE);
  m.behaviors.find((b) => b.ref === "holdtap").config.tappingTermMs = 180;
  const out = serializeKeymap(m, snapshotBindings(m), layout.rows, snapshotDisplayNames(m));
  assert.ok(out.includes("tapping-term-ms = <180>"));
  const m2 = parseKeymap(out);
  assert.equal(m2.behaviors.find((b) => b.ref === "holdtap").config.tappingTermMs, 180);
  // mo_mt intocado
  assert.equal(m2.behaviors.find((b) => b.ref === "mo_mt").config.tappingTermMs, 200);
});

test("behaviors: inserir quick-tap-ms ausente", () => {
  const m = parseKeymap(SAMPLE);
  m.behaviors.find((b) => b.ref === "holdtap").config.quickTapMs = 150;
  const out = serializeKeymap(m, snapshotBindings(m), layout.rows, snapshotDisplayNames(m));
  assert.ok(out.includes("quick-tap-ms = <150>;"));
  const m2 = parseKeymap(out);
  assert.equal(m2.behaviors.find((b) => b.ref === "holdtap").config.quickTapMs, 150);
});

test("behaviors: no-op (sem mudar config) é idêntico", () => {
  const m = parseKeymap(SAMPLE);
  const out = serializeKeymap(m, snapshotBindings(m), layout.rows, snapshotDisplayNames(m));
  assert.equal(out, SAMPLE);
});

test("behaviors: validação rejeita ms negativo e flavor inválido", () => {
  const m = parseKeymap(SAMPLE);
  m.behaviors.find((b) => b.ref === "holdtap").config.tappingTermMs = -5;
  m.behaviors.find((b) => b.ref === "mo_mt").config.flavor = "wrong";
  const v = validateBehaviors(m);
  assert.ok(!v.valid);
  assert.ok(v.errors.some((e) => e.prop === "tappingTermMs"));
  assert.ok(v.errors.some((e) => e.prop === "flavor"));
});

test("criar behavior: novo hold-tap é inserido e reparseável", () => {
  const m = parseKeymap(SAMPLE);
  m.newBehaviors.push({ ref: "mt_test", compatible: "zmk,behavior-hold-tap", config: { tappingTermMs: 220, flavor: "balanced" }, bindings: ["&kp", "&kp"] });
  const out = serializeKeymap(m, snapshotBindings(m), layout.rows, snapshotDisplayNames(m));
  const m2 = parseKeymap(out);
  const nb = m2.behaviors.find((b) => b.ref === "mt_test");
  assert.ok(nb, "novo behavior deve existir");
  assert.equal(nb.compatible, "zmk,behavior-hold-tap");
  assert.equal(nb.config.tappingTermMs, 220);
  assert.equal(nb.config.flavor, "balanced");
  assert.equal(nb.arity, 2);
  // os behaviors existentes continuam lá
  assert.ok(m2.behaviors.find((b) => b.ref === "holdtap"));
});

test("criar behavior: macro (tipo não hold-tap) com sequência", () => {
  const m = parseKeymap(SAMPLE);
  m.newBehaviors.push({ ref: "my_macro", compatible: "zmk,behavior-macro", config: { waitMs: 30 }, bindings: ["&kp A", "&kp B"] });
  const out = serializeKeymap(m, snapshotBindings(m), layout.rows, snapshotDisplayNames(m));
  const m2 = parseKeymap(out);
  const nb = m2.behaviors.find((b) => b.ref === "my_macro");
  assert.ok(nb);
  assert.equal(nb.compatible, "zmk,behavior-macro");
  assert.equal(nb.config.waitMs, 30);
  assert.ok(out.includes("bindings = <&kp A &kp B>;"));
});

test("criar behavior: no-op sem novos é idêntico", () => {
  const m = parseKeymap(SAMPLE);
  const out = serializeKeymap(m, snapshotBindings(m), layout.rows, snapshotDisplayNames(m));
  assert.equal(out, SAMPLE);
});

test("validateNewBehavior: rejeita nome inválido e duplicado", () => {
  assert.ok(!validateNewBehavior({ ref: "holdtap", compatible: "zmk,behavior-hold-tap", bindings: ["&kp", "&kp"] }, ["holdtap"]).valid);
  assert.ok(!validateNewBehavior({ ref: "1bad", compatible: "zmk,behavior-hold-tap", bindings: ["&kp", "&kp"] }, []).valid);
  assert.ok(validateNewBehavior({ ref: "ht_new", compatible: "zmk,behavior-hold-tap", config: { tappingTermMs: 200 }, bindings: ["&kp", "&kp"] }, ["holdtap"]).valid);
});

test("validação: keymap de exemplo é válido", () => {
  const m = parseKeymap(SAMPLE);
  const v = validateKeymap(m, layout.keyCount);
  assert.ok(v.valid, JSON.stringify(v.errors));
});

test("validação: aridade errada é detectada", () => {
  const m = parseKeymap(SAMPLE);
  m.layers[0].bindings[0] = { ref: "kp", params: ["A", "B"] }; // &kp exige 1
  const v = validateKeymap(m, layout.keyCount);
  assert.ok(!v.valid);
  assert.ok(v.errors.some((e) => e.kind === "arity"));
});

test("validação: tamanho de layer errado é detectado", () => {
  const m = parseKeymap(SAMPLE);
  m.layers[0].bindings.pop();
  const v = validateKeymap(m, layout.keyCount);
  assert.ok(!v.valid);
  assert.ok(v.errors.some((e) => e.kind === "layer-size"));
});

// --- dry-run / preview (diff-preview-no-editor) ---

// Reproduz o dry-run do endpoint sem subir o servidor: aplica numa cópia, serializa.
function previewText(sample, incoming) {
  const base = parseKeymap(sample);
  const original = snapshotBindings(base);
  const originalDN = snapshotDisplayNames(base);
  const draft = structuredClone(base);
  const { newBehaviorErrors } = applyIncoming(draft, incoming);
  const validation = validateKeymap(draft, layout.keyCount);
  const behaviorValidation = validateBehaviors(draft);
  const pending = serializeKeymap(draft, original, layout.rows, originalDN);
  return { base, pending, validation, behaviorValidation, newBehaviorErrors };
}

test("preview: edição não muta o modelo base nem grava", () => {
  const base = parseKeymap(SAMPLE);
  const snapBefore = snapshotBindings(base);
  const dnBefore = snapshotDisplayNames(base);
  const draft = structuredClone(base);
  // edita só a cópia
  draft.layers[0].bindings[1] = { ref: "kp", params: ["EXCL"] };
  applyIncoming(draft, { layers: draft.layers.map((l) => ({ bindings: l.bindings })) });
  // o base permanece idêntico (nada vazou pro modelo original)
  assert.deepEqual(snapshotBindings(base), snapBefore);
  assert.deepEqual(snapshotDisplayNames(base), dnBefore);
});

test("preview: fidelidade — mesmo texto que o save gravaria", () => {
  const incoming = { layers: parseKeymap(SAMPLE).layers.map((l, i) => ({
    bindings: i === 0 ? l.bindings.map((b, j) => (j === 1 ? { ref: "kp", params: ["EXCL"] } : b)) : l.bindings,
  })) };
  // caminho do preview (cópia)
  const { pending } = previewText(SAMPLE, incoming);
  // caminho do save (muta o próprio modelo) a partir do mesmo baseline
  const m = parseKeymap(SAMPLE);
  const original = snapshotBindings(m);
  const originalDN = snapshotDisplayNames(m);
  applyIncoming(m, incoming);
  const saved = serializeKeymap(m, original, layout.rows, originalDN);
  assert.equal(pending, saved);
});

test("preview: no-op não produz diff", async () => {
  const { pending } = previewText(SAMPLE, { layers: parseKeymap(SAMPLE).layers.map((l) => ({ bindings: l.bindings })) });
  const d = await diffText(SAMPLE, pending, { labelA: "atual", labelB: "pendente" });
  assert.equal(d.changed, false);
  assert.equal(d.diff, "");
});

test("preview: edição produz diff não-vazio", async () => {
  const incoming = { layers: parseKeymap(SAMPLE).layers.map((l, i) => ({
    bindings: i === 0 ? l.bindings.map((b, j) => (j === 1 ? { ref: "kp", params: ["EXCL"] } : b)) : l.bindings,
  })) };
  const { pending } = previewText(SAMPLE, incoming);
  const d = await diffText(SAMPLE, pending, { labelA: "atual", labelB: "pendente" });
  assert.equal(d.changed, true);
  assert.ok(d.diff.includes("EXCL"));
});

test("preview: edição inválida reporta erros (sem exigir gravação)", () => {
  const { newBehaviorErrors } = previewText(SAMPLE, {
    newBehaviors: [{ ref: "holdtap", compatible: "zmk,behavior-hold-tap", bindings: ["&kp", "&kp"] }], // nome duplicado
  });
  assert.ok(newBehaviorErrors.length > 0);
});

// --- diff visual (diff-visual-no-board) ---

test("visualDiff: binding alterado vira modified com antes/depois", () => {
  const m = parseKeymap(SAMPLE);
  const before = m.layers.map((l) => ({ name: l.name, bindings: l.bindings }));
  const after = structuredClone(before);
  after[0].bindings[1] = { ref: "kp", params: ["EXCL"] };
  const d = visualDiff({ layersBefore: before, layersAfter: after });
  const l0 = d.layers.find((l) => l.index === 0);
  assert.ok(l0, "layer 0 deve aparecer no diff");
  const ch = l0.changes.find((c) => c.pos === 1);
  assert.equal(ch.kind, "modified");
  assert.equal(ch.after, "&kp EXCL");
  // só a layer 0 mudou
  assert.equal(d.layers.length, 1);
});

test("visualDiff: classifica added / removed / modified", () => {
  const before = [{ name: "l0", bindings: [{ ref: "trans", params: [] }, { ref: "kp", params: ["A"] }, { ref: "kp", params: ["B"] }] }];
  const after = [{ name: "l0", bindings: [{ ref: "kp", params: ["X"] }, { ref: "trans", params: [] }, { ref: "kp", params: ["C"] }] }];
  const d = visualDiff({ layersBefore: before, layersAfter: after });
  const kind = Object.fromEntries(d.layers[0].changes.map((c) => [c.pos, c.kind]));
  assert.equal(kind[0], "added");
  assert.equal(kind[1], "removed");
  assert.equal(kind[2], "modified");
});

test("visualDiff: behaviors e renames; no-op vazio", () => {
  const layers = [{ name: "l0", bindings: [{ ref: "kp", params: ["A"] }] }];
  const d = visualDiff({
    layersBefore: layers, layersAfter: layers,
    dnBefore: [null], dnAfter: ["Base"],
    behaviorsBefore: [{ ref: "holdtap", config: { flavor: "hold-preferred", tappingTermMs: 200 } }],
    behaviorsAfter: [{ ref: "holdtap", config: { flavor: "balanced", tappingTermMs: 200 } }],
  });
  assert.equal(d.layers.length, 0);
  assert.ok(d.behaviors.some((b) => b.ref === "holdtap" && b.prop === "flavor" && b.after === "balanced"));
  assert.ok(d.renames.some((r) => r.index === 0 && r.after === "Base"));

  const z = visualDiff({ layersBefore: layers, layersAfter: layers });
  assert.equal(z.layers.length, 0);
  assert.equal(z.behaviors.length, 0);
  assert.equal(z.renames.length, 0);
});

// --- diff visual no sync (sync-visual-diff) ---

test("sync: visualDiff entre dois .keymap parseados detecta a mudança", () => {
  const before = parseKeymap(SAMPLE);
  const after = parseKeymap(SAMPLE.replace("&kp N1", "&kp EXCL")); // muda só a pos 1 da layer 0
  const d = visualDiff({
    layersBefore: before.layers, layersAfter: after.layers,
    behaviorsBefore: before.behaviors, behaviorsAfter: after.behaviors,
  });
  const l0 = d.layers.find((l) => l.index === 0);
  assert.ok(l0 && l0.changes.some((c) => c.after === "&kp EXCL" && c.kind === "modified"));
});

test("sync preview: destino ausente → visual null, sem crash", async () => {
  const { preview } = await import("../src/sync/repo.js");
  const r = await preview({ path: ROOT, keymapDest: "__inexistente__.keymap" }, keymapPath);
  assert.equal(r.visual, null);
  assert.equal(r.changed, true); // local existe, destino não → há diferença
});

test("diffText: diff unificado com contexto, remoção antes da adição", async () => {
  const a = ["1", "2", "3", "4", "5", "6", "7", "8", "9"].join("\n");
  const b = a.replace("5", "cinco");
  const d = await diffText(a, b, { labelA: "x", labelB: "y" });
  assert.equal(d.diff, ["--- x", "+++ y", "@@ -2,7 +2,7 @@", " 2", " 3", " 4", "-5", "+cinco", " 6", " 7", " 8"].join("\n"));
  assert.equal((await diffText(null, "a\nb")).diff, "--- a\n+++ b\n@@ -1,1 +1,2 @@\n-\n+a\n+b");
});

// ---- gerenciar layers + importar ----
const plain = (m) => m.layers.map((l) => ({ displayName: l.displayName, bindings: l.bindings }));

test("layers: criar no fim e apagar de volta devolve o arquivo original", () => {
  const s = openSession(SAMPLE);
  const n = s.model.layers.length;
  const trans = Array.from({ length: layout.keyCount }, () => ({ ref: "trans", params: [] }));
  const copy = structuredClone(s.model.layers[0].bindings);
  const added = applyEdits(s, { layers: [...plain(s.model), { displayName: "Nova", bindings: trans }, { displayName: "Cópia", bindings: copy }] }, layout);
  assert.ok(added.ok);

  const m2 = parseKeymap(added.text);
  assert.equal(m2.layers.length, n + 2);
  assert.equal(m2.layers[n].displayName, "Nova");
  assert.ok(m2.layers[n].bindings.every((b) => b.ref === "trans"));
  assert.deepEqual(m2.layers[n + 1].bindings, copy);
  assert.equal(new Set(m2.layers.map((l) => l.name)).size, n + 2, "nomes de nó únicos");
  assert.deepEqual(m2.layers.slice(0, n).map((l) => l.bindings), s.model.layers.map((l) => l.bindings));
  assert.equal(s.model.layers.length, n, "a sessão não muda");

  const s2 = openSession(added.text);
  const removed = applyEdits(s2, { layers: plain(s2.model).slice(0, n) }, layout);
  assert.ok(removed.ok);
  assert.equal(removed.text, SAMPLE);
});

test("layers: mais de 32 é recusado", () => {
  const s = openSession(SAMPLE);
  const layers = Array.from({ length: 33 }, () => ({ bindings: s.model.layers[0].bindings }));
  assert.equal(applyEdits(s, { layers }, layout).ok, false);
});

test("importar: recusa vazio, texto sem keymap e teclado com outro nº de teclas", () => {
  assert.ok(checkImport(SAMPLE, layout).ok);
  assert.equal(checkImport("", layout).ok, false);
  assert.equal(checkImport("não é um keymap", layout).ok, false);
  assert.equal(checkImport(SAMPLE, { ...layout, keyCount: layout.keyCount - 1 }).ok, false);
});

test("catálogo: usar um behavior novo acrescenta o header dele, uma vez só", () => {
  const s = openSession(SAMPLE);
  const layers = plain(s.model);
  layers[0].bindings[0] = { ref: "mkp", params: ["LCLK"] };
  layers[0].bindings[1] = { ref: "msc", params: ["SCRL_UP"] };
  layers[0].bindings[2] = { ref: "rgb_ug", params: ["RGB_TOG"] };
  layers[0].bindings[3] = { ref: "soft_off", params: [] };
  const r = applyEdits(s, { layers }, layout);
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.equal(r.text.split("#include <dt-bindings/zmk/pointing.h>").length, 2);
  assert.equal(r.text.split("#include <dt-bindings/zmk/rgb.h>").length, 2);
  assert.ok(r.text.indexOf("pointing.h") < r.text.indexOf("/ {"), "junto dos outros includes");
  // salvar de novo não repete o include
  const again = openSession(r.text);
  assert.equal(applyEdits(again, { layers: plain(again.model) }, layout).text, r.text);
  // aridade: BL_SET leva nível; rgb aceita RGB_COLOR_HSB(h, s, b) com espaços
  layers[0].bindings[0] = { ref: "bl", params: ["BL_SET", "50"] };
  layers[0].bindings[1] = { ref: "rgb_ug", params: ["RGB_COLOR_HSB(128,", "100,", "100)"] };
  layers[0].bindings[2] = { ref: "mkp", params: [] };
  const v = applyEdits(s, { layers }, layout).errors.validation;
  assert.deepEqual(v.errors.map((e) => e.pos), [2]);
});

// ---- combos ----
const COMBOS = `/ {
    combos {
        compatible = "zmk,combos";

        combo_esc {
            timeout-ms = <50>;
            key-positions = <0  1>; // q + w
            bindings = <&kp ESC>;
            require-prior-idle-ms = <150>;
            slow-release;
        };

        combo_tab {
            key-positions = <LT1 LT2>;
            bindings = <&kp TAB>;
            layers = <0 1>;
        };
    };

`;
const WITH_COMBOS = SAMPLE.replace(/\/ \{\n(?=[\s\S]*?keymap \{)(?![\s\S]*\/ \{\n[\s\S]*keymap \{)/, COMBOS);
const combosOf = (m) => m.combos.map((c) => ({ name: c.name, positions: c.positions, binding: c.binding, timeoutMs: c.timeoutMs, layers: c.layers }));

test("combos: lê os nós e o save sem mudança não toca no arquivo", () => {
  assert.notEqual(WITH_COMBOS, SAMPLE);
  const s = openSession(WITH_COMBOS);
  assert.deepEqual(combosOf(s.model), [
    { name: "combo_esc", positions: ["0", "1"], binding: { ref: "kp", params: ["ESC"] }, timeoutMs: 50, layers: null },
    { name: "combo_tab", positions: ["LT1", "LT2"], binding: { ref: "kp", params: ["TAB"] }, timeoutMs: null, layers: ["0", "1"] },
  ]);
  const r = applyEdits(s, { layers: plain(s.model), combos: combosOf(s.model) }, layout);
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.equal(r.text, WITH_COMBOS);
  assert.equal(applyEdits(s, { layers: plain(s.model) }, layout).text, WITH_COMBOS, "payload sem combos não mexe neles");
});

test("combos: editar reescreve só o que mudou; criar e apagar", () => {
  const s = openSession(WITH_COMBOS);
  const combos = combosOf(s.model);
  combos[0] = { ...combos[0], positions: ["2", "3", "4"], binding: { ref: "mkp", params: ["LCLK"] }, timeoutMs: null, layers: ["0"] };
  combos[1] = { ...combos[1], layers: null, timeoutMs: 40 };
  combos.push({ name: "combo_new", positions: ["10", "11"], binding: { ref: "kp", params: ["RET"] }, timeoutMs: 30, layers: null });
  const r = applyEdits(s, { layers: plain(s.model), combos }, layout);
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.deepEqual(combosOf(parseKeymap(r.text)), combos);
  assert.match(r.text, /require-prior-idle-ms = <150>;\n\s+slow-release;/, "propriedades que o editor não conhece ficam");
  assert.match(r.text, /key-positions = <2 3 4>; \/\/ q \+ w/, "comentário da linha fica");
  assert.ok(r.text.includes("#include <dt-bindings/zmk/pointing.h>"), "header do behavior novo");
  assert.deepEqual(parseKeymap(r.text).layers.map((l) => l.bindings), s.model.layers.map((l) => l.bindings));

  const s2 = openSession(r.text);
  const gone = applyEdits(s2, { layers: plain(s2.model), combos: [] }, layout);
  assert.ok(gone.ok);
  assert.equal(parseKeymap(gone.text).combos.length, 0);
});

test("combos: num arquivo sem nó combos, cria o nó antes do keymap", () => {
  const s = openSession(SAMPLE);
  assert.equal(s.model.combos.length, 0);
  const combos = [{ name: "combo_esc", positions: ["0", "1"], binding: { ref: "kp", params: ["ESC"] }, timeoutMs: 50, layers: null }];
  const r = applyEdits(s, { layers: plain(s.model), combos }, layout);
  assert.ok(r.ok, JSON.stringify(r.errors));
  const m = parseKeymap(r.text);
  assert.deepEqual(combosOf(m), combos);
  assert.ok(r.text.indexOf('compatible = "zmk,combos"') < r.text.indexOf('compatible = "zmk,keymap"'));
  assert.deepEqual(m.layers.map((l) => l.bindings), s.model.layers.map((l) => l.bindings));
  // e o caminho de volta ao segundo combo usa o nó já existente
  const s2 = openSession(r.text);
  const more = applyEdits(s2, { layers: plain(s2.model), combos: [...combos, { ...combos[0], name: "combo_two", positions: ["2", "3"] }] }, layout);
  assert.equal(parseKeymap(more.text).combos.length, 2);
  assert.equal(more.text.split("zmk,combos").length, 2);
});

test("combos: validação", () => {
  const s = openSession(SAMPLE);
  const ok = { name: "c1", positions: ["0", "1"], binding: { ref: "kp", params: ["ESC"] }, timeoutMs: 50, layers: null };
  const errs = (c) => applyEdits(s, { layers: plain(s.model), combos: [].concat(c) }, layout).errors.validation.errors.length;
  assert.equal(errs(ok), 0);
  assert.equal(errs({ ...ok, name: "1 bad" }), 1);
  assert.equal(errs({ ...ok, positions: ["0"] }), 1);
  assert.equal(errs({ ...ok, positions: ["0", "0"] }), 1);
  assert.equal(errs({ ...ok, positions: ["0", String(layout.keyCount)] }), 1);
  assert.equal(errs({ ...ok, binding: { ref: "kp", params: [] } }), 1);
  assert.equal(errs({ ...ok, binding: null }), 1);
  assert.equal(errs({ ...ok, timeoutMs: 0 }), 1);
  assert.equal(errs({ ...ok, layers: ["99"] }), 1);
  assert.equal(errs([ok, ok]), 1);
});

// ---- layers condicionais ----
const condOf = (m) => m.condLayers.map((c) => ({ name: c.name, ifLayers: c.ifLayers, thenLayer: c.thenLayer }));

test("layers condicionais: criar do zero, editar, no-op e apagar", () => {
  const s = openSession(SAMPLE);
  assert.equal(s.model.condLayers.length, 0);
  const tri = [{ name: "tri_layer", ifLayers: ["1", "2"], thenLayer: "3" }];
  const r = applyEdits(s, { layers: plain(s.model), condLayers: tri }, layout);
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.match(r.text, /conditional_layers \{\n\s+compatible = "zmk,conditional-layers";\n\n\s+tri_layer \{\n\s+if-layers = <1 2>;\n\s+then-layer = <3>;\n\s+\};\n\s+\};\n\n\s+keymap \{/);

  const s2 = openSession(r.text);
  assert.deepEqual(condOf(s2.model), tri);
  assert.equal(applyEdits(s2, { layers: plain(s2.model), condLayers: tri, combos: [] }, layout).text, r.text);
  const edited = applyEdits(s2, { layers: plain(s2.model), condLayers: [{ ...tri[0], ifLayers: ["0", "1"], thenLayer: "2" }] }, layout);
  assert.deepEqual(condOf(parseKeymap(edited.text)), [{ name: "tri_layer", ifLayers: ["0", "1"], thenLayer: "2" }]);
  assert.equal(parseKeymap(applyEdits(s2, { layers: plain(s2.model), condLayers: [] }, layout).text).condLayers.length, 0);

  // combo + layer condicional criados juntos num arquivo sem nenhum dos dois nós
  const both = applyEdits(s, { layers: plain(s.model), condLayers: tri, combos: [{ name: "c1", positions: ["0", "1"], binding: { ref: "kp", params: ["ESC"] }, timeoutMs: null, layers: null }] }, layout);
  const mb = parseKeymap(both.text);
  assert.deepEqual([mb.combos.length, mb.condLayers.length, mb.layers.length], [1, 1, s.model.layers.length]);
});

test("layers condicionais: validação", () => {
  const s = openSession(SAMPLE);
  const errs = (c) => applyEdits(s, { layers: plain(s.model), condLayers: [].concat(c) }, layout).errors.validation.errors.length;
  const ok = { name: "tri", ifLayers: ["1", "2"], thenLayer: "3" };
  assert.equal(errs(ok), 0);
  assert.equal(errs({ ...ok, ifLayers: [] }), 1);
  assert.equal(errs({ ...ok, thenLayer: null }), 1);
  assert.equal(errs({ ...ok, thenLayer: "1" }), 1);
  assert.equal(errs({ ...ok, thenLayer: "99" }), 1);
  assert.equal(errs([ok, ok]), 1);
});

// ---- encoders (sensor-bindings) ----
const withSensors = (m) => m.layers.map((l) => ({ displayName: l.displayName, bindings: l.bindings, sensors: l.sensors }));

test("encoders: lê, edita, cria numa layer que herdava e volta a herdar", () => {
  const s = openSession(SAMPLE);
  const has = s.model.layers.map((l) => !!l.sensors);
  assert.ok(has.includes(true) && has.includes(false), "o exemplo tem layer com e sem sensor-bindings");
  const on = has.indexOf(true), off = has.indexOf(false);
  assert.deepEqual(s.model.layers[on].sensors, [{ ref: "inc_dec_kp", params: ["C_VOL_UP", "C_VOL_DN"] }]);
  assert.equal(applyEdits(s, { layers: withSensors(s.model) }, layout).text, SAMPLE, "no-op");
  assert.equal(applyEdits(s, { layers: plain(s.model) }, layout).text, SAMPLE, "payload sem sensors não mexe");

  const layers = withSensors(s.model);
  layers[on].sensors = [{ ref: "inc_dec_kp", params: ["PG_UP", "PG_DN"] }];
  layers[off].sensors = [{ ref: "inc_dec_kp", params: ["C_BRI_UP", "C_BRI_DN"] }];
  const r = applyEdits(s, { layers }, layout);
  assert.ok(r.ok, JSON.stringify(r.errors));
  const m = parseKeymap(r.text);
  assert.deepEqual(m.layers.map((l) => l.sensors), layers.map((l) => l.sensors));
  assert.deepEqual(m.layers.map((l) => l.bindings), s.model.layers.map((l) => l.bindings));

  const s2 = openSession(r.text);
  const back = withSensors(s2.model);
  back[on].sensors = s.model.layers[on].sensors;
  back[off].sensors = null;
  assert.equal(applyEdits(s2, { layers: back }, layout).text, SAMPLE);
});

test("encoders: layer nova leva os dela; validação", () => {
  const s = openSession(SAMPLE);
  const layers = withSensors(s.model);
  const enc = [{ ref: "inc_dec_kp", params: ["LEFT", "RIGHT"] }];
  const r = applyEdits(s, { layers: [...layers, { displayName: "X", bindings: layers[0].bindings, sensors: enc }] }, layout);
  assert.deepEqual(parseKeymap(r.text).layers.at(-1).sensors, enc);
  const errs = (sensors) => { const l = withSensors(s.model); l[0].sensors = sensors; return applyEdits(s, { layers: l }, layout).errors.validation.errors.length; };
  assert.equal(errs([{ ref: "inc_dec_kp", params: ["LEFT"] }]), 1);
  const l = withSensors(s.model); l[1].sensors = [...enc, ...enc];
  assert.equal(applyEdits(s, { layers: l }, layout).errors.validation.errors.length, 1, "contagem diferente da 1ª layer");
});

// ---- mover e apagar layer em qualquer posição ----
import { reorderLayers } from "../src/keymap/reorder.js";

// Para cada binding que aponta uma layer: [layer de origem, posição, NOME da layer de destino].
function layerTargets(text) {
  const m = parseKeymap(text);
  const at = new Map([["mo", 0], ["to", 0], ["tog", 0], ["sl", 0], ["lt", 0], ...m.behaviors.filter((b) => b.isHoldTap && ["mo", "to", "tog", "sl", "lt"].includes(b.bindingRefs[0])).map((b) => [b.ref, 0])]);
  return m.layers.flatMap((l) => l.bindings.map((b, pos) => (at.has(b.ref) ? `${l.name}@${pos}→${m.layers[Number(b.params[at.get(b.ref)])]?.name}` : null)).filter(Boolean)).sort();
}

test("reordenar: as teclas de layer continuam apontando para a mesma layer", () => {
  const m = parseKeymap(SAMPLE);
  const n = m.layers.length;
  assert.ok(layerTargets(SAMPLE).length >= 3, "o exemplo tem teclas de layer");
  const order = [0, n - 1, ...Array.from({ length: n - 2 }, (_, i) => i + 1)]; // última vira a segunda
  const r = reorderLayers(SAMPLE, order);
  assert.ok(r.ok, JSON.stringify(r.errors));
  const moved = parseKeymap(r.text);
  assert.deepEqual(moved.layers.map((l) => l.name), order.map((i) => m.layers[i].name));
  assert.deepEqual(layerTargets(r.text), layerTargets(SAMPLE));
  assert.equal(validateKeymap(moved, layout.keyCount).valid, true);
  // bindings que não são de layer não mudam
  const plainKeys = (x) => x.layers.map((l) => [l.name, l.bindings.filter((b) => b.ref === "kp").map(bindingToString).join(" ")]).sort();
  assert.deepEqual(plainKeys(moved), plainKeys(m));
  // desfazer devolve o arquivo original
  const back = order.map((_, i) => order.indexOf(i));
  assert.equal(reorderLayers(r.text, back).text, SAMPLE);
  assert.equal(reorderLayers(SAMPLE, m.layers.map((_, i) => i)).text, SAMPLE, "ordem igual não muda nada");
});

const SMALL = `#define NAV 1
#define SYM (2) // símbolos
#define OTHER 2
/ {
    behaviors {
        lm: lm {
            compatible = "zmk,behavior-hold-tap";
            #binding-cells = <2>;
            bindings = <&mo>, <&kp>;
        };
    };
    macros {
        jump: jump {
            compatible = "zmk,behavior-macro";
            #binding-cells = <0>;
            bindings = <&macro_tap &to 2 &kp A>;
        };
    };
    combos {
        compatible = "zmk,combos";
        c1 { key-positions = <0 1>; bindings = <&mo SYM>; layers = <0 NAV>; };
    };
    conditional_layers {
        compatible = "zmk,conditional-layers";
        tri { if-layers = <1 2>; then-layer = <3>; };
    };
    keymap {
        compatible = "zmk,keymap";
        base { bindings = <&mo NAV &lm 2 B>; };

        // navegação
        nav { bindings = <&trans &kp C>; };
        sym { bindings = <&kp D &jump>; };
        adj { bindings = <&kp E &kp F>; };
        spare { bindings = <&kp G &kp H>; };
    };
};
`;

test("reordenar: corrige macros, hold-tap do usuário, combos, layers condicionais e #define", () => {
  const r = reorderLayers(SMALL, [0, 2, 1, 3, 4]); // troca nav e sym
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.match(r.text, /#define NAV 2\n#define SYM \(1\) \/\/ símbolos\n#define OTHER 2\n/, "só os #define usados como layer mudam");
  assert.match(r.text, /bindings = <&macro_tap &to 1 &kp A>/);
  assert.match(r.text, /base \{ bindings = <&mo NAV &lm 1 B>; \};/);
  assert.match(r.text, /layers = <0 NAV>/);
  assert.match(r.text, /if-layers = <2 1>; then-layer = <3>;/);
  assert.match(r.text, /base \{[^\n]*\n\n        sym \{[^\n]*\n        \/\/ navegação\n        nav \{/, "o comentário acompanha a layer");
  assert.deepEqual(parseKeymap(r.text).layers.map((l) => l.name), ["base", "sym", "nav", "adj", "spare"]);
});

test("apagar layer do meio: renumera as seguintes; recusa se ainda é usada", () => {
  const ok = reorderLayers(SMALL, [0, 1, 2, 3]); // apaga `spare`, sem referência
  assert.ok(ok.ok);
  assert.equal(parseKeymap(ok.text).layers.length, 4);
  const mid = reorderLayers(SMALL.replace("&lm 2 B", "&kp B").replace("&to 2", "&to 4").replace("#define SYM (2)", "#define SYM (4)").replace("if-layers = <1 2>", "if-layers = <1 4>"), [0, 1, 3, 4]);
  assert.ok(mid.ok, JSON.stringify(mid.errors));
  assert.match(mid.text, /&to 3 &kp A/);
  assert.match(mid.text, /#define SYM \(3\)/);
  assert.match(mid.text, /if-layers = <1 3>; then-layer = <2>;/);
  assert.deepEqual(parseKeymap(mid.text).layers.map((l) => l.name), ["base", "nav", "adj", "spare"]);

  const used = reorderLayers(SMALL, [0, 1, 3, 4]); // `sym` é usada por macro, hold-tap, #define e condicional
  assert.equal(used.ok, false);
  assert.ok(used.errors.every((e) => e.includes('"sym"')) && used.errors.length >= 3, used.errors.join(" | "));
  assert.equal(reorderLayers(SMALL, [0, 0]).ok, false);
  assert.equal(reorderLayers(SMALL, []).ok, false);
  assert.equal(reorderLayers(SMALL, [0, 9]).ok, false);
  const noDefine = reorderLayers(SMALL.replace("#define NAV 1\n", ""), [0, 2, 1, 3, 4]);
  assert.equal(noDefine.ok, false);
  assert.match(noDefine.errors.join(" "), /NAV/);
});

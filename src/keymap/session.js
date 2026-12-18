// Sessão de edição sobre o texto de um `.keymap`, sem IO: a mesma lógica serve o
// servidor local (arquivo em disco) e o modo online (browser + API do GitHub).

import { parseKeymap } from "./parser.js";
import { serializeKeymap, snapshotBindings, snapshotDisplayNames } from "./serializer.js";
import { validateKeymap, validateBehaviors, effectiveCatalog, FLAVOR_OPTIONS } from "./validate.js";
import { PARAM_OPTIONS, PARAM_TYPE_DESC } from "./catalog.js";
import { BEHAVIOR_TYPES, behaviorTypeOptions } from "./behaviorTypes.js";
import { applyIncoming } from "./apply.js";
import { diffText } from "./diff.js";
import { visualDiff } from "./visualDiff.js";
import { reorderLayers } from "./reorder.js";

export function openSession(text) {
  const model = parseKeymap(text);
  return { model, original: snapshotBindings(model), originalDN: snapshotDisplayNames(model) };
}

// Payload que a UI consome. `info` = { keymapPath, profile: { name, keyboard } }.
export function sessionPayload(s, layout, info) {
  const m = s.model;
  return {
    ...info,
    layout,
    catalog: effectiveCatalog(m.customBehaviors),
    paramOptions: PARAM_OPTIONS,
    flavorOptions: FLAVOR_OPTIONS,
    behaviorTypes: BEHAVIOR_TYPES,
    behaviorTypeOptions: behaviorTypeOptions(),
    paramTypeDesc: PARAM_TYPE_DESC,
    behaviors: m.behaviors.map((b) => ({ ref: b.ref, compatible: b.compatible, isHoldTap: b.isHoldTap, config: b.config })),
    layers: m.layers.map((l) => ({ name: l.name, displayName: l.displayName, bindings: l.bindings, sensors: l.sensors })),
    combos: m.combos.map((c) => ({ name: c.name, positions: c.positions, binding: c.binding, timeoutMs: c.timeoutMs, layers: c.layers })),
    condLayers: m.condLayers.map((c) => ({ name: c.name, ifLayers: c.ifLayers, thenLayer: c.thenLayer })),
    validation: validateKeymap(m, layout.keyCount),
  };
}

// Aplica o payload da UI numa CÓPIA do modelo e valida. Nunca muta a sessão.
// `text` é o `.keymap` resultante (null quando inválido).
export function applyEdits(s, incoming, layout) {
  const draft = structuredClone(s.model);
  const { newBehaviorErrors } = applyIncoming(draft, incoming);
  const validation = validateKeymap(draft, layout.keyCount);
  const behaviorValidation = validateBehaviors(draft);
  const ok = validation.valid && behaviorValidation.valid && !newBehaviorErrors.length;
  const text = ok ? serializeKeymap(draft, s.original, layout.rows, s.originalDN) : null;
  return { ok, draft, text, errors: { validation, behaviorValidation, newBehaviorErrors } };
}

const diffSide = (m) => ({ layers: m.layers, dn: m.layers.map((l) => l.displayName ?? null), behaviors: m.behaviors, combos: m.combos, cond: m.condLayers });
const modelDiff = (before, after) => {
  const a = diffSide(before), b = diffSide(after);
  return visualDiff({
    layersBefore: a.layers, layersAfter: b.layers, dnBefore: a.dn, dnAfter: b.dn,
    behaviorsBefore: a.behaviors, behaviorsAfter: b.behaviors, combosBefore: a.combos, combosAfter: b.combos, condBefore: a.cond, condAfter: b.cond,
  });
};

// Dry-run do save: diff (texto salvo atual × serialização pendente) + diff visual.
export async function previewEdits(s, incoming, layout, currentText) {
  const r = applyEdits(s, incoming, layout);
  if (!r.ok) return { ok: false, changed: false, diff: "", ...r.errors };
  const { changed, diff } = await diffText(currentText, r.text, { labelA: "atual", labelB: "pendente" });
  return { ok: true, changed, diff, visual: modelDiff(s.model, r.draft), ...r.errors };
}

// Diff textual + visual entre dois `.keymap` (antes = a, depois = b). `visual` é null
// se `a` não existe ou se algum lado não parseia (a UI cai no diff textual).
export async function compareTexts(a, b, labels) {
  const { changed, diff } = await diffText(a, b, labels);
  let visual = null;
  if (a != null && b != null) {
    try {
      const after = parseKeymap(b);
      visual = {
        ...modelDiff(parseKeymap(a), after),
        afterLayers: after.layers.map((l) => ({ name: l.name, displayName: l.displayName ?? null, bindings: l.bindings })),
      };
    } catch {
      visual = null;
    }
  }
  return { changed, diff, visual };
}

// Texto do `.keymap` com as edições pendentes aplicadas, para baixar como arquivo.
export function exportEdits(s, incoming, layout) {
  const r = applyEdits(s, incoming, layout);
  return r.ok ? { ok: true, text: r.text } : { ok: false, ...r.errors };
}

// Confere um `.keymap` enviado pelo usuário antes de ele substituir o atual: precisa
// parsear e ter o número de teclas deste teclado. Os demais avisos aparecem depois de abrir.
export function checkImport(text, layout) {
  if (typeof text !== "string" || !text.trim()) return { ok: false, error: "Arquivo vazio." };
  if (text.length > 200_000) return { ok: false, error: "Arquivo grande demais para um .keymap." };
  let model;
  try { model = parseKeymap(text); } catch (e) { return { ok: false, error: e.message }; }
  const wrong = validateKeymap(model, layout.keyCount).errors.filter((e) => e.kind === "layer-size" || e.kind === "layer-count");
  return wrong.length ? { ok: false, error: wrong[0].message + " O arquivo é deste teclado?" } : { ok: true };
}

// Reordena/apaga layers já com as edições pendentes aplicadas (a interface manda tudo junto,
// e `order` usa os índices que ela está mostrando). → { ok, text } ou os erros.
export function reorderEdits(s, incoming, layout, order) {
  const r = applyEdits(s, incoming, layout);
  if (!r.ok) return { ok: false, ...r.errors };
  return reorderLayers(r.text, order);
}

// Aplica um payload de edição (layers + behaviors + newBehaviors) sobre um modelo.
// Mesma lógica usada pelo save e pelo dry-run (preview) — o preview roda numa CÓPIA
// do modelo, então esta função pode mutar livremente o `model` que recebe.

import { typeFor } from "./behaviorTypes.js";
import { validateNewBehavior } from "./validate.js";

export function applyIncoming(model, incoming) {
  // A lista de layers manda na quantidade: a mais = layers novas no fim; a menos = apaga
  // as últimas. Só no fim porque &mo/&lt/combos apontam layers pelo índice.
  const count = Array.isArray(incoming.layers) ? incoming.layers.length : 0;
  if (count) {
    model.removedLayers = model.layers.splice(count);
    while (model.layers.length < count) {
      let name = `layer_${model.layers.length}`;
      while (model.layers.some((l) => l.name === name)) name += "_";
      model.layers.push({ name, displayName: null, bindings: [], isNew: true });
    }
  }

  // Bindings/nomes por índice de layer.
  (incoming.layers || []).forEach((l, i) => {
    const layer = model.layers[i];
    if (!layer) return;
    if (Array.isArray(l.bindings)) {
      layer.bindings = l.bindings.map((b) => ({ ref: b.ref, params: Array.isArray(b.params) ? b.params : [] }));
    }
    if (l.sensors !== undefined) {
      layer.sensors = Array.isArray(l.sensors) ? l.sensors.map((b) => ({ ref: String(b.ref), params: (b.params || []).map(String) })) : null;
    }
    if (l.displayName !== undefined) {
      layer.displayName = l.displayName === null ? null : String(l.displayName);
    }
  });

  // Combos: a lista enviada é a lista inteira. Casa por nome; nome novo = combo novo,
  // nome que sumiu = combo apagado. Sem `combos` no payload, nada muda.
  if (Array.isArray(incoming.combos)) {
    const byName = new Map(model.combos.map((c) => [c.name, c]));
    const names = new Set(incoming.combos.map((c) => String(c.name ?? "").trim()));
    model.removedCombos = model.combos.filter((c) => !names.has(c.name));
    model.combos = incoming.combos.map((inC) => {
      const name = String(inC.name ?? "").trim();
      const c = byName.get(name) || { name, isNew: true };
      byName.delete(name); // nome repetido no payload vira um segundo combo, que a validação recusa
      c.positions = (inC.positions || []).map(String);
      c.binding = inC.binding ? { ref: String(inC.binding.ref), params: (inC.binding.params || []).map(String) } : null;
      c.timeoutMs = inC.timeoutMs == null || inC.timeoutMs === "" ? null : Number(inC.timeoutMs);
      c.layers = Array.isArray(inC.layers) && inC.layers.length ? inC.layers.map(String) : null;
      return c;
    });
  }

  // Layers condicionais: mesma regra dos combos (lista inteira, casada por nome).
  if (Array.isArray(incoming.condLayers)) {
    const byName = new Map(model.condLayers.map((c) => [c.name, c]));
    const names = new Set(incoming.condLayers.map((c) => String(c.name ?? "").trim()));
    model.removedCondLayers = model.condLayers.filter((c) => !names.has(c.name));
    model.condLayers = incoming.condLayers.map((inC) => {
      const name = String(inC.name ?? "").trim();
      const c = byName.get(name) || { name, isNew: true };
      byName.delete(name);
      c.ifLayers = (inC.ifLayers || []).map(String);
      c.thenLayer = inC.thenLayer == null || inC.thenLayer === "" ? null : String(inC.thenLayer);
      return c;
    });
  }

  // Config de behaviors existentes (qualquer tipo conhecido): casa por ref e aplica por schema.
  if (Array.isArray(incoming.behaviors)) {
    for (const inB of incoming.behaviors) {
      const b = model.behaviors.find((x) => x.ref === inB.ref);
      const t = b && typeFor(b.compatible);
      if (!t || !inB.config) continue;
      for (const prop of t.props) {
        if (inB.config[prop.key] === undefined) continue;
        const v = inB.config[prop.key];
        b.config[prop.key] = v === null || v === "" ? null : prop.type === "number" ? Number(v) : v;
      }
    }
  }

  // Criar novos behaviors (valida cada um; nomes únicos considerando os já na fila).
  const newBehaviorErrors = [];
  if (Array.isArray(incoming.newBehaviors) && incoming.newBehaviors.length) {
    const existing = model.behaviors.map((b) => b.ref);
    const queued = [];
    for (const nb of incoming.newBehaviors) {
      const v = validateNewBehavior(nb, [...existing, ...queued]);
      if (!v.valid) { newBehaviorErrors.push(...v.errors); continue; }
      queued.push(nb.ref.trim());
      model.newBehaviors.push({ ref: nb.ref.trim(), compatible: nb.compatible, config: nb.config || {}, bindings: nb.bindings || [] });
    }
  }

  return { newBehaviorErrors };
}

// Validação (task 3.3 / capability agent-keymap-editing):
// - contagem de bindings por layer == nº de posições físicas do teclado;
// - aridade de cada binding cujo behavior está no catálogo (behaviors custom e
//   desconhecidos são opacos: não travam, mas ainda contam como 1 posição).

import { baseBehavior, arityOf, effectiveCatalog } from "./catalog.js";

export const MAX_LAYERS = 32; // limite do ZMK

// Mensagem de erro de aridade de um binding do catálogo (null = ok ou behavior opaco).
function arityError(b) {
  const entry = baseBehavior(b.ref);
  if (!entry) return null; // custom/desconhecido → opaco
  const { min, max } = arityOf(entry);
  const n = b.params.length;
  if (n >= min && n <= max) return null;
  return `&${b.ref} recebeu ${n} parâmetro(s), esperado ${min === max ? `${min}` : `${min}–${max}`}.`;
}

export function validateKeymap(model, keyCount) {
  const errors = [];
  const custom = new Set((model.customBehaviors || []).map((c) => c.ref));
  if (model.layers.length > MAX_LAYERS) {
    errors.push({ kind: "layer-count", message: `O keymap tem ${model.layers.length} layers; o ZMK aceita no máximo ${MAX_LAYERS}.` });
  }

  // Nº de encoders = o da primeira layer que os define; as demais têm de bater.
  const encoders = model.layers.find((l) => l.sensors)?.sensors.length || 0;
  for (const layer of model.layers) {
    const label = layer.displayName || layer.name;

    if (layer.bindings.length !== keyCount) {
      errors.push({
        layer: label,
        kind: "layer-size",
        message: `Layer "${label}" tem ${layer.bindings.length} bindings, esperado ${keyCount} (posições do teclado).`,
      });
    }

    (layer.sensors || []).forEach((b, i) => {
      if (b.ref === "inc_dec_kp" && b.params.length !== 2) {
        errors.push({ layer: label, kind: "sensor", message: `Layer "${label}", encoder ${i}: &inc_dec_kp precisa de 2 teclas (horário e anti-horário).` });
      }
    });
    if (layer.sensors && encoders && layer.sensors.length !== encoders) {
      errors.push({ layer: label, kind: "sensor", message: `Layer "${label}" tem ${layer.sensors.length} encoder(s) em sensor-bindings; as outras layers têm ${encoders}.` });
    }

    layer.bindings.forEach((b, pos) => {
      const bad = arityError(b);
      if (bad) errors.push({ layer: label, kind: "arity", pos, message: `Layer "${label}", posição ${pos}: ${bad}` });
    });
  }

  // Combos. Tokens não numéricos (#define) são opacos: não dá pra conferir daqui.
  const isNum = (t) => /^\d+$/.test(t);
  const seen = new Set();
  for (const c of model.combos || []) {
    const err = (message) => errors.push({ kind: "combo", combo: c.name, message: `Combo "${c.name}": ${message}` });
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(c.name)) err("nome inválido (use letras, números e _, começando por letra ou _).");
    if (seen.has(c.name)) err("já existe outro combo com este nome.");
    seen.add(c.name);
    if (c.positions.length < 2) err("escolha pelo menos 2 teclas.");
    if (new Set(c.positions).size !== c.positions.length) err("a mesma tecla aparece duas vezes.");
    const off = c.positions.find((p) => isNum(p) && Number(p) >= keyCount);
    if (off != null) err(`a posição ${off} não existe neste teclado (0 a ${keyCount - 1}).`);
    if (!c.binding) err("falta a função (binding).");
    else if (arityError(c.binding)) err(arityError(c.binding));
    if (c.timeoutMs != null && !(Number.isInteger(c.timeoutMs) && c.timeoutMs > 0)) err("o tempo (timeout-ms) deve ser um inteiro maior que 0.");
    const noLayer = (c.layers || []).find((l) => isNum(l) && Number(l) >= model.layers.length);
    if (noLayer != null) err(`a layer ${noLayer} não existe.`);
  }

  const seenCond = new Set();
  for (const c of model.condLayers || []) {
    const err = (message) => errors.push({ kind: "cond-layer", name: c.name, message: `Layer condicional "${c.name}": ${message}` });
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(c.name)) err("nome inválido (use letras, números e _, começando por letra ou _).");
    if (seenCond.has(c.name)) err("já existe outra com este nome.");
    seenCond.add(c.name);
    if (!c.ifLayers.length) err("marque as layers que precisam estar ativas.");
    if (c.thenLayer == null) err("escolha a layer que será ativada.");
    else if (c.ifLayers.includes(c.thenLayer)) err("a layer ativada não pode ser uma das condições.");
    const noLayer = [...c.ifLayers, c.thenLayer].find((l) => l != null && isNum(l) && Number(l) >= model.layers.length);
    if (noLayer != null) err(`a layer ${noLayer} não existe.`);
  }

  return { valid: errors.length === 0, errors };
}

import { typeFor, FLAVOR_OPTIONS } from "./behaviorTypes.js";

// Valida as props de um objeto de config contra o schema do tipo.
function validateConfigAgainst(type, ref, config, errors) {
  for (const prop of type.props) {
    const v = config?.[prop.key];
    if (v == null || v === "") continue;
    if (prop.type === "number" && (!Number.isInteger(Number(v)) || Number(v) < 0)) {
      errors.push({ behavior: ref, prop: prop.key, message: `${ref}: ${prop.dt} deve ser um inteiro ≥ 0 (recebido "${v}").` });
    }
    if (prop.type === "enum" && !prop.options.includes(v)) {
      errors.push({ behavior: ref, prop: prop.key, message: `${ref}: ${prop.dt} inválido "${v}" (use ${prop.options.join(", ")}).` });
    }
  }
}

// Valida a config dos behaviors (qualquer tipo conhecido): props numéricas ≥ 0, enums válidos.
export function validateBehaviors(model) {
  const errors = [];
  for (const b of model.behaviors || []) {
    const t = typeFor(b.compatible);
    if (t) validateConfigAgainst(t, b.ref, b.config, errors);
  }
  return { valid: errors.length === 0, errors };
}

// Valida a definição de um novo behavior antes de inserir.
export function validateNewBehavior(nb, existingRefs) {
  const errors = [];
  const ref = (nb.ref || "").trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(ref)) errors.push({ message: `Nome inválido "${ref}" (use letras, números e _, começando por letra/_).` });
  if (existingRefs.includes(ref)) errors.push({ message: `Já existe um behavior chamado "${ref}".` });
  const t = typeFor(nb.compatible);
  if (!t) errors.push({ message: `Tipo (compatible) desconhecido: "${nb.compatible}".` });
  else {
    if (t.bindingMode !== "none" && !(nb.bindings || []).filter((x) => String(x).trim()).length) {
      errors.push({ message: `${ref}: informe o(s) binding(s) deste tipo.` });
    }
    validateConfigAgainst(t, ref || "novo", nb.config || {}, errors);
  }
  return { valid: errors.length === 0, errors };
}

export { effectiveCatalog, FLAVOR_OPTIONS };

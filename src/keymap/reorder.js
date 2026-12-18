// Reordena ou apaga layers num `.keymap`, corrigindo tudo o que aponta layer pelo índice:
// &mo/&lt/&to/&tog/&sl, hold-taps do usuário feitos com eles, `layers` dos combos,
// layers condicionais e `#define NOME n` usados como layer. Opera no texto, para alcançar
// também macros e behaviors, que o modelo não abre. Puro, sem IO.

import { parseKeymap } from "./parser.js";

const LAYER_BEHAVIORS = ["mo", "to", "tog", "sl", "lt"]; // 1º parâmetro = layer
const IGNORED = new Set(["MACRO_PLACEHOLDER"]);

// `order`: índices antigos na ordem nova; o que faltar é apagado. Ex.: [0, 2, 1] troca as
// duas últimas de três; [0, 2] apaga a do meio.
// → { ok: true, text } ou { ok: false, errors: [mensagem] }.
export function reorderLayers(text, order) {
  const model = parseKeymap(text);
  const n = model.layers.length;
  const valid = Array.isArray(order) && order.length >= 1 && new Set(order).size === order.length && order.every((i) => Number.isInteger(i) && i >= 0 && i < n);
  if (!valid) return { ok: false, errors: ["Ordem de layers inválida."] };
  if (model.layers.some((l) => l.nodeEnd == null)) return { ok: false, errors: ["Não consegui delimitar as layers neste arquivo."] };

  const label = (i) => model.layers[i].displayName || model.layers[i].name;
  const newIndex = new Map(order.map((old, i) => [old, i]));
  const errors = new Set();
  const defines = new Set(); // nomes de #define usados onde vai uma layer

  // Token numa posição de layer → token corrigido.
  const remap = (tok, where) => {
    const bare = /^\(?(\d+)\)?$/.exec(tok)?.[1];
    if (bare == null) {
      if (!IGNORED.has(tok)) defines.add(tok);
      return tok;
    }
    const old = Number(bare);
    if (old >= n) return tok; // já apontava pra fora: não é problema desta operação
    if (!newIndex.has(old)) {
      errors.add(`A layer "${label(old)}" ainda é usada por ${where}.`);
      return tok;
    }
    return tok.replace(bare, String(newIndex.get(old)));
  };

  // Em quais parâmetros cada behavior recebe uma layer.
  const layerParams = new Map(LAYER_BEHAVIORS.map((b) => [b, [0]]));
  for (const b of model.behaviors) {
    const at = b.bindingRefs.map((r, i) => (LAYER_BEHAVIORS.includes(r) ? i : -1)).filter((i) => i >= 0);
    if (b.isHoldTap && at.length) layerParams.set(b.ref, at);
  }

  // (1) bindings, em qualquer lugar do arquivo
  let out = text.replace(/&([A-Za-z0-9_]+)((?:[ \t]+[^\s&<>;,]+)+)/g, (all, ref, rest) => {
    const at = layerParams.get(ref);
    if (!at) return all;
    const parts = rest.split(/([ \t]+)/); // ["", ws, p0, ws, p1, ...]
    for (const i of at) if (parts[2 + i * 2] != null) parts[2 + i * 2] = remap(parts[2 + i * 2], `&${ref}`);
    return `&${ref}${parts.join("")}`;
  });

  // (2) listas de layers: combos e layers condicionais
  out = out.replace(/(?<![\w-])(layers|if-layers|then-layer)(\s*=\s*<)([^>]*)(>)/g, (all, prop, open, inner, close) =>
    prop + open + inner.replace(/[^\s]+/g, (tok) => remap(tok, prop === "layers" ? "um combo" : "uma layer condicional")) + close);

  // (3) #define NOME n, para os nomes que apareceram em posição de layer
  const seen = new Set();
  out = out.replace(/^([ \t]*#define[ \t]+)([A-Za-z_]\w*)([ \t]+)(\(?\d+\)?)(?=[ \t]*(\/\/.*|\/\*.*)?$)/gm, (all, pre, name, ws, value) => {
    if (!defines.has(name)) return all;
    seen.add(name);
    return pre + name + ws + remap(value, `#define ${name}`);
  });
  for (const name of defines) if (!seen.has(name)) errors.add(`Não sei renumerar "${name}": ele é usado como layer, mas não achei um "#define ${name} <número>" simples.`);
  if (errors.size) return { ok: false, errors: [...errors] };

  // (4) move os nós. Cada layer leva junto as linhas de comentário coladas acima dela;
  // o que separa uma posição da seguinte fica onde está.
  const layers = parseKeymap(out).layers;
  const starts = layers.map((l, i) => {
    let start = l.nodeStart;
    const floor = i ? layers[i - 1].nodeEnd : 0;
    for (;;) {
      const prev = out.lastIndexOf("\n", start - 2) + 1;
      if (prev < floor || prev >= start || !/^[ \t]*(\/\/.*|\/\*.*\*\/)[ \t]*$/.test(out.slice(prev, start - 1))) break;
      start = prev;
    }
    return start;
  });
  const node = (i) => out.slice(starts[i], layers[i].nodeEnd);
  const gap = (i) => out.slice(layers[i].nodeEnd, starts[i + 1]);
  let body = "";
  order.forEach((old, slot) => { body += node(old) + (slot < order.length - 1 ? gap(slot) : ""); });
  return { ok: true, text: out.slice(0, starts[0]) + body + out.slice(layers[n - 1].nodeEnd) };
}

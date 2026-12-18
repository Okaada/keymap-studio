// Serializer por offset (D2): monta uma lista de edições {start,end,text} — arrays
// `bindings` alterados e/ou `display-name` renomeados — e as aplica da maior offset para a
// menor, preservando o resto do arquivo byte a byte. Sem edições → arquivo idêntico (no-op).

import { bindingToString } from "./parser.js";
import { typeFor, renderBehaviorNode } from "./behaviorTypes.js";
import { baseBehavior } from "./catalog.js";

function indentBefore(text, pos) {
  const lineStart = text.lastIndexOf("\n", pos - 1) + 1;
  const line = text.slice(lineStart, pos);
  const m = /^(\s*)/.exec(line);
  return (m ? m[1] : "").replace(/[^\t ]/g, "");
}

function formatInner(bindingStrings, rows, indent) {
  const lines = [];
  for (const [startIdx, endIdx] of rows) {
    lines.push(indent + bindingStrings.slice(startIdx, endIdx).join("  "));
  }
  return "\n" + lines.join("\n") + "\n" + indent;
}

// Nome seguro para gravar como string de devicetree.
function sanitizeName(name) {
  return String(name).replace(/[\r\n]+/g, " ").replace(/"/g, '\\"').trim().slice(0, 64);
}

// model: resultado do parseKeymap (bindings/displayName possivelmente editados)
// originalByLayer: snapshot das strings de binding por layer no parse
// rows: layout.rows (quebra de linha)
// originalDisplayNames: snapshot dos display-name por layer (opcional; habilita rename)
export function serializeKeymap(model, originalByLayer, rows, originalDisplayNames = null) {
  const edits = [];
  const rowsFor = (n) => (rows && rows.length && rows[rows.length - 1][1] === n ? rows : [[0, n]]);

  // Layers apagadas: some o nó inteiro (e a linha em branco que o separava do anterior).
  for (const l of model.removedLayers || []) {
    if (l.nodeEnd == null) continue;
    const start = model.text.slice(l.nodeStart - 2, l.nodeStart) === "\n\n" ? l.nodeStart - 1 : l.nodeStart;
    edits.push({ start, end: l.nodeEnd, text: "" });
  }

  // Layers novas: nós inseridos depois da última layer existente, no formato dela.
  const added = model.layers.filter((l) => l.isNew);
  const anchor = model.layers.findLast((l) => !l.isNew);
  if (added.length && anchor?.nodeEnd != null) {
    const ni = /^[\t ]*/.exec(model.text.slice(anchor.nodeStart))[0];
    const pi = anchor.dnIndent;
    const nodes = added.map((l) => {
      const strings = l.bindings.map(bindingToString);
      return `${ni}${l.name} {\n` +
        (l.displayName ? `${pi}display-name = "${sanitizeName(l.displayName)}";\n` : "") +
        `${pi}bindings = <${formatInner(strings, rowsFor(strings.length), pi)}>;\n${ni}};\n`;
    });
    edits.push({ start: anchor.nodeEnd, end: anchor.nodeEnd, text: "\n" + nodes.join("\n") });
  }

  model.layers.forEach((layer, i) => {
    if (layer.isNew) return;
    // (a) bindings alterados
    const current = layer.bindings.map(bindingToString);
    const original = originalByLayer[i];
    const bindingsChanged =
      !original ||
      current.length !== original.length ||
      current.some((s, j) => s !== original[j]);
    if (bindingsChanged) {
      const indent = indentBefore(model.text, layer.start - 1) || "            ";
      edits.push({ start: layer.start, end: layer.end, text: formatInner(current, rowsFor(current.length), indent) });
    }

    // (b) display-name renomeado (só quando o snapshot de nomes foi fornecido)
    if (originalDisplayNames && layer.displayName !== originalDisplayNames[i]) {
      const value = sanitizeName(layer.displayName ?? "");
      if (layer.dnValue) {
        edits.push({ start: layer.dnValue.start, end: layer.dnValue.end, text: value });
      } else {
        edits.push({ start: layer.dnInsertAt, end: layer.dnInsertAt, text: `\n${layer.dnIndent}display-name = "${value}";` });
      }
    }
  });

  // (c) propriedades de behaviors alteradas (regiões carregam o valor original)
  for (const b of model.behaviors || []) {
    const t = typeFor(b.compatible);
    if (!t) continue;
    const schema = Object.fromEntries(t.props.map((p) => [p.key, p]));
    for (const key of Object.keys(b.props)) {
      const region = b.props[key];
      const cur = b.config[key];
      const orig = region ? model.text.slice(region.start, region.end) : null;
      if (String(cur ?? "") === String(orig ?? "")) continue; // sem mudança
      if (region) {
        edits.push({ start: region.start, end: region.end, text: String(cur) });
      } else if (cur != null && cur !== "") {
        const p = schema[key];
        const rhs = p.type === "number" || p.type === "mods" ? `<${cur}>` : `"${cur}"`;
        edits.push({ start: b.insertAt, end: b.insertAt, text: `${b.indent}${p.dt} = ${rhs};\n` });
      }
    }
  }

  // (d) novos behaviors a inserir no nó `behaviors { }`
  const insert = model.behaviorsInsert;
  if (insert && insert.at != null && (model.newBehaviors || []).length) {
    const nodes = model.newBehaviors
      .map((nb) => "\n" + renderBehaviorNode(nb.ref, nb.compatible, { config: nb.config || {}, bindings: nb.bindings || [] }, insert.indent))
      .join("");
    edits.push({ start: insert.at, end: insert.at, text: nodes });
  }

  // (e) header dos behaviors que passaram a ser usados nesta edição (sem ele o build falha).
  // Só os recém-usados: um arquivo que já funcionava não ganha include por tabela.
  const before = new Set(originalByLayer.flat().map((s) => s.split(" ")[0].slice(1)));
  const headers = new Set();
  for (const b of model.layers.flatMap((l) => l.bindings)) {
    const inc = before.has(b.ref) ? null : baseBehavior(b.ref)?.include;
    if (inc && !inc.some((h) => model.text.includes(h))) headers.add(inc[0]);
  }
  if (headers.size) {
    const last = [...model.text.matchAll(/^[\t ]*#include[^\n]*\n/gm)].at(-1);
    const at = last ? last.index + last[0].length : 0;
    edits.push({ start: at, end: at, text: [...headers].map((h) => `#include <${h}>\n`).join("") });
  }

  // Aplica da maior offset para a menor para não invalidar offsets pendentes.
  edits.sort((a, b) => b.start - a.start);
  let out = model.text;
  for (const e of edits) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

// Snapshots para detectar mudanças ao salvar.
export function snapshotBindings(model) {
  return model.layers.map((l) => l.bindings.map(bindingToString));
}

export function snapshotDisplayNames(model) {
  return model.layers.map((l) => l.displayName);
}

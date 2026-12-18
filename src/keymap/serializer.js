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

// Ao apagar um nó, leva junto a linha em branco que o separava do anterior.
const blankBefore = (text, start) => (text.slice(start - 2, start) === "\n\n" ? start - 1 : start);

// Edições de um nó-lista (ver parseCellNodes). `valuesOf(item)` → [[propriedade, valor|null]].
function cellNodeEdits(edits, text, items, removed, insert, nodeName, compatible, valuesOf) {
  for (const c of removed || []) edits.push({ start: blankBefore(text, c.nodeStart), end: c.nodeEnd, text: "" });
  for (const c of items.filter((x) => !x.isNew)) {
    for (const [dt, value] of valuesOf(c)) {
      if (String(value ?? "") === String(c.cells[dt] ?? "")) continue;
      const p = c.props[dt];
      if (p && value != null) edits.push({ start: p.start, end: p.end, text: String(value) });
      else if (p) edits.push({ start: p.lineStart, end: p.lineEnd, text: "" });
      else edits.push({ start: c.insertAt, end: c.insertAt, text: `${c.indent}${dt} = <${value}>;\n` });
    }
  }
  const fresh = items.filter((c) => c.isNew);
  if (!fresh.length || !insert) return;
  const unit = insert.indent.includes("\t") ? "\t" : "    ";
  const ni = insert.wrap ? insert.indent + unit : insert.indent;
  const nodes = fresh.map((c) => `${ni}${c.name} {\n` +
    valuesOf(c).filter(([, v]) => v != null).map(([dt, v]) => `${ni}${unit}${dt} = <${v}>;\n`).join("") + `${ni}};\n`);
  edits.push({
    start: insert.at, end: insert.at,
    text: insert.wrap
      ? `${insert.indent}${nodeName} {\n${ni}compatible = "${compatible}";\n\n${nodes.join("\n")}${insert.indent}};\n\n`
      : nodes.map((n) => "\n" + n).join(""),
  });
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
    edits.push({ start: blankBefore(model.text, l.nodeStart), end: l.nodeEnd, text: "" });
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
        `${pi}bindings = <${formatInner(strings, rowsFor(strings.length), pi)}>;\n` +
        (l.sensors?.length ? `${pi}sensor-bindings = <${l.sensors.map(bindingToString).join(" ")}>;\n` : "") + `${ni}};\n`;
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

    // (a2) encoders: troca o valor, apaga a linha (volta a herdar) ou cria a linha após o bindings
    const sensors = layer.sensors?.length ? layer.sensors.map(bindingToString).join(" ") : null;
    if (sensors !== (layer.sensorsOrig ?? null)) {
      const p = layer.sensorProp;
      if (p && sensors != null) edits.push({ start: p.start, end: p.end, text: sensors });
      else if (p) edits.push({ start: p.lineStart, end: p.lineEnd, text: "" });
      else if (layer.sensorInsertAt != null) edits.push({ start: layer.sensorInsertAt, end: layer.sensorInsertAt, text: `${layer.dnIndent}sensor-bindings = <${sensors}>;\n` });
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

  // (c2) combos e layers condicionais: apagados somem inteiros; nos existentes só a
  // propriedade que mudou é reescrita (o resto do nó, como require-prior-idle-ms, fica);
  // novos entram no fim do nó-lista, que é criado antes do keymap se não existir.
  const combos = model.combos || [];
  const refOf = (s) => s.split(" ")[0].slice(1);
  const comboRefsBefore = [...combos, ...(model.removedCombos || [])].map((c) => refOf(c.cells?.bindings || ""));
  cellNodeEdits(edits, model.text, combos, model.removedCombos, model.combosInsert, "combos", "zmk,combos", (c) => [
    ["key-positions", c.positions.join(" ")],
    ["bindings", c.binding ? bindingToString(c.binding) : ""],
    ["timeout-ms", c.timeoutMs],
    ["layers", c.layers ? c.layers.join(" ") : null],
  ]);
  cellNodeEdits(edits, model.text, model.condLayers || [], model.removedCondLayers, model.condInsert, "conditional_layers", "zmk,conditional-layers", (c) => [
    ["if-layers", c.ifLayers.join(" ")],
    ["then-layer", c.thenLayer],
  ]);

  // (e) header dos behaviors que passaram a ser usados nesta edição (sem ele o build falha).
  // Só os recém-usados: um arquivo que já funcionava não ganha include por tabela.
  const before = new Set([...originalByLayer.flat().map(refOf), ...comboRefsBefore]);
  const headers = new Set();
  for (const b of [...model.layers.flatMap((l) => l.bindings), ...combos.map((c) => c.binding).filter(Boolean)]) {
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

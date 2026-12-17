// Inglês nas páginas de app (/en/editor, /en/treino): traduz o texto conforme ele entra
// no DOM, a partir do português do código. Assim o app tem uma fonte só de strings e o
// que faltar no dicionário simplesmente aparece em português.
import { EXACT, PATTERNS } from "./en.js";

const ATTRS = ["title", "placeholder", "aria-label"];
// Conteúdo do usuário ou do modelo: nunca traduzir.
const SKIP = ".key, pre, code, kbd, #tr-text, #coach-model, .coach-result, #layers, .sc-tabs, #profile-select, input, textarea";
export const missing = new Set(); // diagnóstico: `(await import(<url deste módulo>)).missing`

// Tradução de um texto já sem espaços nas pontas; null se não há.
function lookup(core) {
  if (EXACT[core] != null) return EXACT[core];
  const hit = PATTERNS.find(([re]) => re.test(core));
  // Os trechos capturados (ex.: a mensagem dentro de "Erro: …") também são traduzidos.
  return hit ? core.replace(hit[0], (...m) => hit[1].replace(/\$(\d)/g, (_, i) => lookup(m[i]) ?? m[i])) : null;
}

function tr(s) {
  const core = s.trim().replace(/\s+/g, " "); // quebras de linha do HTML não fazem parte da chave
  if (!core) return s;
  const out = lookup(core);
  if (out == null) { if (/[a-zà-ú]{3}/i.test(core)) missing.add(core); return s; }
  return s.match(/^\s*/)[0] + out + s.match(/\s*$/)[0];
}

function text(node) {
  if (node.parentElement?.closest(SKIP)) return;
  const v = tr(node.nodeValue);
  if (v !== node.nodeValue) node.nodeValue = v;
}
function attrs(el) {
  for (const a of ATTRS) {
    const cur = el.getAttribute?.(a);
    if (cur) { const v = tr(cur); if (v !== cur) el.setAttribute(a, v); }
  }
}
function walk(node) {
  if (node.nodeType === Node.TEXT_NODE) return text(node);
  if (node.nodeType !== Node.ELEMENT_NODE || ["SCRIPT", "STYLE"].includes(node.tagName)) return;
  attrs(node);
  node.childNodes.forEach(walk);
}

if (document.documentElement.lang === "en") {
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === "characterData") text(m.target);
      else if (m.type === "attributes") attrs(m.target);
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  walk(document.body);
  document.title = tr(document.title);
}

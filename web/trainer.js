// Treino de digitação no SEU keymap: mostra no teclado onde está o próximo caractere,
// qual layer segurar e se precisa de Shift. Só no modo online (usa o perfil do editor).
import { api } from "./online.js";
import { boardHtml } from "./legend.js";
import { buildCharMap, locate, layerKeyPos } from "./charmap.js";
import { WORDS, SYMBOL_TOKENS, CODE_LINES } from "./words.js";

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const MODES = { words: "Palavras", symbols: "Números e símbolos", code: "Código" };

const st = {
  data: null, map: null, shiftPos: new Set(),
  mode: localStorage.getItem("ks.train.mode") || "words",
  lang: localStorage.getItem("ks.train.lang") || "pt",
  text: "", i: 0, errors: 0, miss: new Map(), start: null, end: null,
};

const pick = (list, n) => Array.from({ length: n }, () => list[Math.floor(Math.random() * list.length)]);
const reachable = (token) => [...token].every((c) => locate(st.map, c));

function newRound() {
  const source = st.mode === "words" ? WORDS[st.lang] : st.mode === "symbols" ? SYMBOL_TOKENS : CODE_LINES;
  const usable = source.filter(reachable); // só o que este keymap consegue digitar
  const n = st.mode === "words" ? 24 : st.mode === "symbols" ? 14 : 3;
  Object.assign(st, { text: usable.length ? pick(usable, n).join(" ") : "", i: 0, errors: 0, miss: new Map(), start: null, end: null });
  $("#tr-result").classList.add("hidden");
  $("#tr-text").classList.remove("miss");
  render();
}

const minutes = () => ((st.end || Date.now()) - st.start) / 60000;
const wpm = () => (st.start && st.i ? Math.round(st.i / 5 / minutes()) : 0);
const accuracy = () => (st.i + st.errors ? Math.round((st.i / (st.i + st.errors)) * 100) : 100);
const bestKey = () => `ks.train.best.${st.mode}.${st.lang}`;

function renderStats() {
  $("#tr-wpm").textContent = wpm();
  $("#tr-acc").textContent = accuracy() + "%";
  $("#tr-best").textContent = localStorage.getItem(bestKey()) || "—";
}

function render() {
  for (const b of $("#tr-modes").children) b.classList.toggle("active", b.dataset.mode === st.mode);
  $("#tr-lang").classList.toggle("hidden", st.mode !== "words");
  renderStats();

  const text = $("#tr-text");
  if (!st.text) {
    text.textContent = "Este keymap não alcança os caracteres deste modo. Tente outro modo ou ajuste o keymap no editor.";
    $("#tr-hint").textContent = "";
    return renderBoard(null);
  }
  // Palavras em blocos `nowrap` pra linha não quebrar no meio da palavra.
  let i = 0;
  text.innerHTML = st.text.split(" ").map((w, wi, all) => {
    const chars = [...w, ...(wi < all.length - 1 ? [" "] : [])].map((c) => {
      const cls = i < st.i ? "done" : i === st.i ? "cur" : "";
      i++;
      return `<span class="${cls}">${c === " " ? "&nbsp;" : esc(c)}</span>`;
    });
    return `<span class="w">${chars.join("")}</span>`;
  }).join("");

  const ch = st.text[st.i];
  const loc = ch == null ? null : locate(st.map, ch);
  const layer = loc && st.data.layers[loc.layer];
  $("#tr-hint").innerHTML = loc
    ? `Próxima: <kbd>${ch === " " ? "espaço" : esc(ch)}</kbd>` +
      (loc.layer ? ` · segure <b class="via-t">${esc(layer.displayName || layer.name)}</b>` : "") +
      (loc.shift ? ` · com <b class="shift-t">Shift</b>` : "")
    : "";
  renderBoard(loc);
}

function renderBoard(loc) {
  const { layers, layout, catalog } = st.data;
  const active = loc ? loc.layer : 0;
  const via = active ? layerKeyPos(layers, catalog, active) : null;
  const board = boardHtml(layout, layers[active].bindings, catalog, (pos) =>
    loc && pos === loc.pos ? "target" : pos === via ? "via" : loc?.shift && st.shiftPos.has(pos) ? "shift" : "");
  $("#tr-tabs").innerHTML = layers.map((l, i) => `<span class="${i === active ? "active" : ""}">${esc(l.displayName || l.name)}</span>`).join("");
  $("#tr-board").style.aspectRatio = board.ratio;
  $("#tr-board").innerHTML = board.html;
}

function finish() {
  st.end = Date.now();
  const score = wpm();
  if (score > Number(localStorage.getItem(bestKey()) || 0)) localStorage.setItem(bestKey(), score);
  const worst = [...st.miss].sort((a, b) => b[1] - a[1]).slice(0, 5);
  $("#tr-summary").innerHTML = `<b>${score}</b> ppm · <b>${accuracy()}%</b> de precisão` +
    (worst.length ? `<br>Onde você mais errou: ${worst.map(([c, n]) => `<kbd>${c === " " ? "espaço" : esc(c)}</kbd> ×${n}`).join(" ")}` : "<br>Nenhum erro.");
  $("#tr-result").classList.remove("hidden");
  render();
}

window.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey) return; // atalhos do navegador seguem funcionando
  if (e.key === "Escape" || e.key === "Tab" || (e.key === "Enter" && st.end)) { e.preventDefault(); return newRound(); }
  if (e.key.length !== 1 || st.end || !st.text) return;
  e.preventDefault(); // espaço não rola a página; ' e / não abrem a busca
  st.start ??= Date.now();
  const want = st.text[st.i];
  if (e.key === want) {
    st.i++;
    $("#tr-text").classList.remove("miss");
    if (st.i === st.text.length) return finish();
  } else {
    st.errors++;
    st.miss.set(want, (st.miss.get(want) || 0) + 1);
    const text = $("#tr-text");
    text.classList.remove("miss");
    void text.offsetWidth; // reinicia a animação de erro
    text.classList.add("miss");
  }
  render();
});
setInterval(() => st.start && !st.end && renderStats(), 500);

$("#tr-modes").innerHTML = Object.entries(MODES).map(([m, label]) => `<button data-mode="${m}">${label}</button>`).join("");
$("#tr-modes").onclick = (e) => {
  if (!e.target.dataset.mode) return;
  st.mode = e.target.dataset.mode;
  localStorage.setItem("ks.train.mode", st.mode);
  e.target.blur(); // senão o espaço "clica" o botão em foco
  newRound();
};
$("#tr-lang").value = st.lang;
$("#tr-lang").onchange = (e) => { st.lang = e.target.value; localStorage.setItem("ks.train.lang", st.lang); e.target.blur(); newRound(); };
$("#tr-again").onclick = (e) => { e.target.blur(); newRound(); };

const { ok, json } = await api("/api/keymap");
if (ok) {
  st.data = json;
  st.map = buildCharMap(json.layers, json.catalog);
  json.layers[0].bindings.forEach((b, pos) => b.params.some((p) => /SHIFT|SHFT/.test(p)) && st.shiftPos.add(pos));
  $("#tr-profile").textContent = json.profile.name === "demo" ? "keymap de exemplo" : json.profile.name;
  newRound();
} else {
  $("#tr-text").textContent = "Não consegui carregar o keymap: " + (json.error || "erro desconhecido");
}
document.body.classList.remove("booting");

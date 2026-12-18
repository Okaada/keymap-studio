// Treino de digitação no SEU keymap: mostra no teclado onde está o próximo caractere,
// qual layer segurar e se precisa de Shift. Só no modo online (usa o perfil do editor).
import { initCoach } from "./ai.js";
import { boardHtml, setLocale } from "./legend.js";
import { buildCharMap, locate, layerKeyPos, LOCALES, savedLocale, heatByPos, heatLevel } from "./charmap.js";
import { WORDS, SYMBOL_TOKENS, CODE_LINES } from "./words.js";

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Online: `online.js` (perfil do editor no browser). Local: a API do servidor Node.
const online = await import("./online.js").catch(() => null);
const api = online ? online.api : async (path) => {
  const res = await fetch(path);
  return { ok: res.ok, json: await res.json().catch(() => ({})) };
};

// Histórico por caractere (acertos/erros), acumulado entre rodadas: alimenta o coach.
const STATS_KEY = "ks.train.stats";
const stats = JSON.parse(localStorage.getItem(STATS_KEY) || "{}");
function record(ch, hit) {
  const s = (stats[ch] ??= { h: 0, m: 0 });
  hit ? s.h++ : s.m++;
  localStorage.setItem(STATS_KEY, JSON.stringify(stats));
}

const MODES = { words: "Palavras", symbols: "Números e símbolos", code: "Código" };

const st = {
  data: null, map: null, shiftPos: new Set(),
  mode: localStorage.getItem("ks.train.mode") || "words",
  lang: localStorage.getItem("ks.train.lang") || (document.documentElement.lang === "en" ? "en" : "pt"),
  text: "", i: 0, errors: 0, miss: new Map(), start: null, end: null, custom: null,
  heat: false, heatLayer: 0,
};

const pick = (list, n) => Array.from({ length: n }, () => list[Math.floor(Math.random() * list.length)]);
const reachable = (token) => [...token].every((c) => locate(st.map, c));

function newRound() {
  const source = st.mode === "words" ? WORDS[st.lang] : st.mode === "symbols" ? SYMBOL_TOKENS : CODE_LINES;
  const usable = source.filter(reachable); // só o que este keymap consegue digitar
  const n = st.mode === "words" ? 24 : st.mode === "symbols" ? 14 : 3;
  const text = st.custom ?? (usable.length ? pick(usable, n).join(" ") : ""); // `custom`: treino do coach, uma vez
  st.custom = null;
  Object.assign(st, { text, i: 0, errors: 0, miss: new Map(), start: null, end: null });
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

// Mapa de erros: o teclado colorido pela taxa de erro de cada tecla, com o histórico de
// todas as rodadas. As abas escolhem a layer; a digitação segue funcionando.
function renderHeat() {
  const heat = heatByPos(stats, st.map);
  const worst = Object.entries(stats)
    .filter(([c, s]) => s.h + s.m >= 5 && s.m && locate(st.map, c))
    .sort((a, b) => b[1].m / (b[1].h + b[1].m) - a[1].m / (a[1].h + a[1].m)).slice(0, 6)
    .map(([c, s]) => `<kbd>${c === " " ? "espaço" : esc(c)}</kbd> ${Math.round((s.m / (s.h + s.m)) * 100)}%`);
  $("#tr-hint").innerHTML = (heat.size
    ? `Mapa de erros: <span class="heat-scale"><i class="heat-0"></i><i class="heat-1"></i><i class="heat-2"></i><i class="heat-3"></i><i class="heat-4"></i></span> de nenhum erro a mais de 20%` +
      (worst.length ? ` · piores: ${worst.join(" ")}` : "")
    : "Mapa de erros: ainda sem dados. Faça algumas rodadas.") +
    ` · <a id="tr-reset" href="#">zerar histórico</a>`;
  $("#tr-reset").onclick = (e) => {
    e.preventDefault();
    const en = document.documentElement.lang === "en";
    if (!confirm(en ? "Erase the typing history used by the error map and the coach?" : "Apagar o histórico de digitação usado pelo mapa de erros e pelo coach?")) return;
    for (const c of Object.keys(stats)) delete stats[c];
    localStorage.removeItem(STATS_KEY);
    render();
  };
  return (pos) => { const l = heatLevel(heat.get(`${st.heatLayer}:${pos}`)); return l == null ? "heat-none" : "heat-" + l; };
}

function renderBoard(loc) {
  const { layers, layout, catalog } = st.data;
  const active = st.heat ? Math.min(st.heatLayer, layers.length - 1) : loc ? loc.layer : 0;
  const via = active ? layerKeyPos(layers, catalog, active) : null;
  const board = boardHtml(layout, layers[active].bindings, catalog, st.heat ? renderHeat() : (pos) =>
    loc && pos === loc.pos ? "target" : pos === via ? "via" : loc?.shift && st.shiftPos.has(pos) ? "shift" : "");
  $("#tr-tabs").innerHTML = layers.map((l, i) => `<span data-layer="${i}" class="${i === active ? "active" : ""}">${esc(l.displayName || l.name)}</span>`).join("");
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
  if (e.target.closest?.("input, select, textarea, summary")) return; // digitando no painel do coach
  if (e.key === "Escape" || e.key === "Tab" || (e.key === "Enter" && st.end)) { e.preventDefault(); return newRound(); }
  if (e.key.length !== 1 || st.end || !st.text) return;
  e.preventDefault(); // espaço não rola a página; ' e / não abrem a busca
  st.start ??= Date.now();
  const want = st.text[st.i];
  record(want, e.key === want);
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
$("#tr-heat").onclick = (e) => { st.heat = !st.heat; e.target.classList.toggle("active", st.heat); e.target.blur(); render(); };
$("#tr-tabs").onclick = (e) => { if (st.heat && e.target.dataset.layer) { st.heatLayer = Number(e.target.dataset.layer); render(); } };
$("#tr-again").onclick = (e) => { e.target.blur(); newRound(); };

const { ok, json } = await api("/api/keymap");
if (ok) {
  st.data = json;
  setLocale(savedLocale());
  st.map = buildCharMap(json.layers, json.catalog, savedLocale());
  $("#tr-locale").innerHTML = Object.entries(LOCALES).map(([id, l]) => `<option value="${id}">${l.label}</option>`).join("");
  $("#tr-locale").value = savedLocale();
  // Trocar o layout muda quais caracteres o keymap alcança: recomeça a rodada.
  $("#tr-locale").onchange = (e) => {
    localStorage.setItem("ks.locale", e.target.value);
    setLocale(e.target.value);
    st.map = buildCharMap(json.layers, json.catalog, e.target.value);
    e.target.blur();
    newRound();
  };
  json.layers[0].bindings.forEach((b, pos) => b.params.some((p) => /SHIFT|SHFT/.test(p)) && st.shiftPos.add(pos));
  $("#tr-profile").textContent = json.profile.name.startsWith("demo") ? "keymap de exemplo" : json.profile.name;
  newRound();
  initCoach({
    // O que sai da máquina: keymap, onde ficam as teclas mais erradas e os contadores. Nada pessoal.
    payload() {
      const erros = Object.entries(stats).filter(([c, s]) => s.m && locate(st.map, c))
        .sort((a, b) => b[1].m / (b[1].m + b[1].h) - a[1].m / (a[1].m + a[1].h)).slice(0, 25)
        .map(([c, s]) => ({ char: c, acertos: s.h, erros: s.m, ...locate(st.map, c) }));
      if (!erros.length) return null;
      return {
        teclado: json.profile.keyboard,
        linhas_por_posicao: json.layout.rows,
        layers: json.layers.map((l) => ({ nome: l.displayName || l.name, teclas: l.bindings.map((b) => `&${b.ref} ${b.params.join(" ")}`.trim()) })),
        erros,
        caracteres_disponiveis: [...st.map.keys()].join(""),
      };
    },
    usable: (text) => text.split(/\s+/).filter((t) => t && reachable(t)).join(" ").slice(0, 400),
    startDrill(text) { st.custom = text; newRound(); },
  });
} else {
  $("#tr-text").textContent = "Não consegui carregar o keymap: " + (json.error || "erro desconhecido");
}
document.body.classList.remove("booting");

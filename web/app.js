// Frontend do configurador visual (vanilla ES modules).
import { legendOf, kindOf, setLocale, keymapSvg } from "./legend.js";
import { LOCALES, savedLocale } from "./charmap.js";
const SCALE = 1.0;
const KEY_GAP = 6; // espaçamento visual entre teclas (tecla desenhada menor que a célula)

const state = {
  data: null,
  active: 0,
  selected: null,
  tester: false,
  pressed: new Set(), // posições atualmente pressionadas (tester)
  metrics: null,
};

const $ = (sel) => document.querySelector(sel);

// Modo online (site estático): `online.js`, ao lado deste arquivo, implementa as rotas no
// browser. O servidor local não serve esse arquivo: o import falha e a API é o servidor.
const online = await import("./online.js").catch(() => null);

async function api(path, opts) {
  if (online) return online.api(path, opts);
  const res = await fetch(path, opts);
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, json };
}

// O que o Salvar/Pré-visualizar/Exportar enviam: tudo o que está pendente na tela.
const pending = () => ({ layers: state.data.layers, combos: state.data.combos, condLayers: state.data.condLayers });

async function load() {
  const { json } = await api("/api/keymap");
  if (!json.layers) {
    // Sem keymap não há o que desenhar: mostra o erro em vez de ficar carregando pra sempre.
    document.body.classList.remove("booting");
    return showValidation({ valid: false, errors: [{ message: "Não consegui carregar o keymap: " + (json.error || "erro desconhecido") }] });
  }
  state.data = json;
  state.selected = null;
  await refreshProfiles();
  render();
  document.body.classList.remove("booting"); // só mostra a interface com os dados prontos
  if (json.notice) flash(json.notice, true);
}

// ---- perfis ----
async function refreshProfiles() {
  const { json } = await api("/api/profiles");
  const sel = $("#profile-select");
  sel.innerHTML = (json.profiles || [])
    .map((p) => `<option value="${escapeHtml(p.name)}" ${p.name === json.active ? "selected" : ""}>${escapeHtml(p.name)} (${escapeHtml(p.keyboard)})</option>`)
    .join("");
  $("#profile-sub").textContent = "— " + (state.data?.profile?.keyboard || json.active || "");
}

async function selectProfile(name) {
  const { ok, json } = await api("/api/profiles/select", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }),
  });
  if (ok) {
    state.data = json; state.active = 0; state.selected = null;
    await refreshProfiles(); render(); flash("Perfil ativo: " + name);
  } else { flash("Falha ao trocar de perfil: " + (json.error || ""), true); refreshProfiles(); }
}

function openNewProfile() {
  $("#profile-errors").textContent = "";
  $("#profile-dialog").showModal();
}

async function createProfile() {
  const body = {
    name: $("#np-name").value.trim(),
    keyboard: $("#np-keyboard").value.trim(),
    layout: $("#np-layout").value.trim(),
    keymapPath: $("#np-keymap").value.trim(),
  };
  const repo = $("#np-repo").value.trim();
  if (repo) body.buildRepo = { path: repo, keymapDest: $("#np-dest").value.trim(), baseBranch: $("#np-base").value.trim() || "main", remote: "origin" };
  const { ok, json } = await api("/api/profiles", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  if (ok) {
    state.data = json; state.active = 0; state.selected = null;
    await refreshProfiles(); render(); $("#profile-dialog").close(); flash("Perfil criado: " + body.name);
  } else {
    $("#profile-errors").innerHTML = "⚠ " + (json.errors || [json.error || "falhou"]).map(escapeHtml).join("<br>");
  }
}

// ---- formatação de legenda da tecla ----
function behaviorEntry(ref) {
  return state.data.catalog.find((b) => b.ref === ref) || null;
}

const legend = (b) => legendOf(b, state.data.catalog);
const keyKind = (b) => kindOf(b, state.data.catalog);

// ---- render ----
function renderLayers() {
  const el = $("#layers");
  el.innerHTML = "";
  state.data.layers.forEach((l, i) => {
    const b = document.createElement("button");
    b.textContent = l.displayName || l.name;
    b.className = i === state.active ? "active" : "";
    b.title = "Clique para abrir · duplo-clique para renomear";
    // Single-click troca de layer SEM reconstruir a barra (senão o alvo do dblclick some).
    b.onclick = () => selectLayer(i);
    b.ondblclick = () => startRename(i, el, b);
    el.appendChild(b);
  });
}

// Criar/duplicar/apagar ficam pendentes como qualquer edição: gravam no Salvar.
function addLayer(copy) {
  const layers = state.data.layers;
  if (layers.length >= 32) return flash("O ZMK aceita no máximo 32 layers.", true);
  const src = copy ? layers[state.active] : null;
  layers.push({
    name: "layer_" + layers.length,
    displayName: src ? (src.displayName || src.name) + " 2" : "Layer " + layers.length,
    bindings: src ? structuredClone(src.bindings) : state.data.layout.keys.map(() => ({ ref: "trans", params: [] })),
    sensors: src?.sensors ? structuredClone(src.sensors) : null,
  });
  state.active = layers.length - 1;
  state.selected = null;
  render();
  flash("Layer criada. Salve para gravar.");
}

// Mover e apagar renumeram o arquivo todo (&mo, &lt, combos, layers condicionais, #define),
// então gravam na hora, junto com o que estiver pendente. `order` = índices atuais na ordem nova.
async function reorder(order, active, done) {
  const { ok, json } = await api("/api/keymap/layers", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...pending(), order }),
  });
  if (!ok) {
    const errors = json.errors ? json.errors.map((message) => ({ message })) : json.validation?.errors || [{ message: json.error || "falhou" }];
    showValidation({ valid: false, errors });
    return;
  }
  state.data = json; state.active = active; state.selected = null;
  render();
  flash(done);
}

function moveLayer(dir) {
  const i = state.active, j = i + dir;
  const order = state.data.layers.map((_, k) => k);
  if (j < 0 || j >= order.length) return;
  [order[i], order[j]] = [order[j], order[i]];
  reorder(order, j, "💾 Layer movida e salva. As teclas de layer foram renumeradas.");
}

function deleteLayer() {
  const layers = state.data.layers;
  if (layers.length < 2) return flash("O keymap precisa de pelo menos uma layer.", true);
  const name = layers[state.active].displayName || layers[state.active].name;
  const en = document.documentElement.lang === "en";
  if (!confirm(en ? `Delete layer "${name}"? This is saved right away.` : `Apagar a layer "${name}"? Isso é salvo na hora.`)) return;
  reorder(layers.map((_, k) => k).filter((k) => k !== state.active), Math.max(0, state.active - 1), "💾 Layer apagada e salva.");
}

// ---- importar / exportar o .keymap como arquivo ----
async function exportKeymap() {
  const { ok, json } = await api("/api/keymap/export", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(pending()),
  });
  if (!ok) { showValidation(json.validation); return flash("Não exportado: corrija os erros.", true); }
  saveFile(new Blob([json.text], { type: "text/plain" }), state.data.keymapPath.split(/[\\/]/).pop());
}

function saveFile(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ---- imagem do keymap (SVG/PNG): todas as layers como estão na tela, gerada no navegador ----
let imageLight = false; // fundo claro = cheatsheet, para imprimir
function keymapImage() {
  const name = state.data.keymapPath.split(/[\\/]/).pop().replace(/\.keymap$/, "");
  return { name, ...keymapSvg(state.data.layout, state.data.layers, state.data.catalog, name, imageLight) };
}
// `data:` e não `blob:`: é o que a CSP da página permite em <img>.
const svgUrl = (svg) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
function openImage(light = false) {
  imageLight = light;
  $("#image-title").textContent = light ? "Cheatsheet" : "Imagem do keymap";
  $("#image-preview").src = svgUrl(keymapImage().svg);
  $("#image-dialog").showModal();
}
function imageSvg() {
  const { svg, name } = keymapImage();
  saveFile(new Blob([svg], { type: "image/svg+xml" }), name + ".svg");
}
async function imagePng() {
  const { svg, width, height, name } = keymapImage();
  const img = new Image();
  img.src = svgUrl(svg);
  await img.decode();
  const canvas = Object.assign(document.createElement("canvas"), { width: width * 2, height: height * 2 }); // 2x: nítido em tela de alta densidade
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  canvas.toBlob((blob) => saveFile(blob, name + ".png"), "image/png");
}

// ---- compartilhar por link (só online): o keymap vai dentro do próprio link ----
async function shareLink() {
  const { ok, json } = await api("/api/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(pending()) });
  if (!ok) { showValidation(json.validation); return flash("Link não criado: corrija os erros.", true); }
  try {
    await navigator.clipboard.writeText(json.url);
    flash("🔗 Link copiado. Quem abrir vê este keymap e pode editar uma cópia.");
  } catch {
    // Sem permissão de área de transferência: o link vai pra barra de endereço.
    history.replaceState(null, "", json.url);
    flash("🔗 O link está na barra de endereço: copie de lá.");
  }
}

// Leva o keymap do link para o repositório do usuário (vira rascunho; nada é enviado).
async function adoptShared(confirmed) {
  const { json } = await api("/api/share/adopt", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirmed }) });
  if (json.code === "no-repo") return needRepo(json);
  if (json.confirm) {
    const en = document.documentElement.lang === "en";
    if (confirm(en ? `Replace your draft in ${json.repo} with this keymap?` : `Substituir o seu rascunho em ${json.repo} por este keymap?`)) adoptShared(true);
    return;
  }
  if (!json.ok) return flash(json.error || "Falhou.", true);
  state.data = json; state.active = 0; state.selected = null;
  await refreshProfiles();
  render();
  flash("Keymap copiado para o seu repositório como rascunho. Confira e use Enviar pro build.");
}

async function importKeymap(file) {
  if (!file) return;
  const en = document.documentElement.lang === "en";
  if (!confirm(en ? `Replace the current keymap with ${file.name}?` : `Substituir o keymap atual por ${file.name}?`)) return;
  const { ok, json } = await api("/api/keymap/import", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: await file.text() }),
  });
  if (!ok) return flash("Não importado: " + (json.error || "falhou"), true);
  state.data = json; state.active = 0; state.selected = null;
  render();
  flash("Keymap importado.");
}

function selectLayer(i) {
  state.active = i;
  state.selected = null;
  if (state.tester) refreshKpIndex(); // tester mapeia contra a layer selecionada
  [...$("#layers").children].forEach((btn, idx) => btn.classList.toggle("active", idx === i));
  renderBoard();
  renderEncoders();
  renderPalette();
}

// Renomear layer por duplo-clique na aba (D6): vira campo editável; Enter salva.
function startRename(i, el, btn) {
  const layer = state.data.layers[i];
  const input = document.createElement("input");
  input.value = layer.displayName || layer.name;
  input.setAttribute("aria-label", "Novo nome da layer");
  el.replaceChild(input, btn);
  input.focus();
  input.select();
  let done = false;
  const commit = async (save) => {
    if (done) return;
    done = true;
    const name = input.value.trim();
    if (save && name && name !== (layer.displayName || layer.name)) {
      layer.displayName = name;
      await persistRename();
    } else {
      render();
    }
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter") commit(true);
    else if (e.key === "Escape") commit(false);
  };
  input.onblur = () => commit(true);
}

async function persistRename() {
  const { ok, json } = await api("/api/keymap", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(pending()),
  });
  if (ok) {
    state.data = json;
    render();
    flash("💾 Layer renomeada e salva.");
  } else {
    render();
    flash("Não salvo: " + (json.validation ? "corrija os erros." : "falhou."), true);
  }
}

// Geometria de uma tecla (posicionamento por layout) — compartilhada pelo board do
// editor e pelo board de diff. Célula centrada em (x,y); tecla menor (KEY_GAP) p/ espaço.
function keyStyle(div, k) {
  div.style.left = (k.x - k.w / 2) * SCALE + KEY_GAP / 2 + "px";
  div.style.top = (k.y - k.h / 2) * SCALE + KEY_GAP / 2 + "px";
  div.style.width = k.w * SCALE - KEY_GAP + "px";
  div.style.height = k.h * SCALE - KEY_GAP + "px";
  if (k.r) div.style.transform = `rotate(${k.r}deg)`;
}

function boardSize(el) {
  const vb = state.data.layout.viewBox;
  el.style.width = vb.w * SCALE + "px";
  el.style.height = vb.h * SCALE + "px";
  // Ocupa a largura disponível (0 = contêiner ainda oculto, ex.: diálogo fechado).
  const room = el.parentElement.clientWidth;
  el.style.zoom = room ? Math.min(1.6, Math.max(0.4, room / (vb.w * SCALE))) : 1;
}

function renderBoard() {
  const board = $("#board");
  boardSize(board);
  board.className = "board" + (state.tester ? " tester" : "");
  board.innerHTML = "";

  const layer = state.data.layers[state.active];
  state.data.layout.keys.forEach((k, pos) => {
    const b = layer.bindings[pos] || { ref: "none", params: [] };
    const div = document.createElement("div");
    const leg = legend(b);
    const cls = ["key"];
    cls.push(leg.cls || keyKind(b));
    if (!state.tester && !state.comboMode && state.selected === pos) cls.push("selected");
    if (state.comboMode && currentCombo()?.positions.includes(String(pos))) cls.push("combo-on");
    if (state.tester && state.pressed.has(pos)) cls.push("pressed");
    div.className = cls.join(" ");
    keyStyle(div, k);
    div.innerHTML =
      `<span class="tap">${escapeHtml(leg.tap)}</span>` +
      (leg.hold ? `<span class="hold">${escapeHtml(leg.hold)}</span>` : "");
    div.title = `pos ${pos}: &${b.ref} ${b.params.join(" ")}`.trim();
    if (state.comboMode) div.onclick = () => toggleComboKey(pos);
    else if (!state.tester) {
      div.onclick = () => {
        state.selected = pos;
        state.enc = null;
        render();
      };
    }
    board.appendChild(div);
  });
}

// ---- encoders (sensor-bindings): um botão por encoder embaixo do teclado ----
const encoderCount = () => Math.max(0, ...state.data.layers.map((l) => l.sensors?.length || 0));
// Layer sem sensor-bindings herda o da layer ativa mais próxima abaixo; aqui, a anterior que tiver.
const inheritedSensors = (i) => state.data.layers.slice(0, i).findLast((l) => l.sensors)?.sensors || null;

function renderEncoders() {
  const el = $("#encoders");
  const n = encoderCount();
  el.classList.toggle("hidden", !n);
  if (state.enc != null && state.enc >= n) state.enc = null;
  const layer = state.data.layers[state.active];
  el.innerHTML = "";
  for (let i = 0; i < n; i++) {
    const b = layer.sensors?.[i];
    const btn = document.createElement("button");
    btn.className = "encoder" + (state.enc === i && !state.tester && !state.comboMode ? " active" : "");
    btn.textContent = "⟳ " + (b ? b.params.map((p) => legend({ ref: "kp", params: [p] }).tap).join(" / ") || b.ref : "▽");
    btn.title = b ? `encoder ${i}: &${b.ref} ${b.params.join(" ")}` : `encoder ${i}: herda da layer de baixo`;
    btn.onclick = () => {
      if (state.tester || state.comboMode) return;
      state.enc = i; state.selected = null;
      render();
    };
    el.appendChild(btn);
  }
}

function renderEncoderPanel(el) {
  const layer = state.data.layers[state.active];
  const own = layer.sensors?.[state.enc];
  const cur = own || inheritedSensors(state.active)?.[state.enc] || { ref: "inc_dec_kp", params: ["C_VOL_UP", "C_VOL_DN"] };
  const knob = cur.ref === "inc_dec_kp";
  el.innerHTML = `
    <h2>Editar encoder</h2>
    <p class="pos">Layer <strong>${escapeHtml(layer.displayName || layer.name)}</strong> · encoder ${state.enc}${own ? "" : " · herdando da layer de baixo"}</p>
    ${knob ? `
    <label>Girar no sentido horário <span class="hint-desc">tecla enviada a cada passo (ex.: C_VOL_UP, PG_UP, RIGHT)</span></label>
    <input id="enc-cw" value="${escapeHtml(cur.params[0] ?? "")}" />
    <label>Girar no sentido anti-horário</label>
    <input id="enc-ccw" value="${escapeHtml(cur.params[1] ?? "")}" />` : `
    <label>Binding <span class="hint-desc">behavior de sensor fora do padrão: texto livre</span></label>
    <input id="enc-raw" value="${escapeHtml(`&${cur.ref} ${cur.params.join(" ")}`.trim())}" />`}
    <button class="apply primary" id="enc-apply">Aplicar ao encoder</button>
    ${layer.sensors ? '<button class="apply" id="enc-inherit">Herdar da layer de baixo</button>' : ""}
  `;
  $("#enc-apply").onclick = () => {
    let b;
    if (knob) b = { ref: "inc_dec_kp", params: [$("#enc-cw").value.trim(), $("#enc-ccw").value.trim()].filter(Boolean) };
    else {
      const [ref, ...params] = $("#enc-raw").value.trim().replace(/^&/, "").split(/\s+/);
      b = { ref, params };
    }
    // Layer que herdava passa a ter a própria linha: começa como cópia da herdada.
    if (!layer.sensors) {
      layer.sensors = structuredClone(inheritedSensors(state.active)) ||
        Array.from({ length: encoderCount() }, () => ({ ref: "inc_dec_kp", params: ["C_VOL_UP", "C_VOL_DN"] }));
    }
    layer.sensors[state.enc] = b;
    render();
  };
  if (layer.sensors) $("#enc-inherit").onclick = () => { layer.sensors = null; render(); };
}

function renderPalette() {
  const el = $("#palette");
  if (state.tester) return renderTesterPanel(el);
  if (state.comboMode) return renderComboPanel(el);
  if (state.enc != null) return renderEncoderPanel(el);
  if (state.selected == null) {
    el.innerHTML = '<p class="palette-empty">Selecione uma tecla para ver as funções disponíveis.</p>';
    return;
  }
  const pos = state.selected;
  const layer = state.data.layers[state.active];
  const cur = layer.bindings[pos] || { ref: "none", params: [] };

  const options = behaviorOptions(cur.ref);

  // Resumo + link quando a tecla usa um behavior configurável (hold-tap).
  const confBeh = (state.data.behaviors || []).find((b) => b.ref === cur.ref && b.isHoldTap);
  const confHtml = confBeh
    ? `<p class="beh-link">⚙️ <strong>&${escapeHtml(cur.ref)}</strong>: ${escapeHtml(behaviorSummary(confBeh))} · <a id="open-beh">configurar</a></p>`
    : "";

  el.innerHTML = `
    <h2>Editar tecla</h2>
    <p class="pos">Layer <strong>${escapeHtml(layer.displayName || layer.name)}</strong> · posição ${pos}</p>
    <label>Função / behavior</label>
    <select id="beh">${options}</select>
    <div id="params"></div>
    ${confHtml}
    <button class="apply primary" id="apply">Aplicar à tecla</button>
  `;
  $("#beh").onchange = () => renderParams($("#beh").value, []);
  renderParams(cur.ref, cur.params);
  $("#apply").onclick = applyBehavior;
  if (confBeh) $("#open-beh").onclick = openBehaviors;
}

function renderParams(ref, values) {
  const entry = behaviorEntry(ref);
  const host = $("#params");
  const descHtml = entry && entry.desc ? `<p class="hint-desc">${escapeHtml(entry.desc)}</p>` : "";
  if (!entry || !entry.params.length) {
    host.innerHTML = descHtml || (entry ? "" : '<p class="pos">Behavior fora do catálogo: parâmetros livres.</p>');
    host.dataset.kind = "none";
    return;
  }
  const opts = state.data.paramOptions || {};
  const layers = state.data.layers;
  host.innerHTML = descHtml + entry.params
    .map((p, i) => {
      const v = values[i] ?? "";
      let field;
      if (p.type === "layer") {
        field = `<select data-i="${i}">${layers
          .map((l, li) => `<option value="${li}" ${String(li) === String(v) ? "selected" : ""}>${li} — ${escapeHtml(l.displayName || l.name)}</option>`)
          .join("")}</select>`;
      } else if (opts[p.type]) {
        // Valor fora das sugestões (ex.: MOVE_X(100)) continua lá em vez de virar a 1ª opção.
        field = `<select data-i="${i}">${(!v || opts[p.type].includes(v) ? opts[p.type] : [v, ...opts[p.type]])
          .map((o) => `<option value="${escapeHtml(o)}" ${o === v ? "selected" : ""}>${escapeHtml(o)}</option>`)
          .join("")}</select>`;
      } else {
        field = `<input data-i="${i}" value="${escapeHtml(v)}" placeholder="${escapeHtml(p.name)}" />`;
      }
      const desc = p.desc || (state.data.paramTypeDesc || {})[p.type] || "";
      const hint = desc ? ` <span class="hint-desc">${escapeHtml(desc)}</span>` : "";
      return `<label>${escapeHtml(p.name)}${hint}</label>${field}`;
    })
    .join("");
  host.dataset.kind = "fields";
}

// Lê o binding montado nos campos #beh/#params. `current` = binding que está sendo editado.
function readBinding(current) {
  const ref = $("#beh").value;
  const entry = behaviorEntry(ref);
  let params = [];
  if (entry && entry.params.length) {
    params = [...$("#params").querySelectorAll("[data-i]")]
      .sort((a, b) => a.dataset.i - b.dataset.i)
      .map((f) => f.value.trim())
      .filter((v, i) => v !== "" || i < (entry.min ?? entry.params.length));
  } else if (!entry) {
    params = current?.params || []; // behavior fora do catálogo: mantém params atuais
  }
  return { ref, params };
}

const behaviorOptions = (ref) => state.data.catalog
  .map((b) => `<option value="${b.ref}" ${b.ref === ref ? "selected" : ""}>&${b.ref} — ${escapeHtml(b.label)}</option>`)
  .join("");

function applyBehavior() {
  const bindings = state.data.layers[state.active].bindings;
  bindings[state.selected] = readBinding(bindings[state.selected]);
  render();
}

// ---- combos: teclas apertadas juntas que disparam outra função ----
const currentCombo = () => (state.data.combos || [])[state.comboSel] || null;

function toggleCombos() {
  if (state.tester) toggleTester();
  state.comboMode = !state.comboMode;
  $("#combos").classList.toggle("active", state.comboMode);
  state.selected = null;
  state.comboSel = state.comboMode && state.data.combos?.length ? 0 : null;
  render();
}

function comboKeysText(c) {
  return c.positions.length ? c.positions.join(" + ") : "nenhuma";
}

// Clique numa tecla põe/tira ela do combo aberto. Não redesenha o painel, pra não
// perder o que está sendo digitado nos campos.
function toggleComboKey(pos) {
  const c = currentCombo();
  if (!c) return flash("Crie ou escolha um combo primeiro.", true);
  const p = String(pos);
  c.positions = c.positions.includes(p) ? c.positions.filter((x) => x !== p) : [...c.positions, p].sort((a, b) => a - b);
  renderBoard();
  $("#combo-keys").textContent = comboKeysText(c);
}

// Cada mudança nos campos já vale (fica pendente até o Salvar); não há botão de aplicar.
function renderCondLayers() {
  const conds = state.data.condLayers || (state.data.condLayers = []);
  const layers = state.data.layers;
  const name = (l, i) => `${i} — ${escapeHtml(l.displayName || l.name)}`;
  $("#cond-list").innerHTML = conds.map((c, ci) => `
    <div class="beh-card" data-cond="${ci}">
      <h3>${escapeHtml(c.name)}</h3>
      <label>Quando ativas</label>
      ${layers.map((l, i) => `<label class="check"><input type="checkbox" data-if="${i}" ${c.ifLayers.includes(String(i)) ? "checked" : ""} /> ${name(l, i)}</label>`).join("")}
      <label>Liga a layer</label>
      <select data-then>${layers.map((l, i) => `<option value="${i}" ${c.thenLayer === String(i) ? "selected" : ""}>${name(l, i)}</option>`).join("")}</select>
      <button class="apply" data-del>Apagar</button>
    </div>`).join("");
  $("#cond-list").querySelectorAll("[data-cond]").forEach((card) => {
    const c = conds[card.dataset.cond];
    card.onchange = () => {
      // Layers escritas com #define não viram caixinha: ficam como estão até o usuário marcar algo.
      const picked = [...card.querySelectorAll("[data-if]:checked")].map((x) => x.dataset.if);
      if (picked.length || c.ifLayers.every((l) => /^\d+$/.test(l))) c.ifLayers = picked;
      c.thenLayer = card.querySelector("[data-then]").value;
    };
    card.querySelector("[data-del]").onclick = () => { conds.splice(card.dataset.cond, 1); renderCondLayers(); };
  });
  $("#cond-add").onclick = () => {
    if (layers.length < 3) return flash("Uma layer condicional precisa de pelo menos 3 layers.", true);
    let n = conds.length;
    const taken = (x) => conds.some((c) => c.name === x);
    const fresh = taken("tri_layer") ? (() => { while (taken("cond_" + n)) n++; return "cond_" + n; })() : "tri_layer";
    const last = layers.length - 1;
    conds.push({ name: fresh, ifLayers: [String(last - 2), String(last - 1)], thenLayer: String(last) });
    renderCondLayers();
  };
}

function renderComboPanel(el) {
  const combos = state.data.combos || (state.data.combos = []);
  const c = currentCombo();
  const list = combos.map((x, i) => {
    const leg = x.binding ? legend(x.binding) : { tap: "?" };
    return `<button data-combo="${i}" class="${i === state.comboSel ? "active" : ""}"><b>${escapeHtml(leg.tap)}</b> ${escapeHtml(x.name)} <span class="pos">${escapeHtml(x.positions.join("+"))}</span></button>`;
  }).join("");
  const layerBoxes = c ? state.data.layers.map((l, i) =>
    `<label class="check"><input type="checkbox" data-layer="${i}" ${c.layers?.includes(String(i)) ? "checked" : ""} /> ${i} — ${escapeHtml(l.displayName || l.name)}</label>`).join("") : "";
  el.innerHTML = `
    <h2>Combos</h2>
    <p class="pos">Teclas apertadas juntas disparam outra função.</p>
    <div class="combo-list">${list}</div>
    <button id="combo-add">+ Combo</button>
    ${c ? `
    <hr />
    <label>Nome</label>
    <input id="combo-name" value="${escapeHtml(c.name)}" />
    <label>Teclas <span class="hint-desc">clique no teclado para escolher</span></label>
    <p class="pos" id="combo-keys">${escapeHtml(comboKeysText(c))}</p>
    <label>Função / behavior</label>
    <select id="beh">${behaviorOptions(c.binding?.ref)}</select>
    <div id="params"></div>
    <label>Tempo (ms) <span class="hint-desc">janela para apertar todas as teclas; vazio = padrão do ZMK (50)</span></label>
    <input id="combo-timeout" type="number" min="1" value="${c.timeoutMs ?? ""}" />
    <label>Layers <span class="hint-desc">nenhuma marcada = vale em todas</span></label>
    ${layerBoxes}
    <button class="apply primary" id="combo-apply">Aplicar ao combo</button>
    <button class="apply" id="combo-del">Apagar combo</button>` : ""}
    <hr />
    <h2>Layers condicionais</h2>
    <p class="pos">Com todas as layers marcadas ativas, liga outra sozinha (ex.: tri-layer).</p>
    <div id="cond-list"></div>
    <button id="cond-add">+ Layer condicional</button>
  `;
  renderCondLayers();
  el.querySelectorAll("[data-combo]").forEach((b) => (b.onclick = () => { state.comboSel = Number(b.dataset.combo); render(); }));
  $("#combo-add").onclick = () => {
    let n = combos.length;
    while (combos.some((x) => x.name === "combo_" + n)) n++;
    combos.push({ name: "combo_" + n, positions: [], binding: { ref: "kp", params: ["ESC"] }, timeoutMs: null, layers: null });
    state.comboSel = combos.length - 1;
    render();
  };
  if (!c) return;
  $("#beh").onchange = () => renderParams($("#beh").value, []);
  renderParams(c.binding?.ref || "kp", c.binding?.params || []);
  $("#combo-apply").onclick = () => {
    c.name = $("#combo-name").value.trim();
    c.binding = readBinding(c.binding);
    c.timeoutMs = $("#combo-timeout").value === "" ? null : Number($("#combo-timeout").value);
    const picked = [...el.querySelectorAll("[data-layer]:checked")].map((x) => x.dataset.layer);
    // Layers escritas com #define não viram caixinha: só troca a lista se o usuário marcou algo ou ela era numérica.
    if (picked.length || !c.layers?.some((l) => !/^\d+$/.test(l))) c.layers = picked.length ? picked : null;
    render();
    flash("Combo atualizado. Salve para gravar.");
  };
  $("#combo-del").onclick = () => {
    combos.splice(state.comboSel, 1);
    state.comboSel = combos.length ? 0 : null;
    render();
    flash("Combo apagado. Salve para gravar.");
  };
}

function render() {
  $("#approx").classList.toggle("hidden", !state.data.layout.approx);
  $("#shared").classList.toggle("hidden", !state.data.shared);
  renderLayers();
  renderBoard();
  renderEncoders();
  renderPalette();
  showValidation(state.data.validation);
}

function showValidation(v) {
  const el = $("#validation");
  if (!v) return el.classList.add("hidden");
  el.classList.remove("hidden");
  if (v.valid) {
    el.className = "validation ok";
    el.textContent = "✓ Keymap válido.";
  } else {
    el.className = "validation err";
    el.innerHTML = `⚠ ${v.errors.length} problema(s):<ul>${v.errors.map((e) => `<li>${escapeHtml(e.message)}</li>`).join("")}</ul>`;
  }
}

// ---- ações ----
async function save() {
  const { ok, json } = await api("/api/keymap", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(pending()),
  });
  if (ok) {
    state.data = json;
    render();
    flash("💾 Salvo no .keymap.");
  } else {
    showValidation(json.validation);
    flash("Não salvo: corrija os erros.", true);
  }
}

async function reload() {
  await load();
  flash("↻ Recarregado do disco.");
}

// ---- puxar do repo de build (reconciliação; repo é a fonte da verdade após merge) ----
async function pullFromBuildUI() {
  const { json } = await api("/api/build/pull", {
    method: "POST", headers: { "content-type": "application/json" }, body: "{}",
  });
  if (json.code === "no-repo") return needRepo(json);
  if (!json.ok) return flash("Puxar do build falhou: " + (json.message || json.error || ""), true);
  if (!json.changed) return flash("⬇ Já está igual ao repo de build.");
  const visual = json.visual || { layers: [], behaviors: [], renames: [] };
  state.pull = {
    view: "visual",
    ctx: {
      visual,
      afterLayers: visual.afterLayers || [],
      active: visual.layers[0]?.index ?? 0,
      els: { layersSel: $("#pull-layers"), board: $("#pull-board"), footer: $("#pull-footer") },
    },
  };
  $("#pull-diff").textContent = json.diff || "";
  $("#pull-dialog").showModal();
  setPullView("visual");
}

function setPullView(view) {
  state.pull.view = view;
  $("#pull-visual-btn").classList.toggle("active", view === "visual");
  $("#pull-text-btn").classList.toggle("active", view === "text");
  $("#pull-visual").classList.toggle("hidden", view !== "visual");
  $("#pull-diff").classList.toggle("hidden", view !== "text");
  $("#pull-layers").style.visibility = view === "visual" ? "visible" : "hidden";
  if (view === "visual") renderVisualDiff(state.pull.ctx);
}

async function adoptFromBuild() {
  const { json } = await api("/api/build/pull", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ adopt: true }),
  });
  if (json.ok && json.adopted) {
    state.data = json; state.active = 0; state.selected = null;
    render(); $("#pull-dialog").close(); flash("⬇ Adotado do repo de build.");
  } else flash("Adoção falhou: " + (json.message || json.error || ""), true);
}

// Pré-visualiza (dry-run) o que o Salvar gravaria: diff visual (board) + textual, sem gravar.
async function openPreview() {
  const dlg = $("#preview-dialog");
  $("#preview-toolbar").classList.add("hidden");
  $("#preview-visual").classList.add("hidden");
  $("#preview-diff").classList.add("hidden");
  $("#preview-errors").textContent = "";
  $("#preview-footer").innerHTML = "";
  $("#preview-status").classList.remove("hidden");
  $("#preview-status").textContent = "Calculando diff…";
  $("#preview-save").disabled = true;
  dlg.showModal();

  const { json } = await api("/api/keymap/preview", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(pending()),
  });
  if (!json.ok) {
    const errs = [...(json.newBehaviorErrors || []), ...(json.behaviorValidation?.errors || []), ...(json.validation?.errors || [])];
    $("#preview-status").textContent = "⚠ Edição inválida — corrija antes de salvar:";
    $("#preview-errors").innerHTML = errs.map((e) => `• ${escapeHtml(e.message)}`).join("<br>");
    return;
  }
  if (!json.changed) {
    $("#preview-status").textContent = "Nenhuma mudança pendente em relação ao arquivo salvo.";
    return;
  }

  const visual = json.visual || { layers: [], behaviors: [], renames: [] };
  state.preview = {
    view: "visual",
    ctx: {
      visual,
      afterLayers: state.data.layers,
      active: visual.layers[0]?.index ?? state.active,
      els: { layersSel: $("#preview-layers"), board: $("#preview-board"), footer: $("#preview-footer") },
    },
  };
  $("#preview-status").classList.add("hidden");
  $("#preview-toolbar").classList.remove("hidden");
  $("#preview-diff").textContent = json.diff || "";
  $("#preview-save").disabled = false;
  setPreviewView("visual");
}

function setPreviewView(view) {
  state.preview.view = view;
  $("#pv-visual").classList.toggle("active", view === "visual");
  $("#pv-text").classList.toggle("active", view === "text");
  $("#preview-visual").classList.toggle("hidden", view !== "visual");
  $("#preview-diff").classList.toggle("hidden", view !== "text");
  $("#preview-layers").style.visibility = view === "visual" ? "visible" : "hidden";
  if (view === "visual") renderVisualDiff(state.preview.ctx);
}

// --- componente de diff visual reutilizável (preview do editor + preview do sync) ---
// ctx = { visual, afterLayers, els:{layersSel, board, footer}, active }
function renderVisualDiff(ctx) {
  const byIndex = new Map(ctx.visual.layers.map((l) => [l.index, l]));
  const sel = ctx.els.layersSel;
  sel.innerHTML = "";
  ctx.afterLayers.forEach((l, i) => {
    const n = byIndex.get(i)?.changes.length || 0;
    const b = document.createElement("button");
    b.innerHTML = `${escapeHtml(l.displayName || l.name)}${n ? ` <span class="pv-badge">${n}</span>` : ""}`;
    b.className = i === ctx.active ? "active" : "";
    if (!n) b.classList.add("pv-empty");
    b.onclick = () => { ctx.active = i; renderVisualDiff(ctx); };
    sel.appendChild(b);
  });
  drawVisualBoard(ctx.els.board, ctx.afterLayers[ctx.active], byIndex.get(ctx.active));
  renderVisualFooter(ctx.els.footer, ctx.visual);
}

function drawVisualBoard(board, layer, layerDiff) {
  boardSize(board);
  board.className = "board pv-board";
  board.innerHTML = "";
  const changeByPos = new Map((layerDiff?.changes || []).map((c) => [c.pos, c]));
  state.data.layout.keys.forEach((k, pos) => {
    const b = (layer && layer.bindings[pos]) || { ref: "none", params: [] };
    const div = document.createElement("div");
    const leg = legend(b);
    const cls = ["key"];
    cls.push(leg.cls || keyKind(b));
    const ch = changeByPos.get(pos);
    if (ch) cls.push("diff-" + ch.kind);
    div.className = cls.join(" ");
    keyStyle(div, k);
    div.innerHTML =
      `<span class="tap">${escapeHtml(leg.tap)}</span>` +
      (leg.hold ? `<span class="hold">${escapeHtml(leg.hold)}</span>` : "");
    div.title = ch ? `pos ${pos}: ${ch.before || "∅"} → ${ch.after || "∅"}` : `pos ${pos}: &${b.ref} ${b.params.join(" ")}`.trim();
    board.appendChild(div);
  });
}

function renderVisualFooter(el, v) {
  const parts = [];
  if (v.combos?.length) {
    const sign = { added: "+", removed: "−", modified: "~" };
    parts.push("<strong>Combos:</strong> " + v.combos.map((c) => sign[c.kind] + escapeHtml(c.name)).join(" · "));
  }
  if (v.sensors?.length) {
    parts.push("<strong>Encoders:</strong> " + v.sensors
      .map((x) => `L${x.index}: ${escapeHtml(x.before ?? "▽")} → ${escapeHtml(x.after ?? "▽")}`).join(" · "));
  }
  if (v.condLayers?.length) {
    const sign = { added: "+", removed: "−", modified: "~" };
    parts.push("<strong>Layers condicionais:</strong> " + v.condLayers.map((c) => sign[c.kind] + escapeHtml(c.name)).join(" · "));
  }
  if (v.layerDelta) parts.push(`<strong>Layers:</strong> ${v.layerDelta > 0 ? "+" : ""}${v.layerDelta}`);
  if (v.behaviors.length) {
    parts.push("<strong>Behaviors:</strong> " + v.behaviors
      .map((x) => `&${escapeHtml(x.ref)}.${escapeHtml(x.prop)}: ${escapeHtml(String(x.before))} → ${escapeHtml(String(x.after))}`).join(" · "));
  }
  if (v.renames.length) {
    parts.push("<strong>Renomeações:</strong> " + v.renames
      .map((r) => `L${r.index}: ${escapeHtml(String(r.before ?? "—"))} → ${escapeHtml(String(r.after ?? "—"))}`).join(" · "));
  }
  el.innerHTML = parts.length ? `<p class="pos">${parts.join("<br>")}</p>` : "";
}

async function cheatsheet() {
  flash("Gerando cheatsheet…");
  const { ok, json } = await api("/api/cheatsheet", { method: "POST" });
  if (!ok) return flash("Erro no cheatsheet: " + (json.error || ""), true);
  $("#cheatsheet-body").innerHTML = json.svg;
  $("#pdf-link").style.display = json.pdf ? "inline" : "none";
  $("#cheatsheet-dialog").showModal();
  if (json.warning) flash(json.warning, true);
}

// Build pedido sem repositório ativo (demo ou sem login): em vez de um erro, o próximo passo.
function needRepo({ user, repos }) {
  const body = $("#need-repo-body");
  if (!user) {
    body.innerHTML = `<p>O firmware é compilado pelo GitHub Actions do seu repositório <code>zmk-config</code>. Entre com o GitHub para conectar o seu.</p>
      <a class="btn-primary" href="/api/auth/login">Entrar com GitHub</a>`;
  } else if (!repos.length) {
    body.innerHTML = `<p>Você entrou, mas o KeebHub ainda não foi instalado em nenhum repositório. Instale só no seu <code>zmk-config</code> e volte para esta página.</p>
      <a class="btn-primary" href="/api/auth/install">Instalar no GitHub</a>
      <p class="pos">Já instalou? Recarregue a página.</p>`;
  } else {
    body.innerHTML = `<p>Você está no keymap de exemplo. Escolha o repositório para editar e enviar ao build:</p>
      <div class="repo-list">${repos.map((r) => `<button data-repo="${escapeHtml(r)}">${escapeHtml(r)}</button>`).join("")}</div>
      <p class="pos">Falta algum? <a href="/api/auth/install">Instale o app nele</a>.</p>`;
    body.querySelector(".repo-list").onclick = async (e) => {
      if (!e.target.dataset.repo) return;
      $("#need-repo-dialog").close();
      await selectProfile(e.target.dataset.repo);
    };
  }
  $("#need-repo-dialog").showModal();
}

async function openSync() {
  const dlg = $("#sync-dialog");
  $("#sync-toolbar").classList.add("hidden");
  $("#sync-visual").classList.add("hidden");
  $("#sync-diff").classList.add("hidden");
  $("#sync-result").textContent = "";
  $("#sync-footer").innerHTML = "";
  $("#sync-status").classList.remove("hidden");
  $("#sync-status").textContent = "Calculando diff…";
  $("#sync-confirm").disabled = true;
  $("#sync-msg").value = `Update ${state.data.profile.keyboard} keymap`;
  dlg.showModal();

  const { ok, json } = await api("/api/sync/preview");
  if (json.code === "no-repo") { dlg.close(); return needRepo(json); }
  if (!ok) {
    $("#sync-status").textContent = "Erro: " + (json.error || "preview falhou");
    return;
  }
  if (!json.changed) {
    $("#sync-status").textContent = "Nada a sincronizar: o keymap local é idêntico ao do repo de build.";
    return;
  }
  $("#sync-diff").textContent = json.diff;
  $("#sync-confirm").disabled = false;

  if (json.visual) {
    state.sync = {
      view: "visual",
      ctx: {
        visual: json.visual,
        afterLayers: json.visual.afterLayers || [],
        active: json.visual.layers[0]?.index ?? 0,
        els: { layersSel: $("#sync-layers"), board: $("#sync-board"), footer: $("#sync-footer") },
      },
    };
    $("#sync-status").classList.add("hidden");
    $("#sync-toolbar").classList.remove("hidden");
    setSyncView("visual");
  } else {
    // degradação (destino ausente / parse falho): só o diff textual.
    state.sync = null;
    $("#sync-status").textContent = "Mudanças a enviar (local → repo de build):";
    $("#sync-diff").classList.remove("hidden");
  }
}

function setSyncView(view) {
  state.sync.view = view;
  $("#sync-visual-btn").classList.toggle("active", view === "visual");
  $("#sync-text-btn").classList.toggle("active", view === "text");
  $("#sync-visual").classList.toggle("hidden", view !== "visual");
  $("#sync-diff").classList.toggle("hidden", view !== "text");
  $("#sync-layers").style.visibility = view === "visual" ? "visible" : "hidden";
  if (view === "visual") renderVisualDiff(state.sync.ctx);
}

async function confirmSync() {
  $("#sync-confirm").disabled = true;
  $("#sync-result").textContent = "Criando branch, commit, push e PR…";
  const { ok, json } = await api("/api/sync", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: $("#sync-msg").value.trim() }),
  });
  const r = $("#sync-result");
  if (ok && json.ok) {
    const link = json.prUrl || json.compareUrl;
    r.innerHTML = `✓ Branch <code>${escapeHtml(json.branch)}</code> enviada. ` +
      (link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener">${json.prUrl ? "Abrir PR" : "Abrir PR (compare)"}</a>` : "") +
      (json.warning ? `<br><span class="pos">${escapeHtml(json.warning)}</span>` : "");
    if (json.branch) monitorBuild(json.branch);
  } else {
    r.textContent = "⚠ " + (json.message || json.error || "falhou");
    $("#sync-confirm").disabled = false;
  }
}

// ---- acompanhamento do build remoto (CI) ----
async function monitorBuild(branch) {
  const area = $("#build-area");
  area.classList.remove("hidden");
  area.innerHTML = `<p class="pos">⏳ Aguardando o build de <code>${escapeHtml(branch)}</code>…</p>`;
  let tries = 0;
  const poll = async () => {
    tries++;
    const { json } = await api(`/api/build/status?branch=${encodeURIComponent(branch)}`);
    if (!json.ok) return void (area.innerHTML = `<p class="pos">Build: ${escapeHtml(json.error || "indisponível")}</p>`);
    const runLink = json.url ? ` · <a href="${escapeHtml(json.url)}" target="_blank" rel="noopener">ver run</a>` : "";
    if (json.none || json.status !== "completed") {
      area.innerHTML = `<p class="pos">⏳ ${json.none ? "Aguardando o build iniciar…" : "Build em andamento (" + escapeHtml(json.status) + ")"}${runLink}</p>`;
      if (tries < 90) setTimeout(poll, 10000);
      return;
    }
    if (json.conclusion === "success") {
      area.innerHTML = `<p class="pos">✅ Build concluído${runLink}</p><div id="build-firmware" class="pos">Buscando firmware…</div>`;
      const { json: fw } = await api(`/api/build/firmware?run=${json.runId}`);
      const box = $("#build-firmware");
      box.innerHTML = fw.ok && fw.files.length
        ? "Firmware: " + fw.files.map((n) => `<a href="${escapeHtml(fw.urls?.[n] || `/api/build/firmware/download?run=${json.runId}&name=${encodeURIComponent(n)}`)}">⬇ ${escapeHtml(n)}</a>`).join(" · ")
        : `Sem artefato pra baixar (expirado ou sem permissão).${runLink}`;
    } else {
      area.innerHTML = `<p class="pos">❌ Build falhou (${escapeHtml(json.conclusion || "")})${runLink} · <a id="build-log-link">ver erro</a></p><pre id="build-log" class="diff hidden"></pre>`;
      $("#build-log-link").onclick = async () => {
        const { json: lg } = await api(`/api/build/log?run=${json.runId}`);
        const pre = $("#build-log"); pre.textContent = lg.log || "(sem log)"; pre.classList.remove("hidden");
      };
    }
  };
  poll();
}

// ---- Behaviors configuráveis (dirigido pelo schema de tipos) ----
function behTypes() {
  return state.data.behaviorTypes || {};
}
function knownBehaviors() {
  return (state.data.behaviors || []).filter((b) => behTypes()[b.compatible]);
}
function usageCount(ref) {
  let n = 0;
  for (const l of state.data.layers) for (const b of l.bindings) if (b.ref === ref) n++;
  return n;
}
function behaviorSummary(b) {
  const t = behTypes()[b.compatible];
  if (!t) return "sem config";
  const parts = t.props.map((p) => (b.config[p.key] != null && b.config[p.key] !== "" ? `${p.dt.replace(/-ms$/, "")}: ${b.config[p.key]}` : null)).filter(Boolean);
  return parts.join(" · ") || "sem config";
}

// Campo de uma propriedade conforme o tipo (reutilizado em editar e criar).
function propField(prop, value, attrs) {
  const v = value ?? "";
  const hint = `<span class="hint-desc">${escapeHtml(prop.desc || "")}</span>`;
  if (prop.type === "enum") {
    const opts = ["", ...prop.options].map((o) => `<option value="${o}" ${o === v ? "selected" : ""}>${o || "— (padrão)"}</option>`).join("");
    return `<div><label>${prop.dt} ${hint}</label><select ${attrs}>${opts}</select></div>`;
  }
  const type = prop.type === "number" ? 'type="number" min="0"' : "";
  return `<div><label>${prop.dt} ${hint}</label><input ${type} value="${escapeHtml(v)}" placeholder="${escapeHtml(prop.desc || "")}" ${attrs} /></div>`;
}

function openBehaviors() {
  const body = $("#behaviors-body");
  $("#behaviors-result").textContent = "";
  state.newForm = null;

  const typeOpts = (state.data.behaviorTypeOptions || []).map((t) => `<option value="${t.compatible}">${escapeHtml(t.label)}</option>`).join("");
  const newSection = `<div class="beh-card beh-new">
    <h3>➕ Novo behavior</h3>
    <div class="beh-grid"><div><label>tipo</label><select id="nb-type">${typeOpts}</select></div>
    <div style="align-self:end"><button id="nb-start">Montar formulário</button></div></div>
    <div id="nb-form"></div>
  </div>`;

  const cards = knownBehaviors()
    .map((b) => {
      const t = behTypes()[b.compatible];
      const fields = t.props.map((p) => propField(p, b.config[p.key], `data-ref="${b.ref}" data-key="${p.key}"`)).join("");
      return `<div class="beh-card">
        <h3>&${escapeHtml(b.ref)} <span class="pos">— ${escapeHtml(t.label)}</span></h3>
        <p class="pos">${usageCount(b.ref)} tecla(s) usam este behavior — a mudança afeta todas.</p>
        <div class="beh-grid">${fields}</div>
      </div>`;
    })
    .join("");

  body.innerHTML = newSection + (cards || '<p class="pos">Nenhum behavior conhecido no keymap ainda.</p>');
  $("#nb-start").onclick = () => renderNewForm($("#nb-type").value);
  $("#behaviors-dialog").showModal();
}

function renderNewForm(compatible) {
  state.newForm = { compatible };
  const t = behTypes()[compatible];
  let bindingsHtml = "";
  if (t.bindingMode === "slots") {
    bindingsHtml = t.slots
      .map((s, i) => `<div><label>${s.name} <span class="hint-desc">${escapeHtml(s.desc)}</span></label><input data-nb-bind="${i}" value="${escapeHtml(s.default || "")}" /></div>`)
      .join("");
  } else if (t.bindingMode === "sequence") {
    bindingsHtml = `<div style="grid-column:1/-1"><label>bindings (sequência) <span class="hint-desc">ex.: &kp A &kp B</span></label><input data-nb-bind="0" placeholder="&kp A &kp B" /></div>`;
  }
  const props = t.props.map((p) => propField(p, "", `data-nb-key="${p.key}"`)).join("");
  $("#nb-form").innerHTML = `
    <div class="beh-grid">
      <div><label>nome <span class="hint-desc">identificador (ex.: my_mt)</span></label><input id="nb-name" placeholder="meu_behavior" /></div>
    </div>
    <div class="beh-grid">${bindingsHtml}</div>
    <div class="beh-grid">${props}</div>`;
}

async function saveBehaviors() {
  // config de behaviors existentes
  const byRef = {};
  for (const f of $("#behaviors-body").querySelectorAll("[data-ref]")) {
    (byRef[f.dataset.ref] ||= { ref: f.dataset.ref, config: {} }).config[f.dataset.key] = f.value === "" ? null : f.value;
  }
  // novo behavior (se o formulário estiver montado e tiver nome)
  const newBehaviors = [];
  if (state.newForm && $("#nb-name")) {
    const name = $("#nb-name").value.trim();
    if (name) {
      const bindings = [...$("#nb-form").querySelectorAll("[data-nb-bind]")].sort((a, b) => a.dataset.nbBind - b.dataset.nbBind).map((f) => f.value.trim()).filter(Boolean);
      const config = {};
      for (const f of $("#nb-form").querySelectorAll("[data-nb-key]")) config[f.dataset.nbKey] = f.value === "" ? null : f.value;
      newBehaviors.push({ ref: name, compatible: state.newForm.compatible, config, bindings });
    }
  }
  const { ok, json } = await api("/api/keymap", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ behaviors: Object.values(byRef), newBehaviors, ...pending() }),
  });
  if (ok) {
    state.data = json;
    $("#behaviors-result").textContent = "✓ Salvo.";
    render();
    openBehaviors();
  } else {
    const errs = [...(json.newBehaviorErrors || []), ...(json.behaviorValidation?.errors || []), ...(json.validation?.errors || [])];
    $("#behaviors-result").textContent = "⚠ " + (errs.map((e) => e.message).join(" ") || "não salvo");
  }
}

// ---- Keyboard tester (D5) ----
const CHATTER_MS = 30; // keydown < 30ms após o último keyup da mesma tecla → repique

function newMetrics() {
  return { total: 0, lastKey: "—", lastHold: null, perPos: {}, chatter: [], downAt: {}, lastUp: {} };
}

// Keycode testável de um binding: &kp/&sk → keycode; tap de mod-tap/layer-tap/hold-taps
// custom (2 params) → último param; &trans → resolve na layer base; demais → null.
function testableKeycode(b, pos) {
  if (!b) return null;
  if (b.ref === "trans") {
    const base = state.data.layers[0].bindings[pos];
    return base && base.ref !== "trans" ? testableKeycode(base, pos) : null;
  }
  if ((b.ref === "kp" || b.ref === "sk") && b.params.length >= 1) return b.params[0];
  // mod-tap, layer-tap e hold-taps custom (ex.: holdtap, mo_mt): tap é o último parâmetro
  if (b.params.length === 2 && ["mt", "lt", "holdtap", "mo_mt"].includes(b.ref)) return b.params[1];
  return null;
}

// Índice keycode(ZMK) → posição, a partir da layer selecionada (com resolução de behaviors).
function layerKpIndex(i) {
  const idx = {};
  const layer = state.data.layers[i];
  if (!layer) return idx;
  layer.bindings.forEach((b, pos) => {
    const k = testableKeycode(b, pos);
    if (k) idx[k.toUpperCase()] = pos;
  });
  return idx;
}

function refreshKpIndex() {
  state._kpIndex = layerKpIndex(state.active);
}

function mappableCount(i) {
  return Object.keys(layerKpIndex(i)).length;
}

// Possíveis tokens ZMK para o evento do teclado (event.code é posição física, layout-independente).
function zmkCandidates(e) {
  const out = [];
  const c = e.code || "";
  let m;
  if ((m = /^Key([A-Z])$/.exec(c))) out.push(m[1]);
  else if ((m = /^Digit([0-9])$/.exec(c))) out.push("N" + m[1], m[1]);
  else if ((m = /^F([0-9]{1,2})$/.exec(c))) out.push("F" + m[1]);
  const codeMap = {
    Space: "SPACE", Enter: ["RET", "ENTER", "RETURN"], Backspace: ["BSPC", "BACKSPACE"], Tab: "TAB",
    Escape: ["ESC", "ESCAPE"], Minus: "MINUS", Equal: "EQUAL", BracketLeft: ["LBKT", "LEFT_BRACKET"],
    BracketRight: ["RBKT", "RIGHT_BRACKET"], Semicolon: ["SEMI", "SEMICOLON"], Quote: ["SQT", "APOS", "APOSTROPHE"],
    Backquote: "GRAVE", Comma: "COMMA", Period: "DOT", Slash: ["FSLH", "SLASH"], Backslash: ["BSLH", "BACKSLASH"],
    ShiftLeft: ["LSHFT", "LEFT_SHIFT"], ShiftRight: ["RSHFT", "RIGHT_SHIFT"], ControlLeft: ["LCTRL", "LEFT_CONTROL"],
    ControlRight: ["RCTRL", "RIGHT_CONTROL"], AltLeft: ["LALT", "LEFT_ALT"], AltRight: ["RALT", "RIGHT_ALT"],
    MetaLeft: ["LGUI", "LEFT_GUI", "LEFT_COMMAND", "LCMD"], MetaRight: ["RGUI", "RIGHT_GUI", "RCMD"],
    ArrowLeft: ["LEFT", "LEFT_ARROW"], ArrowRight: ["RIGHT", "RIGHT_ARROW"], ArrowUp: ["UP", "UP_ARROW"],
    ArrowDown: ["DOWN", "DOWN_ARROW"], Home: "HOME", End: "END", CapsLock: ["CAPS", "CAPSLOCK"],
  };
  const extra = codeMap[c];
  if (extra) out.push(...(Array.isArray(extra) ? extra : [extra]));
  return out.map((t) => String(t).toUpperCase());
}

function posForEvent(e, idx) {
  for (const t of zmkCandidates(e)) if (t in idx) return idx[t];
  return null;
}

function isTextField(e) {
  const t = e.target;
  return t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
}

function onKeyDown(e) {
  if (!state.tester || isTextField(e)) return; // deixa campos de texto (ex.: renomear) funcionarem
  e.preventDefault();
  const m = state.metrics;
  const now = performance.now();
  const code = e.code || e.key;
  m.lastKey = `${e.code || "?"}${e.key ? " (" + e.key + ")" : ""}`;
  if (!e.repeat) {
    // chatter: novo keydown logo após o último keyup da mesma tecla
    if (m.lastUp[code] != null && now - m.lastUp[code] < CHATTER_MS) {
      m.chatter.unshift(`${code}: repique (${Math.round(now - m.lastUp[code])}ms)`);
      m.chatter = m.chatter.slice(0, 5);
    }
    m.total++;
    m.downAt[code] = now;
    const pos = posForEvent(e, state._kpIndex);
    if (pos != null) {
      m.perPos[pos] = (m.perPos[pos] || 0) + 1;
      state.pressed.add(pos);
    }
  }
  renderBoard();
  renderTesterPanel($("#palette"));
}

function onKeyUp(e) {
  if (!state.tester || isTextField(e)) return;
  e.preventDefault();
  const m = state.metrics;
  const now = performance.now();
  const code = e.code || e.key;
  if (m.downAt[code] != null) {
    m.lastHold = Math.round(now - m.downAt[code]);
    delete m.downAt[code];
  }
  m.lastUp[code] = now;
  const pos = posForEvent(e, state._kpIndex);
  if (pos != null) state.pressed.delete(pos);
  renderBoard();
  renderTesterPanel($("#palette"));
}

function toggleTester() {
  if (state.comboMode) toggleCombos();
  state.tester = !state.tester;
  $("#tester").classList.toggle("active", state.tester);
  state.pressed = new Set();
  if (state.tester) {
    state.metrics = newMetrics();
    refreshKpIndex();
    state.selected = null;
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
  } else {
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("keyup", onKeyUp, true);
  }
  render();
}

function renderTesterPanel(el) {
  const m = state.metrics || newMetrics();
  const touched = Object.keys(m.perPos).length;
  const layer = state.data.layers[state.active];
  const layerName = layer.displayName || layer.name;
  const mappable = mappableCount(state.active);
  el.innerHTML = `
    <h2>🧪 Tester</h2>
    <p class="pos">Mapeando contra a layer <strong>${escapeHtml(layerName)}</strong>.
      Para testar esta layer, <strong>ative-a no teclado físico</strong> (o firmware decide o keycode enviado).</p>
    <div class="tester-metric"><span>Última tecla</span><b>${escapeHtml(m.lastKey)}</b></div>
    <div class="tester-metric"><span>Total de toques</span><b>${m.total}</b></div>
    <div class="tester-metric"><span>Último hold</span><b>${m.lastHold == null ? "—" : m.lastHold + " ms"}</b></div>
    <div class="tester-metric"><span>Posições tocadas</span><b>${touched}</b></div>
    <div class="tester-metric"><span>Mapeáveis nesta layer</span><b>${mappable}/${state.data.layout.keyCount}</b></div>
    ${m.chatter.length ? `<div class="chatter">⚠ chatter:<br>${m.chatter.map(escapeHtml).join("<br>")}</div>` : ""}
    <p class="pos" style="margin-top:12px">Sem medição de pressão analógica — os switches são digitais.
      O foco é registro/resposta/tempo e repique.</p>
  `;
}

let flashTimer;
function flash(msg, isErr) {
  const el = $("#validation");
  el.classList.remove("hidden");
  el.className = "validation " + (isErr ? "err" : "ok");
  el.textContent = msg;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => showValidation(state.data?.validation), 4000);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

$("#save").onclick = save;
$("#tester").onclick = toggleTester;
$("#combos").onclick = toggleCombos;
$("#reload").onclick = reload;
$("#pull-build").onclick = pullFromBuildUI;
$("#pull-visual-btn").onclick = () => setPullView("visual");
$("#pull-text-btn").onclick = () => setPullView("text");
$("#pull-adopt").onclick = adoptFromBuild;
$("#close-pull").onclick = () => $("#pull-dialog").close();
// Local: keymap-drawer no servidor. Online não há servidor para isso: a mesma imagem, em fundo claro.
$("#cheatsheet").onclick = online ? () => openImage(true) : cheatsheet;
$("#close-cheatsheet").onclick = () => $("#cheatsheet-dialog").close();
$("#behaviors").onclick = openBehaviors;
$("#behaviors-save").onclick = saveBehaviors;
$("#close-behaviors").onclick = () => $("#behaviors-dialog").close();
$("#sync").onclick = openSync;
$("#sync-visual-btn").onclick = () => setSyncView("visual");
$("#sync-text-btn").onclick = () => setSyncView("text");
$("#sync-confirm").onclick = confirmSync;
$("#close-sync").onclick = () => $("#sync-dialog").close();
$("#close-need-repo").onclick = () => $("#need-repo-dialog").close();
$("#profile-select").onchange = (e) => selectProfile(e.target.value);
$("#new-profile").onclick = openNewProfile;
$("#create-profile").onclick = createProfile;
$("#close-profile").onclick = () => $("#profile-dialog").close();
$("#preview").onclick = openPreview;
$("#add-layer").onclick = () => addLayer(false);
$("#dup-layer").onclick = () => addLayer(true);
$("#del-layer").onclick = deleteLayer;
$("#layer-left").onclick = () => moveLayer(-1);
$("#layer-right").onclick = () => moveLayer(1);
$("#export").onclick = exportKeymap;
$("#image").onclick = () => openImage();
$("#image-pdf").onclick = () => window.print(); // o CSS de impressão deixa só a imagem; o navegador salva em PDF
$("#image-svg").onclick = imageSvg;
$("#image-png").onclick = imagePng;
$("#close-image").onclick = () => $("#image-dialog").close();
// Layout do sistema: muda só as legendas (o keymap continua com os mesmos keycodes).
$("#locale").innerHTML = Object.entries(LOCALES).map(([id, l]) => `<option value="${id}">${l.label}</option>`).join("");
$("#locale").value = savedLocale();
setLocale(savedLocale());
$("#locale").onchange = (e) => { localStorage.setItem("ks.locale", e.target.value); setLocale(e.target.value); render(); };
$("#share").onclick = shareLink;
$("#adopt-shared").onclick = () => adoptShared(false);
$("#import").onclick = () => $("#import-file").click();
$("#import-file").onchange = (e) => { importKeymap(e.target.files[0]); e.target.value = ""; };
$("#pv-visual").onclick = () => setPreviewView("visual");
$("#pv-text").onclick = () => setPreviewView("text");
$("#preview-save").onclick = async () => { await save(); $("#preview-dialog").close(); };
$("#close-preview").onclick = () => $("#preview-dialog").close();

// Online: sem disco nem perfis locais; o repo vem do login com GitHub.
if (online) {
  for (const id of ["#new-profile", "#reload"]) $(id).classList.add("hidden");
} else $("#share").classList.add("hidden"); // o link aponta pro site; o modo local não tem um

window.addEventListener("resize", () => state.data && boardSize($("#board")));

load();

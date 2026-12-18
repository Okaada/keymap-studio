// Backend do modo online: implementa no browser as mesmas rotas `/api/*` do servidor
// local. O keymap em edição é um rascunho no localStorage; o repo de build é acessado
// pela API do GitHub via proxy `/api/gh/*` (o token fica num cookie HttpOnly).

import { openSession, sessionPayload, applyEdits, previewEdits, compareTexts, exportEdits, checkImport, reorderEdits } from "./src/keymap/session.js";

import { fromDts, fromQmk, layoutIncludes, gridFromKeymap, pickByCount, buildLayout, sanitizeLayout } from "./src/layout/derive.js";
import { encodeShare, decodeShare } from "./src/keymap/share.js";

// Layouts empacotados em /src/layout (também os teclados do demo). Os demais são
// derivados do repositório do usuário: ver `deriveLayout`.
const LAYOUTS = ["lily58", "corne", "sofle", "avalanche", "roBa"];
const asset = (path) => new URL(path, import.meta.url); // mesma pasta versionada deste módulo
const DEMO = "demo"; // exemplo do Lily58; os demais teclados são "demo:<teclado>"
const demoName = (kb) => (kb === "lily58" ? DEMO : `${DEMO}:${kb}`);
const demoKeyboard = (name) => LAYOUTS.find((kb) => demoName(kb) === name) ?? null; // null = perfil de repositório
const LINK = "link"; // perfil de um keymap aberto por link compartilhado
const NO_REPO = "Entre com o GitHub e escolha um repositório zmk-config para usar o build.";

const st = { user: undefined, repos: [], profile: null, layout: null, session: null, text: null };

async function gh(path, opts = {}) {
  const res = await fetch("/api/gh/" + path, {
    method: opts.method || "GET",
    headers: opts.body ? { "content-type": "application/json" } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.message || `GitHub respondeu ${res.status}`), { status: res.status });
  return json;
}

const b64decode = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
function b64encode(text) {
  let bin = "";
  for (const b of new TextEncoder().encode(text)) bin += String.fromCharCode(b);
  return btoa(bin);
}

const draftKey = (name) => "ks.draft." + name;
const layoutKey = (name) => "ks.layout." + name;
const repoApi = (p) => `repos/${p.name}/`;

async function whoami() {
  if (st.user !== undefined) return st.user;
  try {
    st.user = (await gh("user")).login;
    const inst = (await gh("user/installations")).installations || [];
    const lists = await Promise.all(inst.map((i) => gh(`user/installations/${i.id}/repositories?per_page=100`)));
    st.repos = lists.flatMap((l) => l.repositories || []).map((r) => r.full_name);
  } catch {
    st.user = null; // sem sessão (ou token expirado) → modo demo
    st.repos = [];
  }
  return st.user;
}

// Arquivo do keymap no repo de build (texto + sha), na branch base.
async function remoteFile(p) {
  const f = await gh(`${repoApi(p)}contents/${p.keymapPath}?ref=${encodeURIComponent(p.baseBranch)}`);
  return { text: b64decode(f.content), sha: f.sha };
}

// Perfil inicial: o que o usuário escolheu, se ainda está acessível; senão o primeiro
// repositório dele; senão o demo. Sem "ks.pick" o valor salvo é de uma versão antiga,
// que gravava o demo sozinha quando a sessão caía: não conta como escolha.
function startProfile() {
  const saved = localStorage.getItem("ks.pick") ? localStorage.getItem("ks.active") : null;
  if (saved && (demoKeyboard(saved) || st.repos.includes(saved))) return saved;
  return st.repos[0] || DEMO;
}

// Código do link compartilhado: no fragmento da URL, ou guardado nesta aba (o login com
// GitHub volta para /editor sem o fragmento).
const shareCode = () => (location.hash.startsWith("#s=") ? location.hash.slice(3) : sessionStorage.getItem("ks.share"));
function leaveShare() {
  sessionStorage.removeItem("ks.share");
  if (location.hash.startsWith("#s=")) history.replaceState(null, "", location.pathname + location.search);
}

// Abre o keymap de um link. O conteúdo é de terceiros: passa pelas mesmas conferências
// do importar, e o layout (quando vem junto) é refeito só com números.
async function openShared(code) {
  const { keyboard, text, layout: sent } = await decodeShare(code);
  const bundled = LAYOUTS.find((kb) => kb.toLowerCase() === keyboard.toLowerCase());
  const layout = sent ? sanitizeLayout(keyboard, sent) : bundled && await fetch(asset(`src/layout/${bundled}.layout.json`)).then((r) => r.json());
  if (!layout) throw new Error("Link de compartilhamento inválido ou incompleto.");
  const check = checkImport(text, layout);
  if (!check.ok) throw new Error(check.error);
  sessionStorage.setItem("ks.share", code);
  // Edições salvas nesta aba valem enquanto o link aberto for o mesmo.
  const mine = sessionStorage.getItem("ks.share.draft.of") === code ? sessionStorage.getItem("ks.share.draft") : null;
  const current = mine ?? text;
  Object.assign(st, { profile: { name: LINK, keyboard: layout.keyboard, keymapPath: `${layout.keyboard}.keymap`, shared: code, bundled: !sent }, layout, text: current, session: openSession(current) });
}

// Sem `name`: abertura automática, que cai no demo se o repositório não puder ser aberto
// (e avisa por `st.notice`). Com `name`: escolha explícita, erro vai pra quem chamou.
async function activate(name) {
  await whoami();
  if (name) return open(name);
  const code = shareCode();
  if (code) {
    try { return await openShared(code); } catch (e) { leaveShare(); st.notice = e.message; }
  }
  const start = startProfile();
  try { await open(start); } catch (e) {
    if (demoKeyboard(start)) throw e;
    st.notice = e.message;
    await open(DEMO);
  }
}

// Desenho de um teclado sem layout empacotado, na ordem: config/<teclado>.json (info.json
// do QMK), physical layout em algum devicetree do repo, o shield de mesmo nome no ZMK
// (seguindo os `#include <layouts/...>`), e por fim uma grade com as linhas do keymap.
async function deriveLayout(p, dir, keyCount, bindingsText) {
  const ZMK = "repos/zmkfirmware/zmk/contents/app/";
  const read = async (path) => b64decode((await gh(path)).content || "");
  const found = (source, keys) => keys && buildLayout(p.keyboard, source, keys);
  const tryDts = async (source, text) => {
    const hit = pickByCount(fromDts(text), keyCount);
    if (hit) return found(source, hit);
    for (const inc of layoutIncludes(text)) {
      const up = pickByCount(fromDts(await read(`${ZMK}dts/layouts/${inc}`).catch(() => "")), keyCount);
      if (up) return found(`zmkfirmware/zmk app/dts/layouts/${inc}`, up);
    }
    return null;
  };
  const attempt = async (fn) => { try { return await fn(); } catch { return null; } }; // fonte que falha só passa a vez

  const json = dir.find((f) => f.name.toLowerCase() === `${p.keyboard}.json`.toLowerCase());
  let layout = json && await attempt(async () => found(`${p.name} ${json.path}`, pickByCount(fromQmk(JSON.parse(await read(`${repoApi(p)}contents/${json.path}?ref=${encodeURIComponent(p.baseBranch)}`))), keyCount)));

  layout ||= await attempt(async () => {
    const tree = (await gh(`${repoApi(p)}git/trees/${encodeURIComponent(p.baseBranch)}?recursive=1`)).tree || [];
    const kb = p.keyboard.toLowerCase();
    const dts = tree.filter((f) => f.type === "blob" && /\.(dtsi|overlay|dts)$/.test(f.path))
      .sort((a, b) => b.path.toLowerCase().includes(kb) - a.path.toLowerCase().includes(kb)).slice(0, 12);
    for (const f of dts) {
      const l = await tryDts(`${p.name} ${f.path}`, await read(`${repoApi(p)}contents/${f.path}?ref=${encodeURIComponent(p.baseBranch)}`));
      if (l) return l;
    }
    return null;
  });

  for (const shield of new Set([p.keyboard, p.keyboard.replace(/_(rev|v)\d+$/i, "")])) {
    layout ||= await attempt(async () => {
      const files = (await gh(`${ZMK}boards/shields/${shield}`)).filter((f) => /\.(dtsi|overlay)$/.test(f.name));
      for (const f of files) {
        const l = await tryDts(`zmkfirmware/zmk ${f.path}`, await read(`${ZMK}boards/shields/${shield}/${f.name}`));
        if (l) return l;
      }
      return null;
    });
  }
  return layout || buildLayout(p.keyboard, "grade aproximada, pelas linhas do keymap", gridFromKeymap(bindingsText), { approx: true });
}

async function open(name) {
  let p, base, bundled, dir;
  const demo = demoKeyboard(name);
  if (demo) {
    bundled = demo;
    p = { name, keyboard: demo, keymapPath: `${demo}.keymap` };
    base = () => fetch(asset(`${demo}.example.keymap`)).then((r) => r.text());
  } else {
    let repo;
    [repo, dir] = await Promise.all([
      gh(`repos/${name}`),
      gh(`repos/${name}/contents/config`).catch((e) => { if (e.status === 404) return []; throw e; }), // sem pasta config/
    ]);
    // config/<teclado>.keymap. Layout empacotado casa sem diferenciar maiúsculas (roBa, roba).
    const bundledOf = (f) => LAYOUTS.find((kb) => kb.toLowerCase() === f.name.slice(0, -7).toLowerCase());
    const keymaps = dir.filter((f) => f.name.endsWith(".keymap"));
    const file = keymaps.find(bundledOf) || keymaps[0];
    if (!file) throw new Error(`${name} não tem um arquivo .keymap em config/. Instale o app no seu repo zmk-config.`);
    bundled = bundledOf(file);
    p = { name, keyboard: bundled || file.name.slice(0, -7), keymapPath: file.path, baseBranch: repo.default_branch };
    base = async () => (await remoteFile(p)).text;
  }
  const text = localStorage.getItem(draftKey(name)) ?? await base();
  const session = openSession(text);
  const first = session.model.layers[0];
  let layout = bundled && await fetch(asset(`src/layout/${bundled}.layout.json`)).then((r) => r.json());
  // Variante com outro nº de teclas (ex.: Corne de 36): o layout empacotado não serve.
  p.bundled = !!layout && (!!demo || layout.keyCount === first.bindings.length);
  if (!p.bundled) {
    // Derivar custa várias chamadas ao GitHub: guarda o resultado (menos a grade, que é
    // tentada de novo a cada abertura) enquanto o nº de teclas do keymap for o mesmo.
    const cached = JSON.parse(localStorage.getItem(layoutKey(name)) || "null");
    layout = cached?.keyCount === first.bindings.length ? cached : await deriveLayout(p, dir, first.bindings.length, text.slice(first.start, first.end));
    if (!layout.approx) localStorage.setItem(layoutKey(name), JSON.stringify(layout));
  }
  Object.assign(st, { profile: p, layout, text, session });
}

function setText(text) {
  st.text = text;
  st.session = openSession(text);
  if (st.profile.shared) { // rascunho de link fica só nesta aba
    sessionStorage.setItem("ks.share.draft", text);
    sessionStorage.setItem("ks.share.draft.of", st.profile.shared);
  } else localStorage.setItem(draftKey(st.profile.name), text);
}

const payload = () => sessionPayload(st.session, st.layout, {
  notice: st.notice,
  keymapPath: st.profile.keymapPath,
  profile: { name: st.profile.name, keyboard: st.profile.keyboard },
  shared: !!st.profile.shared,
});

const isRepo = () => !demoKeyboard(st.profile.name) && !st.profile.shared;

async function sync(message) {
  const p = st.profile, api = repoApi(p);
  const remote = await remoteFile(p);
  if (remote.text === st.text) return { ok: false, message: "Nada a sincronizar: o keymap é idêntico ao do repo de build." };
  const branch = "keymap-update-" + new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const title = message || `Update ${p.keyboard} keymap`;
  const head = await gh(`${api}git/ref/heads/${p.baseBranch}`);
  await gh(`${api}git/refs`, { method: "POST", body: { ref: "refs/heads/" + branch, sha: head.object.sha } });
  await gh(`${api}contents/${p.keymapPath}`, {
    method: "PUT", body: { message: title, content: b64encode(st.text), sha: remote.sha, branch },
  });
  try {
    const pr = await gh(`${api}pulls`, {
      method: "POST", body: { title, head: branch, base: p.baseBranch, body: "Keymap atualizado via KeebHub (keebhub.dev)." },
    });
    return { ok: true, branch, prUrl: pr.html_url };
  } catch (e) {
    return {
      ok: true, branch, prUrl: null,
      compareUrl: `https://github.com/${p.name}/compare/${p.baseBranch}...${branch}?expand=1`,
      warning: `Branch enviada e build disparado, mas o PR não foi aberto (${e.message}); use o link de compare.`,
    };
  }
}

async function buildStatus(branch) {
  const r = (await gh(`${repoApi(st.profile)}actions/runs?branch=${encodeURIComponent(branch)}&per_page=1`)).workflow_runs?.[0];
  return r ? { runId: r.id, status: r.status, conclusion: r.conclusion, url: r.html_url, workflow: r.name } : { none: true };
}

async function route(method, path, q, body) {
  if (!st.session) await activate();
  const key = method + " " + path;

  if (key === "GET /api/keymap") return payload();
  if (key === "GET /api/profiles") {
    return { active: st.profile.name, user: st.user, profiles: [...(st.profile.shared ? [{ name: LINK, keyboard: st.profile.keyboard }] : []), ...LAYOUTS.map((kb) => ({ name: demoName(kb), keyboard: kb })), ...st.repos.map((name) => ({ name, keyboard: "GitHub" }))] };
  }
  if (key === "POST /api/profiles/select") {
    if (body.name === LINK) return { ok: true, ...payload() };
    await activate(body.name);
    leaveShare();
    st.notice = null;
    localStorage.setItem("ks.active", body.name); // só a escolha explícita é lembrada
    localStorage.setItem("ks.pick", "1");
    return { ok: true, ...payload() };
  }

  if (key === "POST /api/keymap") {
    const r = applyEdits(st.session, body, st.layout);
    if (!r.ok) return { ok: false, ...r.errors };
    setText(r.text);
    return { ok: true, validation: r.errors.validation, ...payload() };
  }
  if (key === "POST /api/keymap/preview") return previewEdits(st.session, body, st.layout, st.text);
  if (key === "POST /api/keymap/export") return exportEdits(st.session, body, st.layout);
  if (key === "POST /api/keymap/layers") {
    const r = reorderEdits(st.session, body, st.layout, body.order);
    if (!r.ok) return r;
    setText(r.text);
    return { ok: true, ...payload() };
  }
  if (key === "POST /api/keymap/import") {
    const r = checkImport(body.text, st.layout);
    if (!r.ok) return r;
    setText(body.text);
    return { ok: true, ...payload() };
  }

  // Link com o keymap da tela (edições pendentes incluídas). Layout só vai junto quando
  // o teclado não é um dos empacotados.
  if (key === "POST /api/share") {
    const r = exportEdits(st.session, body, st.layout);
    if (!r.ok) return r;
    const code = await encodeShare({ keyboard: st.profile.keyboard, text: r.text, ...(st.profile.bundled ? {} : { layout: st.layout }) });
    return { ok: true, url: `${location.origin}${location.pathname}#s=${code}` };
  }
  // Leva o keymap do link para o repositório do usuário, como rascunho (nada é enviado ao GitHub).
  if (key === "POST /api/share/adopt") {
    if (!st.profile.shared) return { ok: false, error: "Nenhum link aberto." };
    const repo = st.repos[0];
    if (!repo) return { ok: false, code: "no-repo", user: st.user, repos: st.repos, error: NO_REPO, message: NO_REPO };
    const text = st.text, from = { ...st };
    await open(repo);
    const check = checkImport(text, st.layout);
    if (!check.ok) { Object.assign(st, from); return { ok: false, error: `O keymap do link não serve em ${repo}: ${check.error}` }; }
    if (!body.confirmed && localStorage.getItem(draftKey(repo)) !== null && st.text !== text) {
      Object.assign(st, from);
      return { ok: false, confirm: true, repo };
    }
    setText(text);
    leaveShare();
    localStorage.setItem("ks.active", repo);
    localStorage.setItem("ks.pick", "1");
    return { ok: true, repo, ...payload() };
  }

  // Daqui pra baixo: precisa de um repo de build (login + repo escolhido).
  if (!isRepo()) return { ok: false, code: "no-repo", user: st.user, repos: st.repos, error: NO_REPO, message: NO_REPO };

  if (key === "GET /api/sync/preview") {
    return { ok: true, ...(await compareTexts((await remoteFile(st.profile)).text, st.text, { labelA: "build-repo", labelB: "editor" })) };
  }
  if (key === "POST /api/sync") return sync(body.message);
  if (key === "POST /api/build/pull") {
    const remote = (await remoteFile(st.profile)).text;
    if (remote === st.text) return { ok: true, changed: false };
    if (body.adopt) { setText(remote); return { ok: true, changed: true, adopted: true, ...payload() }; }
    const { diff, visual } = await compareTexts(st.text, remote, { labelA: "editor", labelB: "build-repo" });
    return { ok: true, changed: true, adopted: false, diff, visual };
  }
  if (key === "GET /api/build/status") return { ok: true, ...(await buildStatus(q.get("branch"))) };
  if (key === "GET /api/build/firmware") {
    // shortcut: baixa o .zip do artefato (com os .uf2 dentro) em vez de extrair no browser.
    const arts = (await gh(`${repoApi(st.profile)}actions/runs/${q.get("run")}/artifacts`)).artifacts || [];
    const live = arts.filter((a) => !a.expired);
    return {
      ok: true,
      files: live.map((a) => a.name + ".zip"),
      urls: Object.fromEntries(live.map((a) => [a.name + ".zip", `/api/gh/${repoApi(st.profile)}actions/artifacts/${a.id}/zip`])),
    };
  }
  if (key === "GET /api/build/log") {
    const jobs = (await gh(`${repoApi(st.profile)}actions/runs/${q.get("run")}/jobs`)).jobs || [];
    const failed = jobs.filter((j) => j.conclusion === "failure")
      .map((j) => `${j.name}: ${j.steps.filter((s) => s.conclusion === "failure").map((s) => s.name).join(", ")}`);
    return { ok: true, log: (failed.join("\n") || "(sem job com falha)") + '\n\nLog completo em "ver run".' };
  }
  return { ok: false, error: "Indisponível no modo online." };
}

// Mesmo contrato do `api()` do app: { ok, json }.
export async function api(path, opts = {}) {
  const url = new URL(path, location.origin);
  try {
    const json = await route(opts.method || "GET", url.pathname, url.searchParams, opts.body ? JSON.parse(opts.body) : {});
    // Cópia, como numa resposta HTTP: a interface edita o que recebe, e sem isso alteraria
    // o modelo da sessão por referência (o diff de "antes × depois" saía sempre vazio).
    return { ok: json.ok !== false, json: structuredClone(json) };
  } catch (e) {
    const msg = e.status === 401 ? "Sessão do GitHub expirada: entre novamente." : e.message;
    return { ok: false, json: { ok: false, error: msg, message: msg } };
  }
}

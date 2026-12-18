// Backend do modo online: implementa no browser as mesmas rotas `/api/*` do servidor
// local. O keymap em edição é um rascunho no localStorage; o repo de build é acessado
// pela API do GitHub via proxy `/api/gh/*` (o token fica num cookie HttpOnly).

import { openSession, sessionPayload, applyEdits, previewEdits, compareTexts, exportEdits, checkImport } from "./src/keymap/session.js";

// shortcut: só os layouts empacotados em /src/layout; derivar do physical layout do
// ZMK quando houver demanda por outros teclados.
const LAYOUTS = ["lily58", "corne", "sofle", "avalanche", "roBa"];
const asset = (path) => new URL(path, import.meta.url); // mesma pasta versionada deste módulo
const DEMO = "demo"; // exemplo do Lily58; os demais teclados são "demo:<teclado>"
const demoName = (kb) => (kb === "lily58" ? DEMO : `${DEMO}:${kb}`);
const demoKeyboard = (name) => LAYOUTS.find((kb) => demoName(kb) === name) ?? null; // null = perfil de repositório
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

// Sem `name`: abertura automática, que cai no demo se o repositório não puder ser aberto
// (e avisa por `st.notice`). Com `name`: escolha explícita, erro vai pra quem chamou.
async function activate(name) {
  await whoami();
  if (name) return open(name);
  const start = startProfile();
  try { await open(start); } catch (e) {
    if (demoKeyboard(start)) throw e;
    st.notice = e.message;
    await open(DEMO);
  }
}

async function open(name) {
  let p, base;
  const demo = demoKeyboard(name);
  if (demo) {
    p = { name, keyboard: demo, keymapPath: `${demo}.keymap` };
    base = () => fetch(asset(`${demo}.example.keymap`)).then((r) => r.text());
  } else {
    const [repo, dir] = await Promise.all([
      gh(`repos/${name}`),
      gh(`repos/${name}/contents/config`).catch((e) => { if (e.status === 404) return []; throw e; }), // sem pasta config/
    ]);
    // config/<teclado>.keymap, sem diferenciar maiúsculas (roBa.keymap, roba.keymap).
    const layoutOf = (f) => f.name.endsWith(".keymap") && LAYOUTS.find((kb) => kb.toLowerCase() === f.name.slice(0, -7).toLowerCase());
    const file = dir.find(layoutOf);
    if (!file) throw new Error(`${name} não tem um keymap suportado em config/ (teclados disponíveis: ${LAYOUTS.join(", ")}). Instale o app no seu repo zmk-config.`);
    p = { name, keyboard: layoutOf(file), keymapPath: file.path, baseBranch: repo.default_branch };
    base = async () => (await remoteFile(p)).text;
  }
  const [layout, text] = await Promise.all([
    fetch(asset(`src/layout/${p.keyboard}.layout.json`)).then((r) => r.json()),
    localStorage.getItem(draftKey(name)) ?? base(),
  ]);
  Object.assign(st, { profile: p, layout, text, session: openSession(text) });
}

function setText(text) {
  st.text = text;
  st.session = openSession(text);
  localStorage.setItem(draftKey(st.profile.name), text);
}

const payload = () => sessionPayload(st.session, st.layout, {
  notice: st.notice,
  keymapPath: st.profile.keymapPath,
  profile: { name: st.profile.name, keyboard: st.profile.keyboard },
});

const isRepo = () => !demoKeyboard(st.profile.name);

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
    return { active: st.profile.name, user: st.user, profiles: [...LAYOUTS.map((kb) => ({ name: demoName(kb), keyboard: kb })), ...st.repos.map((name) => ({ name, keyboard: "GitHub" }))] };
  }
  if (key === "POST /api/profiles/select") {
    await activate(body.name);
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
  if (key === "POST /api/keymap/import") {
    const r = checkImport(body.text, st.layout);
    if (!r.ok) return r;
    setText(body.text);
    return { ok: true, ...payload() };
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

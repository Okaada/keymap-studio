import { cookie, AI_KEY as OLD_KEY, AI_ATTRS as ATTRS } from "../../_cookie.js";
import { chat, listModels, KEY_RE } from "../../../src/ai/openrouter.js";
import { kms } from "../../../src/ai/kms.js";

// Coach com IA: a chave do OpenRouter do usuário é cifrada pelo AWS KMS e só o texto
// cifrado vai para o D1, ligado à conta do GitHub. Ela é aberta apenas para repassar um
// chat e nunca volta ao navegador. Nada daqui é logado.
const PKCE = "__Secure-ks_ai_pkce";
const CLEAR_OLD = `${OLD_KEY}=; ${ATTRS}; Max-Age=0`; // cookie que guardava a chave antes do cofre

const json = (status, body, headers = {}) => Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
const redirect = (location, cookies = []) => {
  const headers = new Headers({ location });
  for (const c of cookies) headers.append("set-cookie", c);
  return new Response(null, { status: 302, headers });
};
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// Dono da chave = id numérico da conta do GitHub, confirmado no GitHub a cada chamada
// (um token expirado ou revogado deixa de dar acesso à chave na hora).
async function userId(request) {
  const token = cookie(request, "__Host-ks_token");
  if (!token) return null;
  const res = await fetch("https://api.github.com/user", {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "keymap-studio" },
  });
  const { id } = res.ok ? await res.json().catch(() => ({})) : {};
  return Number.isInteger(id) ? id : null;
}

const ready = (env) => !!(env.DB && kms(env));
const context = (id) => ({ app: "keebhub", user: String(id) });
const stored = (env, id) => env.DB.prepare("SELECT ciphertext FROM ai_keys WHERE user_id = ?1").bind(id).first("ciphertext");
async function store(env, id, key) {
  const blob = await kms(env).encrypt(key, context(id));
  await env.DB.prepare("INSERT INTO ai_keys (user_id, ciphertext, created_at) VALUES (?1, ?2, ?3) ON CONFLICT(user_id) DO UPDATE SET ciphertext = ?2, created_at = ?3")
    .bind(id, blob, new Date().toISOString()).run();
}
const SIGN_IN = "Entre com o GitHub primeiro.";

const GET = {
  // OAuth PKCE do OpenRouter: sem registro de app nem client secret. Sugere uma chave
  // com teto de gasto e validade; o usuário ajusta na tela de autorização.
  async login({ url, request }) {
    if (!(await userId(request))) return redirect("/trainer"); // sem dono, não há onde guardar
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const state = crypto.randomUUID();
    const auth = new URL("https://openrouter.ai/auth");
    auth.search = new URLSearchParams({
      callback_url: new URL("/api/ai/callback", url).href,
      code_challenge: b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
      code_challenge_method: "S256",
      state, key_label: "KeebHub", limit: "5", expiration: "30-days",
    });
    return redirect(auth.href, [`${PKCE}=${state}.${verifier}; ${ATTRS}; Max-Age=600`]);
  },
  async callback({ url, request, env }) {
    const code = url.searchParams.get("code");
    const [state, verifier] = (cookie(request, PKCE) || "").split(".");
    const clear = `${PKCE}=; ${ATTRS}; Max-Age=0`;
    if (!code) return redirect("/trainer", [clear]); // usuário recusou
    if (!verifier || state !== url.searchParams.get("state")) return new Response("Conexão inválida (state).", { status: 400 });
    const id = await userId(request);
    if (!id) return new Response(SIGN_IN, { status: 401 });
    const res = await fetch("https://openrouter.ai/api/v1/auth/keys", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: "S256" }),
    });
    const { key } = await res.json().catch(() => ({}));
    if (!res.ok || !KEY_RE.test(key || "")) return new Response("O OpenRouter recusou a conexão.", { status: 400 });
    await store(env, id, key);
    return redirect("/trainer", [clear]);
  },
  async status({ request, env }) {
    const id = await userId(request);
    const connected = !!(id && ready(env) && (await stored(env, id)));
    return json(200, { connected, signedIn: !!id }, cookie(request, OLD_KEY) ? { "set-cookie": CLEAR_OLD } : {});
  },
  models: async () => json(200, { models: await listModels() }),
};

const POST = {
  // Chave colada pelo usuário (alternativa ao OAuth).
  async key({ request, env }) {
    const id = await userId(request);
    if (!id) return json(401, { error: SIGN_IN });
    const { key } = await request.json().catch(() => ({}));
    if (!KEY_RE.test(key || "")) return json(400, { error: "Isso não parece uma chave do OpenRouter (sk-or-…)." });
    await store(env, id, key);
    return json(200, { connected: true });
  },
  // Apaga a chave cifrada. Não a revoga no OpenRouter: ele não oferece isso a aplicativos.
  async logout({ request, env }) {
    const id = await userId(request);
    if (!id) return json(401, { error: SIGN_IN });
    await env.DB.prepare("DELETE FROM ai_keys WHERE user_id = ?1").bind(id).run();
    return json(200, { connected: false }, { "set-cookie": CLEAR_OLD });
  },
  async chat({ request, env }) {
    const id = await userId(request);
    const blob = id && (await stored(env, id));
    if (!blob) return json(401, { error: "Conecte uma chave primeiro." });
    const r = await chat(await kms(env).decrypt(blob, context(id)), await request.json().catch(() => null));
    return json(r.status, r.json);
  },
};

export async function onRequest({ request, params, env }) {
  const url = new URL(request.url);
  const handler = { GET, POST }[request.method]?.[params.action];
  if (!handler) return json(404, { error: "Rota desconhecida." });
  // Toda escrita só da própria origem: outro site não gasta a chave nem a troca.
  if (request.method === "POST" && request.headers.get("origin") !== url.origin) return json(403, { error: "Origem inválida." });
  if (!["status", "models"].includes(params.action) && !ready(env)) return json(503, { error: "O coach não está configurado neste servidor." });
  try {
    return await handler({ request, url, env });
  } catch {
    // KMS ou banco fora do ar. Sem detalhes na resposta nem em log.
    return json(502, { error: "Não consegui acessar o cofre de chaves. Tente de novo." });
  }
}

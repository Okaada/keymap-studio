import { cookie } from "../../_cookie.js";
import { chat, listModels, KEY_RE } from "../../../src/ai/openrouter.js";

// Coach com IA: a chave do OpenRouter do usuário fica num cookie HttpOnly restrito a
// /api/ai (o JS da página nunca a lê, e ela não acompanha as outras requisições).
// Nada é gravado nem logado aqui: a Function só repassa a chamada.
const KEY = "__Secure-ks_ai";
const PKCE = "__Secure-ks_ai_pkce";
const ATTRS = "Path=/api/ai; HttpOnly; Secure; SameSite=Lax";
const DAYS_30 = 2592000; // casa com a validade sugerida na autorização

const json = (status, body, headers = {}) => Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
const redirect = (location, cookies = []) => {
  const headers = new Headers({ location });
  for (const c of cookies) headers.append("set-cookie", c);
  return new Response(null, { status: 302, headers });
};
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const GET = {
  // OAuth PKCE do OpenRouter: sem registro de app nem client secret. Sugere uma chave
  // com teto de gasto e validade; o usuário ajusta na tela de autorização.
  async login({ url }) {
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
  async callback({ url, request }) {
    const code = url.searchParams.get("code");
    const [state, verifier] = (cookie(request, PKCE) || "").split(".");
    const clear = `${PKCE}=; ${ATTRS}; Max-Age=0`;
    if (!code) return redirect("/trainer", [clear]); // usuário recusou
    if (!verifier || state !== url.searchParams.get("state")) return new Response("Conexão inválida (state).", { status: 400 });
    const res = await fetch("https://openrouter.ai/api/v1/auth/keys", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: "S256" }),
    });
    const { key } = await res.json().catch(() => ({}));
    if (!res.ok || !KEY_RE.test(key || "")) return new Response("O OpenRouter recusou a conexão.", { status: 400 });
    return redirect("/trainer", [`${KEY}=${key}; ${ATTRS}; Max-Age=${DAYS_30}`, clear]);
  },
  status: ({ request }) => json(200, { connected: !!cookie(request, KEY) }),
  models: async () => json(200, { models: await listModels() }),
};

const POST = {
  // Chave colada pelo usuário (alternativa ao OAuth).
  async key({ request }) {
    const { key } = await request.json().catch(() => ({}));
    if (!KEY_RE.test(key || "")) return json(400, { error: "Isso não parece uma chave do OpenRouter (sk-or-…)." });
    return json(200, { connected: true }, { "set-cookie": `${KEY}=${key}; ${ATTRS}; Max-Age=${DAYS_30}` });
  },
  logout: () => json(200, { connected: false }, { "set-cookie": `${KEY}=; ${ATTRS}; Max-Age=0` }),
  async chat({ request }) {
    const key = cookie(request, KEY);
    if (!key) return json(401, { error: "Conecte uma chave primeiro." });
    const r = await chat(key, await request.json().catch(() => null));
    return json(r.status, r.json);
  },
};

export async function onRequest({ request, params }) {
  const url = new URL(request.url);
  const handler = { GET, POST }[request.method]?.[params.action];
  if (!handler) return json(404, { error: "Rota desconhecida." });
  // Toda escrita só da própria origem: outro site não gasta a chave nem a troca.
  if (request.method === "POST" && request.headers.get("origin") !== url.origin) return json(403, { error: "Origem inválida." });
  return handler({ request, url });
}

import { cookie } from "../../_cookie.js";

// Troca o `code` pelo token do usuário (exige o client secret, por isso roda aqui e
// não no browser) e guarda o token num cookie HttpOnly — o JS da página nunca o vê.
export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  if (!code || !state || state !== cookie(request, "__Host-ks_state")) return new Response("Login inválido (state).", { status: 400 });

  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code }),
  });
  const { access_token } = await res.json().catch(() => ({}));
  if (!access_token) return new Response("O GitHub recusou o login.", { status: 400 });

  const headers = new Headers({ location: "/editor" });
  // shortcut: sem refresh token; 8h = validade do token de usuário de GitHub App. Depois
  // disso o usuário entra de novo (o rascunho fica no localStorage, nada se perde).
  headers.append("set-cookie", `__Host-ks_token=${access_token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=28800`);
  headers.append("set-cookie", "__Host-ks_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
  return new Response(null, { status: 302, headers });
}

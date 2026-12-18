import { AI_KEY, AI_ATTRS } from "../../_cookie.js";

// POST + mesma origem: um site de terceiros não consegue deslogar o usuário.
export function onRequestPost({ request }) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return new Response("Origem inválida.", { status: 403 });
  const headers = new Headers();
  headers.append("set-cookie", "__Host-ks_token=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
  headers.append("set-cookie", `${AI_KEY}=; ${AI_ATTRS}; Max-Age=0`); // cookie antigo da chave do coach
  return new Response(null, { status: 204, headers });
}

import { cookie } from "../../_cookie.js";

// Proxy para a API do GitHub com o token do cookie HttpOnly. Só os recursos que o
// editor usa; escrita apenas vinda da própria origem (defesa extra contra CSRF).
const ALLOWED = /^\/(user|user\/installations(\/\d+\/repositories)?|repos\/[\w.-]+\/[\w.-]+(\/.*)?)$/;
const PREFIX = "/api/gh/";

// URL de destino já normalizada, ou null se sair da allowlist. Validar o pathname
// FINAL (e não os segmentos crus) barra `..` codificado como `%2e%2e`.
export function upstreamUrl(requestUrl) {
  const url = new URL(requestUrl);
  const raw = url.pathname.slice(PREFIX.length);
  if (/%2f|%5c|\\/i.test(raw)) return null; // separador codificado: o GitHub poderia decodificar
  const up = new URL("https://api.github.com/" + raw);
  if (up.origin !== "https://api.github.com" || !ALLOWED.test(up.pathname)) return null;
  up.search = url.search;
  up.searchParams.delete("callback"); // sem JSONP: evitaria um gadget de script na nossa origem
  return up;
}

export async function onRequest({ request }) {
  const up = upstreamUrl(request.url);
  if (!up) return json(404, "Rota não permitida.");

  const token = cookie(request, "__Host-ks_token");
  if (!token) return json(401, "Não autenticado.");

  const read = request.method === "GET";
  if (!read && request.headers.get("origin") !== new URL(request.url).origin) return json(403, "Origem inválida.");

  const upstream = await fetch(up, {
    method: request.method,
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "keymap-studio",
      ...(read ? {} : { "content-type": "application/json" }),
    },
    body: read ? undefined : await request.text(),
    redirect: "manual", // download de artefato: repassa o 302 (URL assinada) pro browser
  });

  const headers = new Headers({ "cache-control": "no-store" });
  for (const h of ["content-type", "location"]) if (upstream.headers.has(h)) headers.set(h, upstream.headers.get(h));
  return new Response(upstream.body, { status: upstream.status, headers });
}

const json = (status, message) => Response.json({ message }, { status, headers: { "cache-control": "no-store" } });

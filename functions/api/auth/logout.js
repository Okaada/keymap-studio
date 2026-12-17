// POST + mesma origem: um site de terceiros não consegue deslogar o usuário.
export function onRequestPost({ request }) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return new Response("Origem inválida.", { status: 403 });
  return new Response(null, {
    status: 204,
    headers: { "set-cookie": "__Host-ks_token=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" },
  });
}

// `_headers` só cobre arquivos estáticos; aqui os mesmos cuidados para as Functions:
// nenhuma resposta de /api/* pode ser interpretada como página ou script.
export async function onRequest({ next }) {
  const res = await next();
  const out = new Response(res.body, res);
  out.headers.set("x-content-type-options", "nosniff");
  out.headers.set("content-security-policy", "default-src 'none'; frame-ancestors 'none'");
  out.headers.set("referrer-policy", "no-referrer");
  return out;
}

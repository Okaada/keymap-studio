// /a/<hash>/ só tem JS, CSS e dados versionados. Se o arquivo não existe (ex.: o pedido
// chega a um nó que ainda não recebeu o deploy novo), o Pages responderia com a página
// HTML de fallback, status 200 e o cache "immutable" do `_headers`: navegador e borda
// guardariam HTML no lugar de um módulo por um ano. Aqui a falta vira 404 sem cache.
export async function onRequest({ next }) {
  const res = await next();
  if (res.ok && !(res.headers.get("content-type") || "").startsWith("text/html")) return res;
  return new Response("not found", { status: 404, headers: { "content-type": "text/plain", "cache-control": "no-store" } });
}

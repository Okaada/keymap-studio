// Keymap dentro de um link: JSON comprimido (deflate) em base64url, que vai no fragmento
// da URL (`#s=...`). O fragmento não é enviado a servidor nenhum: nada fica guardado.
// O conteúdo de um link é de terceiros: `decodeShare` limita tamanho e formato.

const MAX_LINK = 60_000; // caracteres do fragmento
const MAX_TEXT = 200_000; // bytes descomprimidos (mesmo teto do importar)

async function pipe(bytes, stream, limit = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { await reader.cancel(); throw new Error("Link grande demais."); }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

// payload: { keyboard, text, layout? } (layout só para teclado sem layout empacotado)
export async function encodeShare(payload) {
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(payload)), new CompressionStream("deflate-raw"));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function decodeShare(code) {
  const bad = new Error("Link de compartilhamento inválido ou incompleto.");
  if (typeof code !== "string" || !code || code.length > MAX_LINK || !/^[A-Za-z0-9_-]+$/.test(code)) throw bad;
  let payload;
  try {
    const bytes = Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    payload = JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream("deflate-raw"), MAX_TEXT)));
  } catch (e) {
    throw e.message === "Link grande demais." ? e : bad;
  }
  if (typeof payload?.text !== "string" || typeof payload.keyboard !== "string" || !/^[\w.-]{1,40}$/.test(payload.keyboard)) throw bad;
  return { keyboard: payload.keyboard, text: payload.text, layout: payload.layout ?? null };
}

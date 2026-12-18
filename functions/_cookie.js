export function cookie(request, name) {
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

// Cookie que guardava a chave do coach antes de ela ir cifrada para o banco. Sobrou só
// para ser apagado: pelo coach e pelo "Sair" do site, por isso mora aqui.
export const AI_KEY = "__Secure-ks_ai";
export const AI_ATTRS = "Path=/api/ai; HttpOnly; Secure; SameSite=Lax";

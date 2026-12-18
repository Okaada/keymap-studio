// Cliente mínimo do OpenRouter, compartilhado pelo site (Pages Function) e pelo modo
// local (servidor Node). Só `fetch`: roda nos dois. A chave nunca chega ao browser.

const API = "https://openrouter.ai/api/v1";
export const KEY_RE = /^sk-or-[A-Za-z0-9_-]{16,200}$/;

// Só o que o coach usa passa adiante: evita que a rota vire um proxy genérico da conta.
export function validChat(body) {
  const { model, messages } = body || {};
  return typeof model === "string" && /^[\w./:-]{1,100}$/.test(model) &&
    Array.isArray(messages) && messages.length >= 1 && messages.length <= 4 &&
    messages.every((m) => ["system", "user"].includes(m?.role) && typeof m.content === "string" && m.content.length <= 40000);
}

// → { status, json }: json = { text } em caso de sucesso, { error } caso contrário.
export async function chat(key, body) {
  if (!validChat(body)) return { status: 400, json: { error: "Pedido inválido." } };
  const res = await fetch(`${API}/chat/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ model: body.model, messages: body.messages, max_tokens: 4000 }),
  });
  const data = await res.json().catch(() => ({}));
  const text = data.choices?.[0]?.message?.content;
  if (!res.ok || typeof text !== "string") {
    return { status: res.ok ? 502 : res.status, json: { error: data.error?.message || `OpenRouter respondeu ${res.status}` } };
  }
  return { status: 200, json: { text } };
}

export async function listModels() {
  const res = await fetch(`${API}/models`);
  const data = await res.json().catch(() => ({}));
  // Preço em US$ por 1 milhão de tokens (a API informa por token); null se não vier número.
  const perM = (v) => (v != null && Number.isFinite(Number(v)) ? Math.round(Number(v) * 1e9) / 1e3 : null);
  return (data.data || []).map((m) => ({ id: m.id, name: m.name || m.id, in: perM(m.pricing?.prompt), out: perM(m.pricing?.completion) }));
}

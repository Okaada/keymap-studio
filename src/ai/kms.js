// Cliente mínimo do AWS KMS (Encrypt/Decrypt), só com fetch + Web Crypto: roda na Pages
// Function sem SDK. A chave-mestra fica dentro do KMS e nunca passa por aqui.

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (text) => hex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
async function hmac(key, text) {
  const k = await crypto.subtle.importKey("raw", typeof key === "string" ? enc.encode(key) : key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, enc.encode(text));
}

// Assinatura AWS SigV4 → cabeçalhos a enviar (os recebidos + x-amz-date + authorization).
// Os nomes em `headers` vêm em minúsculas.
// shortcut: a query precisa chegar já canônica (ordenada e codificada); o KMS não usa query.
export async function sigv4({ method, url, headers = {}, body = "", accessKeyId, secretAccessKey, region, service, now = new Date() }) {
  const u = new URL(url);
  const amzDate = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const date = amzDate.slice(0, 8);
  const signed = { ...headers, host: u.host, "x-amz-date": amzDate };
  const names = Object.keys(signed).sort();
  const canonical = [method, u.pathname, u.search.slice(1), ...names.map((n) => `${n}:${String(signed[n]).trim()}`), "", names.join(";"), await sha256(body)].join("\n");
  const scope = `${date}/${region}/${service}/aws4_request`;
  let key = "AWS4" + secretAccessKey;
  for (const part of [date, region, service, "aws4_request"]) key = await hmac(key, part);
  const signature = hex(await hmac(key, ["AWS4-HMAC-SHA256", amzDate, scope, await sha256(canonical)].join("\n")));
  return { ...headers, "x-amz-date": amzDate, authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}` };
}

// → { encrypt(texto, contexto) → blob base64, decrypt(blob, contexto) → texto }, ou null se
// faltar configuração. O `contexto` amarra o texto cifrado ao dono: o KMS só abre com o
// mesmo contexto, então uma linha copiada para outro usuário não serve.
export function kms(env) {
  const { AWS_ACCESS_KEY_ID: accessKeyId, AWS_SECRET_ACCESS_KEY: secretAccessKey, AWS_REGION: region, KMS_KEY_ID: KeyId } = env;
  if (!accessKeyId || !secretAccessKey || !region || !KeyId) return null;
  async function call(op, payload) {
    const url = `https://kms.${region}.amazonaws.com/`;
    const body = JSON.stringify({ KeyId, ...payload });
    const headers = await sigv4({
      method: "POST", url, body, accessKeyId, secretAccessKey, region, service: "kms",
      headers: { "content-type": "application/x-amz-json-1.1", "x-amz-target": "TrentService." + op },
    });
    const res = await fetch(url, { method: "POST", headers, body });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`KMS ${op} falhou: ${res.status} ${data.__type || ""}`); // sem o corpo do pedido: ele leva a chave
    return data;
  }
  return {
    encrypt: async (text, context) => (await call("Encrypt", { Plaintext: btoa(text), EncryptionContext: context })).CiphertextBlob,
    decrypt: async (blob, context) => atob((await call("Decrypt", { CiphertextBlob: blob, EncryptionContext: context })).Plaintext),
  };
}

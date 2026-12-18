import { test } from "node:test";
import assert from "node:assert/strict";
import { validChat, KEY_RE } from "../src/ai/openrouter.js";

test("validChat: só modelo + mensagens system/user de tamanho limitado", () => {
  const ok = { model: "anthropic/claude-x", messages: [{ role: "system", content: "a" }, { role: "user", content: "b" }] };
  assert.equal(validChat(ok), true);
  assert.equal(validChat(null), false);
  assert.equal(validChat({ ...ok, model: "a b" }), false);
  assert.equal(validChat({ ...ok, messages: [] }), false);
  assert.equal(validChat({ ...ok, messages: [{ role: "assistant", content: "x" }] }), false);
  assert.equal(validChat({ ...ok, messages: [{ role: "user", content: "x".repeat(40001) }] }), false);
  assert.equal(validChat({ ...ok, messages: Array(5).fill({ role: "user", content: "x" }) }), false);
});

test("KEY_RE: aceita chave do OpenRouter, recusa o resto", () => {
  assert.ok(KEY_RE.test("sk-or-v1-" + "a".repeat(40)));
  assert.ok(!KEY_RE.test("sk-ant-abc"));
  assert.ok(!KEY_RE.test("sk-or-v1-abc; Path=/"));
});

test("listModels: id, nome e preço por 1M de tokens", async () => {
  const { listModels } = await import("../src/ai/openrouter.js");
  const real = globalThis.fetch;
  globalThis.fetch = async () => ({ json: async () => ({ data: [
    { id: "a/b", name: "B", pricing: { prompt: "0.000002", completion: "0.00001" } },
    { id: "c/d", pricing: { prompt: "0.0000001", completion: "0.0000005" } },
    { id: "e/f", name: "F" },
  ] }) });
  try {
    assert.deepEqual(await listModels(), [
      { id: "a/b", name: "B", in: 2, out: 10 },
      { id: "c/d", name: "c/d", in: 0.1, out: 0.5 },
      { id: "e/f", name: "F", in: null, out: null },
    ]);
  } finally { globalThis.fetch = real; }
});

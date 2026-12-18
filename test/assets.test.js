import { test } from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../functions/a/_middleware.js";

const res = (status, type) => new Response("x", { status, headers: { "content-type": type } });

test("/a/: o arquivo existente passa intacto", async () => {
  const js = res(200, "application/javascript");
  assert.equal(await onRequest({ next: async () => js }), js);
});

test("/a/: fallback HTML ou 404 viram 404 sem cache", async () => {
  for (const r of [res(200, "text/html; charset=utf-8"), res(404, "text/html")]) {
    const out = await onRequest({ next: async () => r });
    assert.equal(out.status, 404);
    assert.equal(out.headers.get("cache-control"), "no-store");
  }
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { upstreamUrl } from "../functions/api/gh/[[path]].js";

const up = (p) => upstreamUrl("https://keebhub.dev/api/gh/" + p)?.href ?? null;

test("proxy: rotas do editor passam", () => {
  assert.equal(up("user"), "https://api.github.com/user");
  assert.equal(up("user/installations/12/repositories?per_page=100"), "https://api.github.com/user/installations/12/repositories?per_page=100");
  assert.equal(up("repos/o/r/contents/config/lily58.keymap?ref=main"), "https://api.github.com/repos/o/r/contents/config/lily58.keymap?ref=main");
});

test("proxy: fora da allowlist, traversal e JSONP são barrados", () => {
  for (const p of ["user/emails", "orgs/x", "repos/o", "repos/a/b/../../../user/emails", "repos/a/b/%2e%2e/%2e%2e/%2e%2e/user/emails",
    "repos/a/b/%2E%2E/%2e%2e/..%2fuser%2femails", "repos/a/b%2f..%2f..%2fuser", "repos/a/b/..%5c..%5cuser", "/evil.com/repos/a/b", "@evil.com/repos/a/b"]) {
    assert.equal(up(p), null, p);
  }
  assert.equal(up("repos/o/r/pulls?callback=x&per_page=1"), "https://api.github.com/repos/o/r/pulls?per_page=1");
});

test("sair apaga o token do GitHub e a chave do coach", async () => {
  const { onRequestPost } = await import("../functions/api/auth/logout.js");
  const req = (origin) => new Request("https://keebhub.dev/api/auth/logout", { method: "POST", headers: { origin } });
  assert.equal(onRequestPost({ request: req("https://evil.example") }).status, 403);
  const cookies = onRequestPost({ request: req("https://keebhub.dev") }).headers.getSetCookie();
  assert.deepEqual(cookies.map((c) => c.split("=")[0]), ["__Host-ks_token", "__Secure-ks_ai"]);
  assert.ok(cookies.every((c) => c.endsWith("Max-Age=0")));
  assert.match(cookies[1], /Path=\/api\/ai;/); // mesmo Path do cookie original, senão o navegador não apaga
});

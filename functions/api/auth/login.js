// Inicia o login (GitHub App, fluxo web). O `state` anti-CSRF vai num cookie HttpOnly.
export function onRequestGet({ env, request }) {
  const state = crypto.randomUUID();
  const u = new URL("https://github.com/login/oauth/authorize");
  u.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
  u.searchParams.set("state", state);
  u.searchParams.set("redirect_uri", new URL("/api/auth/callback", request.url).href);
  return new Response(null, {
    status: 302,
    headers: { location: u.href, "set-cookie": `__Host-ks_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600` },
  });
}

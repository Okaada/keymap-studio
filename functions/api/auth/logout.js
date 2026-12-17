export function onRequestGet() {
  return new Response(null, {
    status: 302,
    headers: { location: "/", "set-cookie": "__Host-ks_token=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" },
  });
}

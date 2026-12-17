// Leva o usuário à tela do GitHub que instala o app num repositório. Quem só autorizou
// (login) ainda não tem nenhum repositório visível para o KeebHub.
export function onRequestGet({ env }) {
  if (!env.GITHUB_APP_SLUG) return new Response("GITHUB_APP_SLUG não configurado no projeto.", { status: 500 });
  return Response.redirect(`https://github.com/apps/${encodeURIComponent(env.GITHUB_APP_SLUG)}/installations/new`, 302);
}

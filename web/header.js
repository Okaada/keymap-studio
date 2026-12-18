// Cabeçalho comum a todas as páginas: idioma escolhido e estado do login.
const en = document.documentElement.lang === "en";
const path = location.pathname.replace(/^\/en(?=\/|$)/, "") || "/";

// O idioma escolhido vale pro site todo (ex.: a volta do login cai sempre em /editor).
const want = localStorage.getItem("ks.lang");
if (want && (want === "en") !== en) location.replace((want === "en" ? "/en" : "") + path + location.search + location.hash); // o fragmento carrega o link compartilhado

const lang = document.querySelector("#lang");
if (lang) lang.onclick = () => localStorage.setItem("ks.lang", en ? "pt" : "en");

const auth = document.querySelector("#auth");
const res = await fetch("/api/gh/user").catch(() => null);
if (!res || res.status === 404) {
  // Modo local: não existe login, home, docs nem versão em inglês.
  for (const el of document.querySelectorAll('.nav a[href="/"], .nav a[href="/docs"], #lang')) el.remove();
} else if (auth) {
  const user = res.ok ? (await res.json()).login : null;
  auth.textContent = user ? `${en ? "Sign out" : "Sair"} (${user})` : en ? "Sign in with GitHub" : "Entrar com GitHub";
  // Sair é POST (o endpoint recusa GET e outras origens); entrar é navegação normal.
  if (user) auth.onclick = async (e) => { e.preventDefault(); await fetch("/api/auth/logout", { method: "POST" }); location.reload(); };
  auth.classList.remove("hidden");
}

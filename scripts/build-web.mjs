// Monta o site estático em dist/. Scripts, estilos e dados vão para /a/<hash>/, onde
// <hash> muda quando qualquer um deles muda: o browser pode guardar esses arquivos
// para sempre, e um deploy novo nunca mistura HTML novo com JS/CSS antigo em cache.
import { cp, rm, mkdir, readFile, writeFile, readdir, rename } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";

await rm("dist", { recursive: true, force: true });
const tmp = "dist/a/tmp";
await mkdir(join(tmp, "src"), { recursive: true });
for (const f of ["app.js", "online.js", "legend.js", "trainer.js", "ai.js", "charmap.js", "words.js", "header.js", "i18n.js", "en.js", "style.css"]) await cp(join("web", f), join(tmp, f));
for (const f of (await readdir("keymaps")).filter((n) => n.endsWith(".example.keymap"))) await cp(join("keymaps", f), join(tmp, f));
await cp("src/layout", join(tmp, "src/layout"), { recursive: true });
await cp("src/keymap", join(tmp, "src/keymap"), { recursive: true, filter: (p) => !p.endsWith("cheatsheet.js") }); // só Node

// Aumentar CACHE_EPOCH troca todos os /a/<hash>/ sem mexer nos arquivos: limpa um cache ruim já espalhado.
const CACHE_EPOCH = 2;
const hash = createHash("sha256").update(`epoch ${CACHE_EPOCH}`);
for (const f of (await readdir(tmp, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort()) {
  hash.update(f.slice(tmp.length)).update(await readFile(f));
}
const base = "/a/" + hash.digest("hex").slice(0, 12);
await rename(tmp, "dist" + base);

const versioned = (html) => html.replace(/(href|src)="\/(style\.css|app\.js|trainer\.js|header\.js|i18n\.js)"/g, `$1="${base}/$2"`);

// Páginas de app em inglês: mesmo HTML, com `lang="en"` e links para /en/. O texto é
// traduzido em tempo de execução por i18n.js; só o menu é fixado aqui, pra não piscar.
const toEnglish = (html) => html
  .replace('<html lang="pt-BR">', '<html lang="en">')
  .replace(/href="\/(editor|trainer|docs)"/g, 'href="/en/$1"')
  .replace(/href="\/"/g, 'href="/en/"')
  .replace(/href="\/en\/(editor|trainer)" title="Switch to English">EN</, 'href="/$1" title="Ver em português">PT<')
  .replace('href="https://okadasystems.com.br"', 'href="https://okadasystems.com.br/en/"')
  .replace(">Início</a>", ">Home</a>")
  .replace(">Treino</a>", ">Trainer</a>");

await mkdir("dist/en", { recursive: true });
const pages = [
  ["home.html", "index.html"], ["index.html", "editor.html"], ["trainer.html", "trainer.html"], ["docs.html", "docs.html"],
  ["home.en.html", "en/index.html"], ["docs.en.html", "en/docs.html"],
  ["index.html", "en/editor.html", toEnglish], ["trainer.html", "en/trainer.html", toEnglish],
];
for (const [from, to, transform = (h) => h] of pages) {
  await writeFile(join("dist", to), versioned(transform(await readFile(join("web", from), "utf8"))));
}
await cp("web/favicon.svg", "dist/favicon.svg");
await cp("web/fonts", "dist/fonts", { recursive: true });
await writeFile("dist/_headers", (await readFile("web/_headers", "utf8")) + "\n/a/*\n  Cache-Control: public, max-age=31536000, immutable\n");
console.log("site: assets em " + base);

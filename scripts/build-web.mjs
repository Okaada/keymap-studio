// Monta o site estático em dist/. Scripts, estilos e dados vão para /a/<hash>/, onde
// <hash> muda quando qualquer um deles muda: o browser pode guardar esses arquivos
// para sempre, e um deploy novo nunca mistura HTML novo com JS/CSS antigo em cache.
import { cp, rm, mkdir, readFile, writeFile, readdir, rename } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";

await rm("dist", { recursive: true, force: true });
const tmp = "dist/a/tmp";
await mkdir(join(tmp, "src"), { recursive: true });
for (const f of ["app.js", "online.js", "legend.js", "style.css"]) await cp(join("web", f), join(tmp, f));
await cp("keymaps/lily58.example.keymap", join(tmp, "lily58.example.keymap"));
await cp("src/layout", join(tmp, "src/layout"), { recursive: true });
await cp("src/keymap", join(tmp, "src/keymap"), { recursive: true, filter: (p) => !p.endsWith("cheatsheet.js") }); // só Node

const hash = createHash("sha256");
for (const f of (await readdir(tmp, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort()) {
  hash.update(f.slice(tmp.length)).update(await readFile(f));
}
const base = "/a/" + hash.digest("hex").slice(0, 12);
await rename(tmp, "dist" + base);

for (const [from, to] of [["home.html", "index.html"], ["index.html", "editor.html"]]) {
  const html = (await readFile(join("web", from), "utf8"))
    .replace('href="/style.css"', `href="${base}/style.css"`)
    .replace('src="/app.js"', `src="${base}/app.js"`);
  if (html.includes('"/style.css"') || html.includes('"/app.js"')) throw new Error(`${from}: referência sem versão`);
  await writeFile(join("dist", to), html);
}
await writeFile("dist/_headers", (await readFile("web/_headers", "utf8")) + "\n/a/*\n  Cache-Control: public, max-age=31536000, immutable\n");
console.log("site: assets em " + base);

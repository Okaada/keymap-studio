// Helper de diff textual compartilhado (preview do editor + preview do sync).
// JS puro (sem git/arquivos temporários): roda igual no servidor local e no browser.

// shortcut: tabela LCS O(n·m) sobre o trecho que difere; trocar por Myers se os
// arquivos passarem de alguns milhares de linhas diferentes.
function ops(A, B) {
  let s = 0;
  while (s < A.length && s < B.length && A[s] === B[s]) s++;
  let e = 0;
  while (e < A.length - s && e < B.length - s && A[A.length - 1 - e] === B[B.length - 1 - e]) e++;
  const a = A.slice(s, A.length - e), b = B.slice(s, B.length - e);
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = A.slice(0, s).map((l) => [" ", l]);
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { out.push([" ", a[i]]); i++; j++; }
    else if (i < n && (j === m || L[i + 1][j] >= L[i][j + 1])) out.push(["-", a[i++]]);
    else out.push(["+", b[j++]]);
  }
  return out.concat(A.slice(A.length - e).map((l) => [" ", l]));
}

function unified(A, B, labelA, labelB) {
  const o = ops(A, B);
  const keep = new Uint8Array(o.length); // linhas alteradas + 3 de contexto
  o.forEach(([t], k) => {
    if (t !== " ") for (let x = Math.max(0, k - 3); x <= Math.min(o.length - 1, k + 3); x++) keep[x] = 1;
  });
  const lines = [`--- ${labelA}`, `+++ ${labelB}`];
  let ai = 1, bi = 1;
  for (let k = 0; k < o.length; ) {
    if (!keep[k]) { ai++; bi++; k++; continue; }
    const a0 = ai, b0 = bi, body = [];
    for (; k < o.length && keep[k]; k++) {
      const [t, l] = o[k];
      body.push(t + l);
      if (t !== "+") ai++;
      if (t !== "-") bi++;
    }
    lines.push(`@@ -${a0},${ai - a0} +${b0},${bi - b0} @@`, ...body);
  }
  return lines.join("\n");
}

// Diff unificado entre dois textos. `labelA`/`labelB` nomeiam os lados no cabeçalho.
// Retorna { changed, diff }. `diff` vazio quando os textos são idênticos.
// Assíncrono só por compatibilidade com os chamadores.
export async function diffText(a, b, { labelA = "a", labelB = "b" } = {}) {
  if (a === b) return { changed: false, diff: "" };
  return { changed: true, diff: unified((a ?? "").split("\n"), (b ?? "").split("\n"), labelA, labelB) };
}

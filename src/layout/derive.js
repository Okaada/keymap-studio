// Layout de um teclado que não vem empacotado: deriva do que o repositório do usuário
// (ou o ZMK) descreve. Puro, sem IO. Saída no mesmo formato de src/layout/*.layout.json.
//
// Fontes, em unidades de tecla (1 = 1u), canto superior esquerdo, como no QMK:
//   { x, y, w, h, r (graus), rx, ry (centro da rotação) }

const U = 56; // px por unidade, igual aos layouts empacotados
const MAX_KEYS = 400;
const num = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : d);

// Physical layouts de um devicetree do ZMK: cada `keys = <&key_physical_attrs w h x y rot rx ry>, ...;`
// (centésimos de unidade e de grau; negativos vêm entre parênteses). → lista de candidatos.
export function fromDts(text) {
  const clean = String(text).replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  const out = [];
  for (const m of clean.matchAll(/(?<![\w-])keys\s*=([^;]*);/g)) {
    const keys = m[1].split("&key_physical_attrs").slice(1).map((chunk) => {
      const [w, h, x, y, r, rx, ry] = (chunk.match(/-?\d+/g) || []).map((n) => Number(n) / 100);
      return { w, h, x, y, r, rx, ry };
    });
    if (keys.length && keys.every((k) => Object.values(k).every(Number.isFinite))) out.push(keys);
  }
  return out;
}

// info.json no formato do QMK: `layouts.<nome>.layout = [{x, y, w?, h?, r?, rx?, ry?}]`.
export function fromQmk(json) {
  return Object.values(json?.layouts || {})
    .map((l) => l?.layout)
    .filter((keys) => Array.isArray(keys) && keys.length && keys.every((k) => Number.isFinite(k?.x) && Number.isFinite(k?.y)));
}

// `#include <layouts/...>` de um arquivo: layouts comuns que moram no repositório do ZMK.
export const layoutIncludes = (text) => [...String(text).matchAll(/#include\s*<layouts\/([\w./-]+)>/g)].map((m) => m[1]);

// Sem desenho nenhum: grade com as mesmas linhas em que o keymap foi escrito.
export function gridFromKeymap(bindingsText) {
  const clean = String(bindingsText).replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  let rows = clean.split("\n").map((l) => (l.match(/&/g) || []).length).filter(Boolean);
  if (rows.length === 1 && rows[0] > 16) { // tudo numa linha só: quebra de 12 em 12
    const n = rows[0];
    rows = Array.from({ length: Math.ceil(n / 12) }, (_, i) => Math.min(12, n - i * 12));
  }
  const widest = Math.max(...rows);
  return rows.flatMap((len, y) => Array.from({ length: len }, (_, i) => ({ x: (widest - len) / 2 + i, y })));
}

// Candidato com o mesmo nº de teclas do keymap (null se nenhum serve).
export const pickByCount = (candidates, keyCount) => candidates.find((c) => c.length === keyCount) || null;

export function buildLayout(keyboard, source, rawKeys, extra = {}) {
  if (!rawKeys.length || rawKeys.length > MAX_KEYS) throw new Error("Layout sem teclas ou grande demais.");
  const rad = Math.PI / 180;
  const placed = rawKeys.map((k) => {
    const x = num(k.x, 0), y = num(k.y, 0), w = num(k.w, 1), h = num(k.h, 1), r = num(k.r, 0);
    const rx = num(k.rx, x), ry = num(k.ry, y); // sem centro de rotação: gira no canto da própria tecla
    const dx = x + w / 2 - rx, dy = y + h / 2 - ry;
    const cos = Math.cos(r * rad), sin = Math.sin(r * rad);
    return { x: rx + dx * cos - dy * sin, y: ry + dx * sin + dy * cos, w, h, r, cos, sin };
  });
  // Caixa que contém todas as teclas já giradas, para encostar o desenho em (0, 0).
  const ext = (k) => ({ ex: (Math.abs(k.w * k.cos) + Math.abs(k.h * k.sin)) / 2, ey: (Math.abs(k.w * k.sin) + Math.abs(k.h * k.cos)) / 2 });
  const x0 = Math.min(...placed.map((k) => k.x - ext(k).ex)), y0 = Math.min(...placed.map((k) => k.y - ext(k).ey));
  const W = Math.max(...placed.map((k) => k.x + ext(k).ex)) - x0, H = Math.max(...placed.map((k) => k.y + ext(k).ey)) - y0;
  const px = (v) => Math.round(v * U * 1000) / 1000;
  const keys = placed.map((k) => ({ x: px(k.x - x0), y: px(k.y - y0), w: px(k.w), h: px(k.h), r: Math.round(k.r * 1000) / 1000 }));

  // Linhas do keymap: começa outra quando a tecla volta para a esquerda da anterior.
  const rows = [];
  let start = 0;
  for (let i = 1; i < keys.length; i++) if (keys[i].x < keys[i - 1].x) { rows.push([start, i]); start = i; }
  rows.push([start, keys.length]);

  return { keyboard, source, keyCount: keys.length, unit: U, viewBox: { w: Math.round(W * U) + 56, h: Math.round(H * U) + 44 }, rows, keys, ...extra };
}

// Layout vindo de fora (link compartilhado): refaz a partir só dos números das teclas,
// já no formato final. Qualquer outro campo é descartado.
export function sanitizeLayout(keyboard, layout) {
  const keys = Array.isArray(layout?.keys) ? layout.keys : [];
  if (!keys.length || keys.length > MAX_KEYS) throw new Error("Layout sem teclas ou grande demais.");
  const clean = keys.map((k) => {
    const v = ["x", "y", "w", "h", "r"].map((p) => Number(k?.[p]));
    if (!v.every(Number.isFinite) || v[2] <= 0 || v[3] <= 0) throw new Error("Layout inválido no link.");
    // de volta a unidades com canto superior esquerdo e giro no próprio centro
    return { x: (v[0] - v[2] / 2) / U, y: (v[1] - v[3] / 2) / U, w: v[2] / U, h: v[3] / U, r: v[4], rx: v[0] / U, ry: v[1] / U };
  });
  return buildLayout(keyboard, "link compartilhado", clean, layout.approx ? { approx: true } : {});
}

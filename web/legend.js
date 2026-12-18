// Rótulo e família de cor de uma tecla. Puro: usado pelo editor (browser) e pelo
// pré-render do teclado de vitrine da home (build).

import { keycodeChar } from "./charmap.js";

// Layout do sistema usado nas legendas ("us" = o nome do keycode já diz o caractere).
let locale = "us";
export const setLocale = (l) => { locale = l; };

// Rótulos curtos/glyphs para keycodes longos (evita quebra; binding completo fica no tooltip).
const KEY_LABELS = {
  LEFT_SHIFT: "⇧", RSHFT: "⇧", RIGHT_SHIFT: "⇧", LSHFT: "⇧",
  LEFT_CONTROL: "⌃", LCTRL: "⌃", RCTRL: "⌃", RIGHT_CONTROL: "⌃",
  LEFT_ALT: "⌥", RIGHT_ALT: "⌥", RALT: "⌥", LALT: "⌥",
  LEFT_COMMAND: "⌘", LEFT_GUI: "⌘", RIGHT_GUI: "⌘", RGUI: "⌘", RCMD: "⌘", LGUI: "⌘", GLOBE: "🌐",
  BACKSPACE: "⌫", DELETE: "⌦", RET: "⏎", RETURN: "⏎", ENTER: "⏎", ESC: "esc", ESCAPE: "esc",
  SPACE: "␣", TAB: "⇥", CAPSLOCK: "⇪", CAPS: "⇪",
  LEFT: "←", RIGHT: "→", UP: "↑", DOWN: "↓", LEFT_ARROW: "←", RIGHT_ARROW: "→", UP_ARROW: "↑", DOWN_ARROW: "↓",
  HOME: "↖", END: "↘", GRAVE: "`", MINUS: "-", EQUAL: "=", UNDER: "_",
  LEFT_BRACKET: "[", RIGHT_BRACKET: "]", LBKT: "[", RBKT: "]", LBRC: "{", RBRC: "}",
  SEMI: ";", SEMICOLON: ";", SQT: "'", APOS: "'", COMMA: ",", DOT: ".", FSLH: "/", SLASH: "/", BSLH: "\\", BACKSLASH: "\\",
  KP_PLUS: "+", PLUS: "+", C_VOL_UP: "🔊", C_VOL_DN: "🔉",
};

export function prettyKey(tok) {
  if (tok == null) return "";
  if (locale !== "us") {
    // Em outro layout a tecla digita outro caractere: mostra o que sai de verdade.
    const c = keycodeChar(tok, locale);
    if (c && c !== keycodeChar(tok)) return c;
  }
  if (KEY_LABELS[tok]) return KEY_LABELS[tok];
  if (/^N[0-9]$/.test(tok)) return tok.slice(1); // N1 → 1
  if (/^F[0-9]{1,2}$/.test(tok)) return tok; // F1..F12
  return tok;
}

export function legendOf(b, catalog) {
  if (b.ref === "trans") return { tap: "▽", cls: "trans" };
  if (b.ref === "none") return { tap: "∅", cls: "none" };
  const entry = catalog.find((e) => e.ref === b.ref) || null;
  const p = b.params;
  if (!p.length) return { tap: prettyKey(b.ref) };
  // 2 params com hold (mod/layer) + tap → tap em cima, hold embaixo
  const twoHold = entry && entry.params.length >= 2 && ["mod", "layer", "raw"].includes(entry.params[0].type);
  if (p.length >= 2 && (twoHold || !entry)) {
    const hold = entry && entry.params[0].type === "layer" ? `L${p[0]}` : prettyKey(p[0]);
    return { tap: prettyKey(p[1]), hold };
  }
  // 1 param de layer → "→Ln"
  if (entry && entry.params[0] && entry.params[0].type === "layer") {
    return { tap: `→L${p[0]}`, hold: b.ref };
  }
  // `kp` é o caso comum: sem rótulo de behavior pra não poluir o board.
  return { tap: p.map(prettyKey).join(" "), hold: entry && b.ref !== "kp" ? b.ref : undefined };
}

// Família da tecla (só cor no board): layer, hold-tap, modificador ou função do firmware.
const FN_PARAM = ["bt", "out", "rgb", "bl", "ep", "mkp", "mmv", "msc"];
const MOD_KEY = /SHIFT|SHFT|CTRL|CONTROL|ALT|GUI|CMD|COMMAND/;
export function kindOf(b, catalog) {
  const entry = catalog.find((e) => e.ref === b.ref) || null;
  if (entry?.params.some((p) => p.type === "layer")) return "k-layer";
  if (FN_PARAM.includes(entry?.params[0]?.type)) return "k-fn"; // `&bt BT_SEL 0` tem 2 params e não é hold-tap
  if (b.params.length >= 2) return "k-hold";
  if (b.ref === "kp" || b.ref === "sk") return MOD_KEY.test(b.params[0] || "") ? "k-mod" : "k-key";
  return "k-fn";
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pct = (n) => +n.toFixed(3) + "%";

// Teclado como HTML fluido (posições em %): escala com a largura do contêiner sem
// script. `extra(pos)` devolve classes adicionais por tecla. → { html, ratio }.
export function boardHtml(layout, bindings, catalog, extra = () => "") {
  const GAP = 6, PAD = 22;
  // Recorta no retângulo que as teclas ocupam (o viewBox do layout sobra embaixo).
  const x0 = Math.min(...layout.keys.map((k) => k.x - k.w / 2)) - PAD;
  const y0 = Math.min(...layout.keys.map((k) => k.y - k.h / 2)) - PAD;
  const W = Math.max(...layout.keys.map((k) => k.x + k.w / 2)) + PAD - x0;
  const H = Math.max(...layout.keys.map((k) => k.y + k.h / 2)) + PAD * 1.6 - y0; // folga: teclas de polegar giradas
  const keys = layout.keys.map((k, pos) => {
    const b = bindings[pos] || { ref: "none", params: [] };
    const leg = legendOf(b, catalog);
    const style = [
      `left:${pct(((k.x - k.w / 2 + GAP / 2 - x0) / W) * 100)}`,
      `top:${pct(((k.y - k.h / 2 + GAP / 2 - y0) / H) * 100)}`,
      `width:${pct(((k.w - GAP) / W) * 100)}`,
      `height:${pct(((k.h - GAP) / H) * 100)}`,
      k.r ? `rotate:${k.r}deg` : "",
    ].filter(Boolean).join(";");
    return `<span class="key ${leg.cls || kindOf(b, catalog)} ${extra(pos)}" style="${style}"><span class="tap">${esc(leg.tap)}</span>` +
      (leg.hold ? `<span class="hold">${esc(leg.hold)}</span>` : "") + "</span>";
  });
  return { html: keys.join(""), ratio: `${Math.round(W)}/${Math.round(H)}` };
}

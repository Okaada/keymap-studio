// Rótulo e família de cor de uma tecla. Puro: usado pelo editor (browser) e pelo
// pré-render do teclado de vitrine da home (build).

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
const MOD_KEY = /SHIFT|SHFT|CTRL|CONTROL|ALT|GUI|CMD|COMMAND/;
export function kindOf(b, catalog) {
  const entry = catalog.find((e) => e.ref === b.ref) || null;
  if (entry?.params.some((p) => p.type === "layer")) return "k-layer";
  if (b.params.length >= 2) return "k-hold";
  if (b.ref === "kp" || b.ref === "sk") return MOD_KEY.test(b.params[0] || "") ? "k-mod" : "k-key";
  return "k-fn";
}

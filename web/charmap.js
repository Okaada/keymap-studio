// Onde cada caractere mora no keymap do usuário: é o que deixa o treino mostrar a
// tecla certa (e a layer a segurar) no teclado dele. Puro, sem DOM.

const NAMED = {
  SPACE: " ", GRAVE: "`", MINUS: "-", EQUAL: "=", LBKT: "[", RBKT: "]", BSLH: "\\", SEMI: ";", SQT: "'",
  COMMA: ",", DOT: ".", FSLH: "/", LEFT_BRACKET: "[", RIGHT_BRACKET: "]", BACKSLASH: "\\", SEMICOLON: ";",
  SINGLE_QUOTE: "'", APOS: "'", APOSTROPHE: "'", PERIOD: ".", SLASH: "/",
  EXCL: "!", EXCLAMATION: "!", AT: "@", AT_SIGN: "@", HASH: "#", POUND: "#", DLLR: "$", DOLLAR: "$",
  PRCNT: "%", PERCENT: "%", CARET: "^", AMPS: "&", AMPERSAND: "&", STAR: "*", ASTRK: "*", ASTERISK: "*",
  LPAR: "(", RPAR: ")", LEFT_PARENTHESIS: "(", RIGHT_PARENTHESIS: ")", UNDER: "_", UNDERSCORE: "_", PLUS: "+",
  LBRC: "{", RBRC: "}", LEFT_BRACE: "{", RIGHT_BRACE: "}", PIPE: "|", COLON: ":", DQT: '"', DOUBLE_QUOTES: '"',
  LT: "<", GT: ">", LESS_THAN: "<", GREATER_THAN: ">", QMARK: "?", QUESTION: "?", TILDE: "~",
  KP_PLUS: "+", KP_MINUS: "-", KP_MULTIPLY: "*", KP_ASTERISK: "*", KP_DIVIDE: "/", KP_SLASH: "/", KP_EQUAL: "=", KP_DOT: ".",
};
// Layout US: caractere com Shift → tecla base.
const SHIFTED = { "!": "1", "@": "2", "#": "3", $: "4", "%": "5", "^": "6", "&": "7", "*": "8", "(": "9", ")": "0",
  _: "-", "+": "=", "{": "[", "}": "]", "|": "\\", ":": ";", '"': "'", "<": ",", ">": ".", "?": "/", "~": "`" };
const UNSHIFT = Object.fromEntries(Object.entries(SHIFTED).map(([s, b]) => [b, s]));

// Keycode ZMK → caractere que ele digita (null se não digita texto).
export function keycodeChar(tok) {
  if (typeof tok !== "string") return null;
  const shifted = /^[LR]S\((.+)\)$/.exec(tok);
  if (shifted) {
    const c = keycodeChar(shifted[1]);
    return c == null ? null : /^[a-z]$/.test(c) ? c.toUpperCase() : UNSHIFT[c] ?? null;
  }
  if (/^[A-Z]$/.test(tok)) return tok.toLowerCase();
  const digit = /^(?:N|NUMBER_|KP_N|KP_NUMBER_)([0-9])$/.exec(tok);
  if (digit) return digit[1];
  return NAMED[tok] ?? null;
}

// Keycode enviado no toque: o parâmetro `keycode` do behavior; em behaviors custom
// (hold-tap do usuário, sem tipos) o último parâmetro, como o editor já assume.
function tapToken(b, catalog) {
  const entry = catalog.find((e) => e.ref === b.ref);
  if (!entry || entry.custom) return b.params.length ? b.params[b.params.length - 1] : null;
  const i = entry.params.findIndex((p) => p.type === "keycode");
  return i < 0 ? null : b.params[i] ?? null;
}

// Map caractere → { layer, pos }. Em empate vence a layer mais baixa.
export function buildCharMap(layers, catalog) {
  const map = new Map();
  layers.forEach((l, layer) => l.bindings.forEach((b, pos) => {
    const c = keycodeChar(tapToken(b, catalog));
    if (c != null && !map.has(c)) map.set(c, { layer, pos });
  }));
  return map;
}

// Como digitar `ch`: { layer, pos, shift } ou null se o keymap não alcança.
export function locate(map, ch) {
  if (map.has(ch)) return { ...map.get(ch), shift: false };
  const base = /^[A-Z]$/.test(ch) ? ch.toLowerCase() : SHIFTED[ch];
  return base != null && map.has(base) ? { ...map.get(base), shift: true } : null;
}

// Posição, na layer base, da tecla que dá acesso à layer `target` (null se não achar).
// Behaviors custom (ex.: `&mo_mt 2 LBKT`) não têm tipos: vale o 1º parâmetro de um
// hold-tap, só quando nenhum behavior tipado aponta pra layer.
export function layerKeyPos(layers, catalog, target) {
  const t = String(target);
  const entryOf = (b) => catalog.find((e) => e.ref === b.ref);
  const base = layers[0].bindings;
  let pos = base.findIndex((b) => entryOf(b)?.params.some((p, i) => p.type === "layer" && String(b.params[i]) === t));
  if (pos < 0) pos = base.findIndex((b) => entryOf(b)?.custom && b.params.length >= 2 && String(b.params[0]) === t);
  return pos < 0 ? null : pos;
}

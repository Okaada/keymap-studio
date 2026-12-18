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

// Layout de teclado configurado no sistema operacional. O keycode do ZMK aponta uma tecla
// física (as de um teclado US); quem decide o caractere é o sistema. Cada tabela lista só
// as teclas que diferem do US: tecla física (pelo caractere US sem Shift) → "sem Shift" + "com Shift".
// INT1 e NUBS são as duas teclas a mais do ABNT2 (ao lado do Shift direito e do esquerdo).
// Layout escolhido pelo usuário (vale para o editor e o treino, neste navegador).
export const savedLocale = () => (LOCALES[globalThis.localStorage?.getItem("ks.locale")] ? localStorage.getItem("ks.locale") : "us");

export const LOCALES = {
  us: { label: "US", keys: {}, dead: "" },
  abnt2: {
    label: "ABNT2",
    keys: { "6": "6¨", "`": "'\"", "[": "´`", "]": "[{", "\\": "]}", ";": "çÇ", "'": "~^", "/": ";:", INT1: "/?", NUBS: "\\|" },
    dead: "´`~^¨", // teclas mortas: sozinhas não digitam nada
  },
};
const usToken = (c) => (/[0-9]/.test(c) ? "N" + c : SHIFTED[c] ? `LS(${usToken(SHIFTED[c])})` : Object.keys(NAMED).find((t) => NAMED[t] === c && !/KP_/.test(t)));
const EXTRA = { INT1: "INT1", INT_RO: "INT1", INTERNATIONAL_1: "INT1", NUBS: "NUBS", NON_US_BSLH: "NUBS", NON_US_BACKSLASH: "NUBS" };

// Keycode ZMK → caractere num sistema com layout US (null se não digita texto).
function usChar(tok) {
  const shifted = /^[LR]S\((.+)\)$/.exec(tok);
  if (shifted) {
    const c = usChar(shifted[1]);
    return c == null ? null : /^[a-z]$/.test(c) ? c.toUpperCase() : UNSHIFT[c] ?? null;
  }
  if (/^[A-Z]$/.test(tok)) return tok.toLowerCase();
  const digit = /^(?:N|NUMBER_|KP_N|KP_NUMBER_)([0-9])$/.exec(tok);
  if (digit) return digit[1];
  return NAMED[tok] ?? null;
}

// Keycode ZMK → caractere que ele digita no layout `locale` (null se não digita texto).
export function keycodeChar(tok, locale = "us") {
  if (typeof tok !== "string") return null;
  const keys = (LOCALES[locale] || LOCALES.us).keys;
  const inner = /^[LR]S\((.+)\)$/.exec(tok)?.[1];
  const extra = EXTRA[inner ?? tok];
  if (extra) return keys[extra]?.[inner ? 1 : 0] ?? null; // tecla que não existe no layout US
  const c = usChar(tok);
  if (c == null || /KP_/.test(tok)) return c; // teclado numérico não muda com o layout
  const base = SHIFTED[c] ?? c; // tecla física
  return keys[base] ? [...keys[base]][c === base ? 0 : 1] : c;
}

// Keycode enviado no toque: o parâmetro `keycode` do behavior; em behaviors custom
// (hold-tap do usuário, sem tipos) o último parâmetro, como o editor já assume.
function tapToken(b, catalog) {
  const entry = catalog.find((e) => e.ref === b.ref);
  if (!entry || entry.custom) return b.params.length ? b.params[b.params.length - 1] : null;
  const i = entry.params.findIndex((p) => p.type === "keycode");
  return i < 0 ? null : b.params[i] ?? null;
}

// Map caractere → { layer, pos }. Em empate vence a layer mais baixa. Teclas mortas do
// layout ficam de fora: o treino espera um caractere por tecla.
export function buildCharMap(layers, catalog, locale = "us") {
  const map = new Map();
  const loc = LOCALES[locale] || LOCALES.us;
  layers.forEach((l, layer) => l.bindings.forEach((b, pos) => {
    const c = keycodeChar(tapToken(b, catalog), locale);
    if (c != null && !loc.dead.includes(c) && !map.has(c)) map.set(c, { layer, pos });
  }));
  // Caractere com Shift → o sem Shift da mesma tecla, neste layout.
  map.shifted = Object.fromEntries(Object.entries(SHIFTED).map(([s, base]) => [keycodeChar(usToken(s), locale), keycodeChar(usToken(base), locale)]));
  for (const k of Object.values(loc.keys)) map.shifted[[...k][1]] = [...k][0];
  for (const d of loc.dead) delete map.shifted[d];
  return map;
}

// Como digitar `ch`: { layer, pos, shift } ou null se o keymap não alcança.
export function locate(map, ch) {
  if (map.has(ch)) return { ...map.get(ch), shift: false };
  const base = ch !== ch.toLowerCase() ? ch.toLowerCase() : (map.shifted || SHIFTED)[ch];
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

// Acertos e erros por tecla física, a partir do histórico por caractere do treino: soma os
// caracteres que moram na mesma posição (com e sem Shift). Chave "layer:pos" → { h, m }.
export function heatByPos(stats, map) {
  const out = new Map();
  for (const [ch, s] of Object.entries(stats || {})) {
    const loc = locate(map, ch);
    if (!loc) continue; // caractere que este keymap (ou layout) não alcança
    const key = `${loc.layer}:${loc.pos}`;
    const cur = out.get(key) || { h: 0, m: 0 };
    out.set(key, { h: cur.h + (Number(s.h) || 0), m: cur.m + (Number(s.m) || 0) });
  }
  return out;
}

// Faixa de cor pela taxa de erro: 0 (sem erro) a 4 (mais de 20%). null = menos de 5
// tentativas, pouco pra dizer qualquer coisa.
export function heatLevel(cell) {
  const n = cell ? cell.h + cell.m : 0;
  if (n < 5) return null;
  const rate = cell.m / n;
  return rate === 0 ? 0 : rate <= 0.05 ? 1 : rate <= 0.1 ? 2 : rate <= 0.2 ? 3 : 4;
}

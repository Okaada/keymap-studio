---
name: KeebHub
description: Visual ZMK keymap editor, build bridge and typing trainer, lit like a night workbench.
colors:
  night-bench: "#0a0b0f"
  workbench-graphite: "#13151c"
  raised-graphite: "#191c25"
  keycap-slate: "#232733"
  keycap-edge: "#2c3140"
  hairline: "#232735"
  lamp-white: "#eceef4"
  dust-grey: "#8a90a3"
  prose-grey: "#c9cedb"
  soldering-amber: "#f5a524"
  amber-hot: "#ffb84a"
  amber-ink: "#1a1203"
  modifier-violet: "#a78bfa"
  layer-teal: "#2dd4bf"
  firmware-pink: "#f472b6"
  fault-red: "#f2555a"
  pass-green: "#3ecf8e"
typography:
  display:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "clamp(34px, 5.2vw, 84px)"
    fontWeight: 700
    lineHeight: 1.04
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "clamp(30px, 4vw, 48px)"
    fontWeight: 700
    lineHeight: 1.06
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "15px"
    fontWeight: 650
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  prose:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.7
  label:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "12px"
    fontWeight: 400
  eyebrow:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "clamp(11px, .8vw, 14px)"
    letterSpacing: "0.16em"
  keycap:
    fontFamily: "ui-monospace, SF Mono, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.1
  trainer-text:
    fontFamily: "ui-monospace, SF Mono, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "clamp(20px, 2.1vw, 32px)"
    lineHeight: 1.65
rounded:
  control: "8px"
  key: "9px"
  group: "10px"
  card: "14px"
  panel: "16px"
  dialog: "18px"
  board: "22px"
  pill: "99px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "20px"
  xl: "24px"
components:
  button:
    backgroundColor: "{colors.raised-graphite}"
    textColor: "{colors.lamp-white}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
  button-primary:
    backgroundColor: "{colors.soldering-amber}"
    textColor: "{colors.amber-ink}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
  button-primary-hover:
    backgroundColor: "{colors.amber-hot}"
  button-ship:
    textColor: "{colors.layer-teal}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
  btn-primary-cta:
    backgroundColor: "{colors.soldering-amber}"
    textColor: "{colors.amber-ink}"
    rounded: "{rounded.card}"
    padding: ".8em 1.5em"
  input:
    backgroundColor: "{colors.night-bench}"
    textColor: "{colors.lamp-white}"
    rounded: "{rounded.control}"
    padding: "7px 9px"
  key:
    backgroundColor: "{colors.keycap-slate}"
    textColor: "{colors.lamp-white}"
    typography: "{typography.keycap}"
    rounded: "{rounded.key}"
  palette-panel:
    backgroundColor: "{colors.workbench-graphite}"
    rounded: "{rounded.panel}"
    padding: "18px"
    width: "320px"
  chip:
    rounded: "{rounded.pill}"
    padding: "1px 8px"
  dialog:
    backgroundColor: "{colors.workbench-graphite}"
    textColor: "{colors.lamp-white}"
    rounded: "{rounded.dialog}"
    padding: "20px"
---

# Design System: KeebHub

## Overview

**Creative North Star: "The Night Workbench"**

KeebHub is a dark maker's bench under one warm lamp. The room is near-black graphite; the only
warm light is Soldering Amber, and it falls where the work is: the selected key, the primary
action, the current letter in the trainer, the next step. Everything that is not the work stays
tool-quiet in cool greys.

The keyboard is the hero object. Keys are drawn as real keycaps (raised, shadowed, pressable) on
a board that sits on the bench, and that keycap form leaks into the rest of the interface: the
loader is four keycaps being typed, step numbers and icons sit on little caps, `kbd` hints are
caps. Colour on a key means something (modifier, hold-tap, layer, firmware function); it is never
decoration.

The bench is dark by default. Light surfaces exist only for output that leaves the screen
(cheatsheet, print/PDF). It rejects the generic SaaS look (flat corporate dashboards, purple
gradients, stock illustration, glassy hero cards) and gamer RGB excess (neon rainbow, glow on
everything): one amber lamp, not a light show.

**Key Characteristics:**
- Near-black, cool-graphite surfaces stacked by tone, with hairline borders.
- One warm accent, Soldering Amber, reserved for focus, selection and the primary action.
- Physical keycaps: gradient face, hard bottom edge shadow, inset top highlight.
- Four key-family colours that carry keymap meaning only.
- Monospace for anything that is a key, keycode, file or number; Inter-stack sans for the rest.
- Dense, quiet tool chrome in the editor; generous fluid type on home and docs.

## Colors

A cool graphite bench, one warm lamp, and four semantic key-family hues.

### Primary
- **Soldering Amber** (#f5a524): the lamp. Primary buttons, focus outlines, selected key ring and
  glow, active-tab underline (`inset 0 -2px 0`), eyebrow text, links, step numbers, trainer
  cursor. Also the hold-tap key family (`--k-hold`).
- **Amber Hot** (#ffb84a): hover state of amber buttons only.
- **Amber Ink** (#1a1203): text on amber.

### Secondary (key families)
- **Modifier Violet** (#a78bfa): modifier keys; Shift hints in the trainer.
- **Layer Teal** (#2dd4bf): layer keys; "via layer" hints; the "Send to build" ship button;
  "soon" badges.
- **Firmware Pink** (#f472b6): firmware functions (Bluetooth, RGB, power, output).
- Plain keys use the neutral key tint (#9aa3b8).

### Neutral
- **Night Bench** (#0a0b0f): page background; also input fields and code/diff wells (recessed).
- **Workbench Graphite** (#13151c): panels, dialogs, segmented groups, the trainer text card.
- **Raised Graphite** (#191c25): default buttons, inner cards, behaviour cards.
- **Keycap Slate** (#232733): key base, active layer tab, `kbd`, caps.
- **Keycap Edge** (#2c3140): control and key borders; hover border lifts to #47506a.
- **Hairline** (#232735): dividers and panel borders.
- **Lamp White** (#eceef4): primary text.
- **Dust Grey** (#8a90a3): secondary text, labels, inactive tabs.
- **Prose Grey** (#c9cedb): long-form reading text in docs.

### Status
- **Pass Green** (#3ecf8e) and **Fault Red** (#f2555a) for validation chips and errors (error
  text uses the softer #ffb4b6). Diffs use their own set: added #2ea043, changed #d29922,
  removed Fault Red.

### Named Rules
**The One Lamp Rule.** Amber is the only UI accent. If something glows amber, it is selected,
focused, primary, or next. Never add a second accent hue for chrome.

**The Key Meaning Rule.** Violet, teal, pink and the hold-tap amber describe what a key does.
Do not reuse them as decoration; Layer Teal on the ship button and trainer hints is the only
chrome use, because both point at layers or the build pipeline.

## Typography

**UI Font:** Inter, falling back to `ui-sans-serif, system-ui, -apple-system, "Segoe UI",
Roboto`. Inter is not bundled, so most visitors see the system sans; the design must hold up in
either.
**Mono Font:** `ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas`, for keys, keycodes,
file names, metrics, step numbers and the trainer text.

Weights are 400, 500 (controls), 600 and 650 (titles), 700 (display). Large type tightens
tracking (-0.035em at display size); small caps-style labels open it up (0.08 to 0.16em).

### Hierarchy
- **Display** (700, clamp(34px, 5.2vw, 84px), 1.04, -0.035em, `text-wrap: balance`): home hero only.
- **Headline** (700, clamp(30px, 4vw, 48px to 56px), ~1.06, -0.03em): docs and guide page titles.
- **Section** (650, clamp(17px, 1.3vw, 22px) to 22px, -0.01em): feature cards, docs sections.
- **Title** (650, 15px, -0.01em): app header, panel and dialog titles.
- **Body** (400, 14px, 1.45): app UI. Controls at 13px/500.
- **Prose** (400, 16px, 1.7, Prose Grey, ~62ch to 820px column): docs.
- **Lede** (clamp(16px, 1.35vw, 22px), Dust Grey, max 44em): under hero and page titles.
- **Label** (12px, Dust Grey); **Eyebrow** (uppercase, 0.16em, amber); **Stat label** (11px,
  uppercase, 0.08em).
- **Keycap** (mono 600, 14px tap legend; 9px hold legend below it).
- **Trainer text** (mono, clamp(20px, 2.1vw, 32px), 1.65).

## Layout

- App (`main`): flex row, 20px gap, `24px 20px 72px` padding, max 1900px. Board takes the free
  width; the 320px side palette is sticky at `top: 124px`. Below 1100px it stacks.
- Header: sticky, 12px 20px padding, blurred translucent Night Bench, hairline bottom border.
  Toolbars are wrapping flex rows with 10px gaps.
- Home: centred, max min(1320px, 92vw), fluid vertical rhythm with `clamp()` (sections 56px to
  120px apart). Feature and step grids use `repeat(auto-fit, minmax(240-260px, 1fr))`.
- Docs: `main.prose` max min(820px, 92vw); guide is a 190px sticky index plus content column,
  collapsing to one column with pill nav below 860px.
- Trainer: max min(1200px, 94vw).
- The showcase keyboard scales by container query units (`cqw`), no script.
- Spacing steps in use: 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24px; larger gaps are fluid clamps.
- Breakpoints: 720px (showcase loses tilt), 860px (guide), 1100px (app stacks).

## Elevation & Depth

Layered by tone first (Night Bench under Workbench Graphite under Raised Graphite under Keycap
Slate), then by shadow. Shadows are soft and deep ambient, plus a 1px inset top highlight that
reads as a lit edge. Keys and caps get a hard offset bottom shadow that reads as physical
height.

**Shadow Vocabulary**
- **Panel** (`0 1px 0 rgba(255,255,255,.04) inset, 0 12px 32px rgba(0,0,0,.45)`): `--shadow`;
  board, palette, feature cards, trainer card, coach.
- **Keycap** (`0 3px 0 #0c0e13, 0 5px 10px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.09)`):
  every key; caps and `kbd` use 2px variants.
- **Selected key** (`0 0 0 2px #f5a524, 0 0 22px rgba(245,165,36,.45), 0 3px 0 #0c0e13`).
- **Primary glow** (`0 4px 16px rgba(245,165,36,.25)`; home CTA `0 8px 30px rgba(245,165,36,.35)`).
- **Dialog** (`0 30px 80px rgba(0,0,0,.6)`), backdrop `rgba(5,6,9,.65)` with 4px blur.
- **Floating chip** (`0 10px 30px rgba(0,0,0,.5)`), 10px backdrop blur.
- **Showcase** (`0 60px 140px rgba(0,0,0,.7), 0 0 160px rgba(245,165,36,.13)`), tilted with
  `perspective(2400px) rotateX(9deg)`.

**The Pressable Rule.** Anything shaped like a key must look pressable: gradient face, hard
bottom shadow, inset highlight. Pressing moves it down (`translate: 0 2px`) and removes depth.

## Shapes

Soft rounded rectangles that grow with the object: controls 8px, keys 9px, groups 10px, cards
12 to 14px, panels 16px, dialogs and big cards 18px, the board 22px, chips and pills 99px.
Borders are 1px: Hairline for dividers, Keycap Edge for controls. Empty keys (`&trans`,
`&none`) are dashed outlines with no fill or shadow.

## Components

### Buttons
Quiet graphite tools; amber only for the one thing to do next.
- **Default:** Raised Graphite, Keycap Edge border, 8px radius, 6px 12px, 13px/500. Hover:
  border #47506a, background #20242f. Active: `translateY(1px)`. Disabled: 45% opacity.
- **Primary:** Soldering Amber with Amber Ink, 650 weight, amber glow; hover Amber Hot.
- **Ship ("Send to build"):** Layer Teal text, teal 8% tint, teal 50% border.
- **Toggled tool** (tester, combos, heat map): turns amber while active.
- **Home CTA:** `.btn-primary` / `.btn-ghost`, 12px radius, fluid 15 to 18px, lift 1px on hover.

### Segmented groups and layer tabs
A Workbench Graphite tray (3px padding, 10px radius) holding transparent buttons in Dust Grey.
The active tab becomes a Keycap Slate cap with an amber underline (`inset 0 -2px 0`). Main nav
links use the same underline.

### Inputs
Recessed into Night Bench, Keycap Edge border, 8px radius, 7px 9px. Focus: amber border plus
`0 0 0 3px rgba(245,165,36,.18)` ring. Labels sit above in 12px Dust Grey.

### Key (signature component)
Absolutely positioned on the board from the layout geometry. Mono legends: tap (14px/600) over
hold (9px). The face is tinted by its family colour through `--kc` mixed into the slate
gradient. Hover lifts 1px and brightens. Selected: amber ring and glow. Diff states ring in
green, yellow or red and carry a mono corner mark (`+`, `~`, `−`), matched in the legend
swatches. Heat-map states fill from green to red.

### Board and showcase
The board is a 22px-radius graphite slab with the panel shadow plus a 6px faint outer ring. On
home and in the trainer, the showcase version has a file-tab bar and, on home, a 9° tilt and an
amber under-glow.

### Side palette
A 320px sticky Workbench Graphite panel (16px radius, 18px padding) for the selected key's
behaviour and parameters; a full-width Apply button closes it out.

### Chips and badges
Pill chips tinted by `--kc` (14% fill, 35% border). The preview badge is solid amber with ink.
"Soon" badges are teal outline pills.

### Dialogs
Workbench Graphite, 18px radius, 20px padding, up to 1100px wide, pop-in over 140ms. Header
row separated by a hairline.

### Validation chip
Floating at bottom centre, translucent and blurred, 14px radius; green or red text and border
by state.

### Loader
Four keycaps typed in sequence, each flashing amber, delayed 120ms so fast loads never flash.

### Docs tiles, steps and caps
Tiles are gradient graphite cards (14px). Numbered steps and flow items carry mono amber
numbers, the flow numbers sitting on small keycaps.

## Do's and Don'ts

### Do:
- **Do** keep Night Bench (#0a0b0f) as the default page; switch to white only for the
  cheatsheet and print output.
- **Do** spend Soldering Amber (#f5a524) on one primary action per area, focus, selection, and
  "what's next".
- **Do** draw anything key-like as a pressable keycap (hard 2 to 3px bottom shadow, inset 1px
  highlight).
- **Do** use mono for keycodes, file names, numbers and key legends.
- **Do** separate surfaces by tone and 1px hairlines before reaching for heavier shadows.
- **Do** honour `prefers-reduced-motion`: transitions and animations are switched off.

### Don't:
- **Don't** ship a light theme as the default.
- **Don't** add a second UI accent colour, or use the key-family colours as decoration.
- **Don't** drift into generic SaaS: no flat corporate dashboards, purple gradients, stock
  illustration or glassy hero cards.
- **Don't** go gamer RGB: no rainbow, no neon, no glow beyond the amber lamp on selected,
  pressed or primary elements.
- **Don't** let colour alone carry key meaning or diff state; pair it with legend text or a
  shape cue.

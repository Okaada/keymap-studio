---
name: KeebHub
description: Visual ZMK keymap editor, build bridge and typing trainer, laid out like a keycap group-buy kit sheet.
colors:
  navy-colorway: "#1f2a44"
  navy-well: "#18213a"
  navy-panel: "#25314f"
  navy-plate: "#2b3858"
  navy-raised: "#33416a"
  molded-edge: "#141b2f"
  seam-line: "#34416a"
  seam-strong: "#46557f"
  beige-alpha: "#e9e1cf"
  alpha-hot: "#f4eee0"
  alpha-edge: "#a79f8c"
  faded-legend: "#b3ad9c"
  prose-beige: "#d6cfbe"
  navy-ink: "#1f2a44"
  modifier-violet: "#a78bfa"
  holdtap-amber: "#f5a524"
  layer-teal: "#2dd4bf"
  firmware-pink: "#f472b6"
  fault-red: "#f2555a"
  fault-text: "#ffb4b6"
  pass-green: "#3ecf8e"
typography:
  display:
    fontFamily: "Rubik, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "clamp(40px, 5vw, 76px)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Rubik, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "clamp(30px, 4.4vw, 56px)"
    fontWeight: 700
    lineHeight: 1.06
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Rubik, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "clamp(18px, 1.35vw, 22px)"
    fontWeight: 600
    letterSpacing: "-0.01em"
  lede:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "clamp(16px, 1.25vw, 20px)"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
  prose:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.7
  label:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    letterSpacing: "0.1em"
  keycap:
    fontFamily: "ui-monospace, SF Mono, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.1
  data:
    fontFamily: "ui-monospace, SF Mono, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "24px"
    fontWeight: 600
    fontFeature: "tnum"
rounded:
  tick: "6px"
  control: "8px"
  key: "9px"
  well: "10px"
  cta: "12px"
  tile: "14px"
  panel: "16px"
  sheet: "18px"
  board: "22px"
  pill: "99px"
spacing:
  hair: "2px"
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "20px"
  xl: "40px"
  section: "clamp(64px, 7vw, 112px)"
components:
  button:
    backgroundColor: "{colors.navy-plate}"
    textColor: "{colors.beige-alpha}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
  button-hover:
    backgroundColor: "{colors.navy-raised}"
  button-primary:
    backgroundColor: "{colors.beige-alpha}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
  button-primary-hover:
    backgroundColor: "{colors.alpha-hot}"
  cta-primary:
    backgroundColor: "{colors.beige-alpha}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.cta}"
    padding: ".85em 1.45em"
  cta-outline:
    backgroundColor: "transparent"
    textColor: "{colors.beige-alpha}"
    rounded: "{rounded.cta}"
    padding: "calc(.85em - 2px) calc(1.45em - 2px)"
  input:
    backgroundColor: "{colors.navy-well}"
    textColor: "{colors.beige-alpha}"
    rounded: "{rounded.control}"
    padding: "7px 9px"
  keycap-alpha:
    backgroundColor: "{colors.beige-alpha}"
    textColor: "{colors.navy-ink}"
    typography: "{typography.keycap}"
    rounded: "{rounded.key}"
  keycap-modifier:
    backgroundColor: "{colors.modifier-violet}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.key}"
  keycap-holdtap:
    backgroundColor: "{colors.holdtap-amber}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.key}"
  keycap-layer:
    backgroundColor: "{colors.layer-teal}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.key}"
  keycap-firmware:
    backgroundColor: "{colors.firmware-pink}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.key}"
  tab-active:
    backgroundColor: "{colors.beige-alpha}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.control}"
    padding: "5px 12px"
  chip:
    backgroundColor: "{colors.beige-alpha}"
    textColor: "{colors.navy-ink}"
    rounded: "{rounded.pill}"
    padding: "1px 8px"
  plate-panel:
    backgroundColor: "{colors.navy-panel}"
    textColor: "{colors.beige-alpha}"
    rounded: "{rounded.panel}"
    padding: "18px"
  dialog:
    backgroundColor: "{colors.navy-panel}"
    textColor: "{colors.beige-alpha}"
    rounded: "{rounded.sheet}"
    padding: "20px"
---

# Design System: KeebHub

## Overview

**Creative North Star: "The Kit Sheet"**

KeebHub is laid out like a keycap group-buy sales sheet. The page is the colorway: a flat navy base, beige alpha keycaps with navy legends, and the key families as solid colour keycaps. The product is shown the way a set is sold: rendered on a board, then broken into named kits, each kit opened by its own small row of keycaps. Every surface, from the home sheet to the editor, trainer and docs, uses the same parts box, so the editor looks like the set the home page sold.

Depth is physical and molded, never lit. A keycap is a solid fill sitting on a darker molded edge directly beneath it; it presses down by closing that edge. Plates, boards and dialogs sit on the same kind of edge in dark navy. There is no glow, no gradient, no blur, and no translucency carrying meaning. Headings and the brand are set in Rubik, whose rounded corners echo keycap legends; running text and interface are set in Hanken Grotesk; monospace is kept for keycodes, files and numbers.

This world replaces the earlier dark, amber-lit "Night Workbench". Confirmed rejections: a dark background with glow; the generic SaaS home (eyebrow labels, icon-card rows, 01/02/03 step rows); the generic dev-tool look; gamer RGB excess. A light theme exists only for print and cheatsheet output.

**Key Characteristics:**
- Navy colorway base with beige alpha keycaps and navy legends.
- Key families are solid keycap fills that keep their meaning everywhere: violet modifier, amber hold-tap, teal layer, pink firmware.
- Every raised thing stands on a zero-blur molded edge; pressing closes the edge.
- Flat sheet: no glows, gradients, blur or glass.
- Rubik for headings, Hanken Grotesk for reading and interface, monospace for machines.
- The amber keycap K brand mark is fixed.

## Colors

A two-material colorway (navy plastic and beige alpha keycaps) plus four family accents that are only ever keycap fills or keycap-adjacent marks.

### Primary
- **Navy Colorway** (#1f2a44): the page base on every surface and the image export background. Also the header background, so the header reads as part of the sheet, not a bar on top of it.
- **Beige Alpha** (#e9e1cf): the alpha keycap fill, primary buttons, active tabs, selection rings and all primary text. One beige does both jobs, as on a real colorway where legends and alphas share a dye.
- **Alpha Edge** (#a79f8c): the molded edge under every beige keycap and primary button.
- **Alpha Hot** (#f4eee0): hover fill of beige buttons; the pressed keycap in the tester uses a near-white (#fffaf0).
- **Navy Ink** (#1f2a44): legend colour on every keycap, chip and beige button. Same value as the base by design: legends are printed in the colorway.

### Secondary (key families)
- **Modifier Violet** (#a78bfa): modifier keycaps; the Shift cue in the trainer.
- **Hold-Tap Amber** (#f5a524): hold-tap keycaps, the brand mark K, the loader press and diff count badges.
- **Layer Teal** (#2dd4bf): layer keycaps and the via-layer cue in the trainer, nothing else.
- **Firmware Pink** (#f472b6): firmware and system keycaps.

### Neutral
- **Navy Well** (#18213a): recessed wells: inputs, code, diffs, segmented groups.
- **Navy Panel** (#25314f): side palette, dialogs, trainer text plate, docs tiles.
- **Navy Plate** (#2b3858): the keyboard board and showcase plate, default buttons, inner cards.
- **Navy Raised** (#33416a): hover fill of default buttons.
- **Molded Edge** (#141b2f): the zero-blur edge under plates, boards, buttons, dialogs.
- **Seam Line** (#34416a) and **Seam Strong** (#46557f): hairlines and control borders; Seam Strong also draws the 2px kit rules.
- **Faded Legend** (#b3ad9c): secondary text, nav links, ledes.
- **Prose Beige** (#d6cfbe): long-form reading text in docs.

### Status
- **Fault Red** (#f2555a) with **Fault Text** (#ffb4b6) for errors on navy; **Pass Green** (#3ecf8e) for success. Diff marks use their own trio (#3fb950 added, #e3b341 modified, #ff7b7f removed), always paired with a + ~ − glyph so state never depends on hue alone.

### Named Rules
**The Colorway Rule.** The page is navy and beige; colour appears only as a keycap. If a family hue is filling a card, a background band or a headline, it is wrong.

**The Family Meaning Rule.** Violet, amber, teal and pink mean modifier, hold-tap, layer and firmware on every surface, the keymap image included. Never reuse one as decoration.

## Typography

**Display Font:** Rubik (self-hosted variable, OFL) for the brand and h1 to h3 headings; its rounded terminals echo keycap legends.
**UI Font:** Hanken Grotesk (self-hosted variable, OFL) for running text, buttons, menus, panels and labels; both fall back to the system sans stack.
**Mono Font:** the system monospace stack (ui-monospace, SF Mono, Menlo, Consolas), only for keycodes, keycap legends, file names and tabular numbers.

### Hierarchy
- **Display** (700, clamp(40px, 5vw, 76px), line-height 1.02, -0.025em, balanced wrap): the home headline only.
- **Headline** (700, clamp(30px, 4.4vw, 56px), 1.06, -0.025em): docs and guide page titles.
- **Title** (600, clamp(18px, 1.35vw, 22px), -0.01em): section headings. Kit names (BASE, MODS, BUILD, TREINO) are the kit headings themselves: 700, clamp(18px, 1.4vw, 22px), uppercase, 0.12em tracking.
- **Lede** (400, clamp(16px, 1.25vw, 20px), 1.5, max 34em, Faded Legend): the sentence under a headline.
- **Body** (400, 14px, 1.45): the app chrome, panels and dialogs.
- **Prose** (400, 16px, 1.7, Prose Beige, max 820px column): docs reading text.
- **Label** (500, 12px, 0.1em tracking, uppercase): nav links and the wordmark (15px, 700). Guide sub-section headings use the same treatment at 0.14em.
- **Keycap** (mono 600, 14px, hold line 9px): legends on keys; scales in cqw on the showcase.
- **Data** (mono 600, 24px, tabular numbers): trainer stats.

**The Two Voices Rule.** Rubik and Hanken Grotesk speak to people (Rubik in headings, Hanken Grotesk in everything read or operated); monospace speaks for the firmware. A sentence never sets in mono, and a keycode never sets in a sans.

## Layout

The home is a sheet, not a stack of bands: max width min(1320px, 92vw), a 5:7 top grid (headline and two keycap CTAs left, the rendered board right), then a four-column kit strip at the fold (BASE, MODS, BUILD, TREINO), each kit separated by a 2px Seam Strong rule on top rather than a card. Section gaps are fluid, clamp(64px, 7vw, 112px). The editor is a centred board (max 1900px) with a 320px sticky palette; docs use a 190px sticky index beside a reading column (max 1120px); prose pages cap at 820px; the trainer at 1200px.

Breakpoints: 1100px (editor palette drops below the board), 960px (home top grid stacks, kits go to two columns), 860px (guide index becomes a wrapped pill row), 560px (kits single column; the showcase container query hides the file name and extra tabs below 560px of its own width). The showcase scales entirely in cqw, with no script.

Spacing is a loose 2/6/10/14/20/40 rhythm; header padding 12px 20px.

## Elevation & Depth

No ambient shadows. Every lift is a zero-blur offset edge in a darker version of the thing itself, which is how a molded keycap or a case plate reads. Pressing translates the element down by the edge height and collapses the edge.

**Shadow Vocabulary:**
- **Key edge** (`0 3px 0 color-mix(in srgb, var(--kc) 62%, #000), inset 0 -6px 0 rgba(0,0,0,.06)`): every keycap; the inset gives the dished bottom.
- **Alpha edge** (`0 3px 0 var(--alpha-edge)` on buttons, `0 5px 0` on hero CTAs, `0 4px 0` on step caps): beige elements.
- **Control edge** (`0 2px 0 var(--edge)`): default buttons.
- **Plate** (`0 4px 0 var(--edge)`): palette, trainer plate, coach, validation chip.
- **Board** (`0 6px 0 var(--edge)`) and **Dialog** (`0 8px 0 var(--edge)`).
- **Selection ring** (`0 0 0 2px var(--panel-2), 0 0 0 4px var(--alpha)` plus the key edge): a beige ring separated from the key by a navy gap.

**The Molded Edge Rule.** Depth is a solid darker edge directly below, never a blur. Any `box-shadow` with a blur radius is out of system.

## Shapes

Rounded, soft-square forms taken from keycaps: keys 9px, controls 8px, wells 10px, CTAs 12px, tiles 14px, panels 16px, dialogs and trainer plates 18px, the board 22px, chips and tags full pills. Borders are 1px Seam Line hairlines; emphasis borders are 2px (the outline CTA, kit rules, the trainer result). Transparent and empty keys are dashed outlines in a faint beige.

## Components

### Keycap (signature component)
The unit of the whole system. A solid fill (`--kc`, Beige Alpha by default, overridden by `.k-mod`, `.k-hold`, `.k-layer`, `.k-fn`), Navy Ink mono legend, optional small hold line below, 9px corners, key edge beneath. Hover lifts 1px; pressed drops 3px and closes the edge; selected gets the beige selection ring. Reused at every size: editor keys, showcase keys (cqw), kit caps (46px), step numbers (40px), docs caps (30px), `kbd`, chips and the four-key loader.

### Board and showcase
The keyboard sits on a Navy Plate board (22px corners, board edge). The home showcase is the same board with a tab bar of layer names (active tab is a beige keycap) and the keymap file name in mono.

### Kit strip
Four kits, each opened by its own small keycap set in family colours, then the kit's heading and a one-line Faded Legend description. A 2px Seam Strong rule divides kits; no card fills.

### Buttons
- **Default:** Navy Plate fill, Seam Strong border, 8px corners, control edge; hover Navy Raised; active drops 2px.
- **Primary:** a beige keycap: Beige Alpha fill, Navy Ink 600, alpha edge; hover Alpha Hot.
- **Hero CTA pair:** primary beige keycap (12px corners, 5px alpha edge, presses 4px) beside a 2px beige outline button with no fill.
- **Disabled:** 45% opacity, not-allowed cursor.

### Tabs and segmented groups
A Navy Well tray (3px padding) holding transparent buttons in Faded Legend; the active tab becomes a beige keycap with a 2px alpha edge. Nav links follow the same pattern with uppercase tracked labels.

### Inputs
Navy Well fill, Seam Strong border, 8px corners. Focus swaps the border to Beige Alpha with a 3px translucent beige ring (no blur).

### Panels and dialogs
Navy Panel with a Seam Line border and a plate edge. Dialogs open with a 160ms rise (`cubic-bezier(.2, .8, .2, 1)`) over a 78% navy backdrop.

### Chips, tags and badges
Pill keycaps: family fill, Navy Ink text, 2px key edge. The "em breve" tag is a teal pill; diff count badges are amber.

### Validation chip
Fixed bottom-centre Navy Panel label with plate edge; text and border take Pass Green or Fault Red.

### Loader
Four beige keycaps pressed in sequence, each turning hold-tap amber at the bottom of its press. Shown only while booting, after a 120ms delay.

## Do's and Don'ts

### Do:
- **Do** keep the page on Navy Colorway (#1f2a44) and set primary text in Beige Alpha (#e9e1cf).
- **Do** show colour only as a keycap fill: Modifier Violet (#a78bfa), Hold-Tap Amber (#f5a524), Layer Teal (#2dd4bf), Firmware Pink (#f472b6), each with Navy Ink legends.
- **Do** give every raised element a zero-blur edge directly below (`0 3px 0` keys, `0 4px 0` plates) and press it down by that edge.
- **Do** introduce a feature the way a kit is sold: its own small keycap set first, then its name and one line.
- **Do** set keycodes, file names and counters in monospace, headings in Rubik, and everything else in Hanken Grotesk.
- **Do** pair every diff colour with its + ~ − mark.
- **Do** keep the amber keycap K brand mark unchanged.

### Don't:
- **Don't** use a dark background with glow, neon, or any blurred shadow.
- **Don't** use gradients, glassmorphism, backdrop blur or translucent colour fills.
- **Don't** build the generic SaaS home: eyebrow labels over headings, icon-card rows, 01/02/03 step rows.
- **Don't** drift into the generic dev-tool look (grey-on-black terminals, neon accents).
- **Don't** add gamer RGB excess: rainbow keys, animated colour cycling, more than the four family hues.
- **Don't** use a family colour as decoration, a background band or a text accent with no key meaning.
- **Don't** make a light theme the default; light is for print and cheatsheet output only.

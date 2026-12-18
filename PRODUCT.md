# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: owners of ZMK keyboards (mostly split ergonomic boards such as Lily58, Corne, Sofle)
who would otherwise hand-edit `.keymap` devicetree files. Two groups are served:

- **Newcomers** who just bought or built a board, often with little Git/devicetree experience.
  KeebHub is their way into customising it.
- **Experienced tinkerers** who already maintain a `zmk-config` and want faster iteration,
  diffs before saving, and a trainer that follows their keymap.

When the two conflict, optimise for the newcomer. Audience leans Brazilian: Portuguese is
first-class, English is fully supported.

## Product Purpose

A visual ZMK keymap editor, a build bridge to the user's own GitHub, and a typing trainer that
follows the user's keymap. The user changes keys on their keyboard's own shape; KeebHub opens a
pull request on their `zmk-config` and follows GitHub Actions until the firmware is ready to
download.

Success means, in order: it is the author's own daily tool (their Lily58); other ZMK users,
especially in Brazil, adopt keebhub.dev; and it helps buyers of Brazilian-built split keyboards
get set up.

## Positioning

- The `.keymap` file stays the single source of truth; only the changed part is rewritten
  (offset-based round-trip), so hand edits and agent edits coexist with the UI.
- KeebHub compiles nothing and stores nothing of the user's keymap: builds run on the user's own
  GitHub Actions, drafts live in the browser, sharing is a link with the keymap inside it.
- No accounts of its own: GitHub is the login, and the GitHub App sees only the one repository
  the user picks.
- A trainer driven by the user's actual layers, hold-taps and system layout (US/ABNT2).

## Operating Context

- Online at keebhub.dev (EN at `/en/`); editor and trainer open with a sample keymap without
  sign-in.
- Local mode (`npm start`, 127.0.0.1:5173) edits a file on disk, sends to build via `git`/`gh`,
  and is designed for agent editing (Claude Code etc.; see `AGENTS.md`).
- Users move between the editor, their GitHub repo/Actions, the flashing step (`.uf2`), and
  practice in the trainer. Cheatsheets are printed or saved as PDF; keymap images get posted.

## Capabilities and Constraints

- Editor: keys, layers (create/duplicate/move/rename/delete with renumbering), hold-tap,
  mod-morph, macros, combos, conditional layers, encoders, firmware functions; visual and text
  diff; tester; import/export; image (SVG/PNG) and cheatsheet/PDF; send to build / pull from
  build; share by link (online only).
- Any ZMK keyboard online (shape from repo, from ZMK, or grid fallback); bundled layouts:
  Lily58, Corne, Sofle, Avalanche, roBa.
- Trainer: words (PT/EN), numbers and symbols, code; error map. No accented letters; combos,
  macros and tap-dance are not in the character map.
- AI coach: optional, BYOK on the user's OpenRouter account. Key encrypted with AWS KMS, never
  returned to the browser. KeebHub sells nothing and charges nothing.
- Stack: no npm dependencies, Node ≥ 20, vanilla JS UI in `web/`, Cloudflare Pages Functions
  in `functions/`. Local UI is Portuguese only; online is PT and EN.
- Terminology: layer, behavior, hold-tap, combo, conditional layer, profile, build repo,
  "Send to build" / "Enviar pro build", system layout.

## Brand Commitments

- Name: **KeebHub**. Logo at `assets/keebhub-logo-512.png`, favicon `web/favicon.svg`.
- Hobby project: free, open source, no accounts of its own. Copy must not imply a company,
  paid tier or hosted compilation.
- Tupinikeebs is an **independent recommendation**, no business tie. Do not present it as a
  partner or sponsor.
- Author link: okadasystems.com.br in the footer.

## Evidence on Hand

- Screenshots: `assets/screenshot-editor.png`, `assets/screenshot-trainer.png`,
  `assets/social-preview.png`.
- Sample keymaps for the bundled layouts; user guide at `web/docs.html` / `web/docs.en.html`.
- No testimonials, user counts, benchmarks or press exist. Do not invent them.

## Product Principles

1. The user's repository and file are the truth; KeebHub never hides or reformats what it did
   not change.
2. Show before writing: every save or build is preceded by a diff the user can read.
3. Newcomer first, never at the expense of the expert's speed or control.
4. Least privilege and least storage: one repository, keys encrypted, data in the browser or
   the user's GitHub.
5. Bilingual by default; Portuguese is not a translation afterthought.

## Accessibility & Inclusion

Keyboard-first audience: every action should be reachable by keyboard with visible focus.
Key-family colours (modifier, hold-tap, layer, function) and diff colours must not be the only
carrier of meaning. No formal standard has been set.

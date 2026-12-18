<p align="center"><img src="assets/keebhub-logo-512.png" alt="" width="96" /></p>

# KeebHub

A visual keymap editor for [ZMK](https://zmk.dev) keyboards, with builds on your own GitHub and a
typing trainer that follows your keymap. Live at **[keebhub.dev](https://keebhub.dev/en/)**; it also
runs on your machine.

> **English** · [Português](README.pt-BR.md)

[![The editor showing a Lily58 keymap](assets/screenshot-editor.png)](https://keebhub.dev/en/editor)

**[Try it without signing in](https://keebhub.dev/en/editor)**: the editor and the trainer open with
a sample keymap.

KeebHub is a hobby project: free, open source, with no accounts of its own. The only thing stored
on the server is the optional AI coach key, encrypted; everything else stays in your browser or in
your GitHub repository.

## What it does

- **Visual editor.** Keys, layers, hold-taps, macros, combos, conditional layers and encoders, on
  your keyboard's own shape. Visual and text diff before saving. The `.keymap` file is the single
  source of truth and only the part you changed is rewritten.
- **Builds on your GitHub.** The editor opens a pull request on your `zmk-config` repository,
  follows GitHub Actions and offers the firmware for download. KeebHub compiles nothing.
- **Any ZMK keyboard.** The shape is derived from your repository or from ZMK itself, with a plain
  grid as a last resort. Bundled layouts: **Lily58, Corne, Sofle, Avalanche and roBa**.
- **Share by link.** A link carries the keymap inside it. Nothing is stored on the site.
- **Keymap image and cheatsheet.** Every layer in one SVG or PNG, drawn in your browser, ready to
  post; or on a light background, to print or save as PDF.
- **Trainer on your keymap.** Shows the key to press, the layer to hold and when Shift is needed.
  Modes: words (Portuguese or English), numbers and symbols, code. An error map colours the keys
  you miss most.
- **AI coach (optional).** Analyses your mistakes with a model from your own OpenRouter account.
- **Agent editing (local mode).** An agent such as Claude Code edits the same `.keymap`; see
  [`AGENTS.md`](AGENTS.md).

There is a user guide at [keebhub.dev/en/docs](https://keebhub.dev/en/docs). The site is available
in English and Portuguese.

No keyboard yet and you are in Brazil? [Tupinikeebs](https://tupinikeebs.com/) builds ergonomic
split keyboards to order (more at [keebhub.dev/en/docs#buy](https://keebhub.dev/en/docs#buy)).

## Two ways to use it

| | Online ([keebhub.dev](https://keebhub.dev/en/)) | Local (`npm start`) |
|---|---|---|
| Where the keymap lives | Draft in your browser | File on disk |
| Build repository | GitHub API, after sign-in | Local clone + `git`/`gh` |
| Sign-in | GitHub App (only the repository you choose) | None |
| Keyboards | Any ZMK keyboard | Those with a layout in `src/layout/` |
| Share by link | Yes | No |
| Keymap image (SVG/PNG) | Yes | Yes |
| Cheatsheet/PDF | Yes | Yes |
| Agent editing | No | Yes |
| AI coach (optional) | OpenRouter account or pasted key, after sign-in | `OPENROUTER_API_KEY` |
| Interface language | English and Portuguese | Portuguese |

### Online

1. Open [keebhub.dev](https://keebhub.dev/en/) and click **Sign in with GitHub**. Without signing
   in, the editor opens with a sample keymap.
2. Install the app on your `zmk-config` repository **only**.
3. In the Editor, pick the repository in the profile selector, edit, and click **Send to build**.

No `zmk-config` yet? Follow the [ZMK User Setup](https://zmk.dev/docs/user-setup). The repository
needs the keymap at `config/<keyboard>.keymap`.

### Local

Requirements: **Node ≥ 20**. No npm dependencies.

```sh
git clone https://github.com/Okaada/keebhub
cd keebhub
cp config.example.json config.json
npm start                # http://127.0.0.1:5173
```

On first start the `example` profile (Lily58) is loaded from `keymaps/lily58.example.keymap`.

Optional:

- [uv](https://docs.astral.sh/uv/) for the cheatsheet (`uvx keymap-drawer`) and `rsvg-convert`
  (package `librsvg`) for the PDF.
- `git` and an authenticated [`gh`](https://cli.github.com), to send to the build repository.
- `OPENROUTER_API_KEY` in the environment, for the AI coach.

Your real files (`config.json`, `profiles/*.json`, `keymaps/*.keymap`) are ignored by git; only
the `*.example.*` files are versioned.

## Editor

- **Layer tabs** switch layers; double-click renames (`display-name`).
- **Layers**: create, duplicate, move and delete at any position. `&mo`/`&lt`, combos,
  conditional layers and layer `#define`s are renumbered together.
- **Click a key** to open the panel with behaviors and parameters.
- **Colours**: plain key, modifier, hold-tap, layer and firmware function.
- **Behaviors**: edit and create hold-tap, mod-morph, macro and others.
- **Combos** and **conditional layers** (tri-layer), in their own panel.
- **Encoders**: one button per encoder when the keymap has `sensor-bindings`.
- **Firmware functions**: Bluetooth, output, mouse, RGB, backlight, power. The required
  `#include` is added for you.
- **System layout**: legends for `US` or `ABNT2` (Brazilian).
- **Preview**: what Save will write, on the board (green = added, yellow = changed, red =
  removed) or as text.
- **Tester**: press the physical keys to check the mapping.
- **Import / Export** the `.keymap` as a file.
- **Image**: every layer in one picture, to download as SVG or PNG.
- **Cheatsheet**: the same picture on a light background, to print or save as PDF. In local mode
  it is drawn by `keymap-drawer` instead.
- **Send to build**: shows the diff against the repository, creates branch + commit + pull
  request, and follows the build until the firmware is ready.
- **Pull from build**: brings back the repository version after the merge.

Online only: **Share** copies a link with the keymap inside it.

Local mode only: **Reload** (re-reads the file after an agent edit) and **+ Profile**.

## Trainer

![The trainer highlighting the next key on the keyboard](assets/screenshot-trainer.png)

`/trainer` uses the keymap of the profile active in the Editor. The text only uses characters
your keymap can type. Hits and misses per key stay in your browser. `Esc` or `Tab` draws a new
text; `Enter` repeats at the end of a round.

**System layout** (`US` or `ABNT2`, also in the Editor): a ZMK keycode names a physical key and
the operating system decides the character; with `ABNT2`, `SEMI` is `ç` and `FSLH` is `;`. The
**error map** colours the keyboard by each key's error rate, across all rounds.

Limits: no accented letters (they need a dead key plus a letter); dead keys are left out of
drills; combos, macros and tap-dance are not part of the character map; the map shows trainer
errors, not real-world usage.

### AI coach

Entirely optional: everything else works without it. It is BYOK (bring your own key) on **your**
[OpenRouter](https://openrouter.ai) account; KeebHub sells no credits and charges nothing. Three
ways:

1. **Connect with OpenRouter**: one click; OpenRouter creates a key just for KeebHub, with a
   spend limit and expiry you confirm.
2. **Paste a key** `sk-or-…`.
3. **Local**: `OPENROUTER_API_KEY=sk-or-… npm start`. The key never leaves your machine.

Options 1 and 2 need a GitHub sign-in. The key is encrypted by AWS KMS and only the ciphertext is
stored, tied to your GitHub account; it is opened only to make a coach call and never returns to
the browser. **Disconnect** deletes it. The site operator could technically open a stored key, so
keep the spend limit low or use option 3. Full walkthrough at
[keebhub.dev/en/docs#coach](https://keebhub.dev/en/docs#coach).

Only the keymap and the error counters are sent; the panel shows the exact content before
sending. Details in [`docs/seguranca.md`](docs/seguranca.md) (in Portuguese).

## Profiles (local mode)

A profile (`profiles/<name>.json`) describes one keyboard:

```json
{
  "name": "lily58",
  "keyboard": "lily58",
  "layout": "src/layout/lily58.layout.json",
  "keymapPath": "keymaps/lily58.keymap",
  "buildRepo": { "path": "../zmk-config", "keymapDest": "config/lily58.keymap",
                 "baseBranch": "main", "remote": "origin" }
}
```

`config.json` is the global config: `{ "activeProfile": "<name>", "port": 5173 }`. `buildRepo`
is optional: without it the editor, behaviors, tester and cheatsheet work; only sending to the
build does not.

> The `board` in the build repository's `build.yaml` must match your ZMK version. With HWMv2 in
> Zephyr 4.1, `nice_nano_v2` became `nice_nano//zmk`. Pinning ZMK in `config/west.yml` avoids
> breakage.

## Bundling a keyboard

Online, any ZMK keyboard already works. Bundling a layout makes it available in local mode and
as a sample for visitors who are not signed in.

The layout (`src/layout/<keyboard>.layout.json`) holds the key positions **in the exact order of
the `bindings`**, plus `keyCount`, `rows` and `viewBox`. Generate it with `keymap-drawer`:

```sh
# a keyboard keymap-drawer already knows
uvx --from keymap-drawer python scripts/gen-layout.py corne --zmk corne
# or from the shield's physical layout (devicetree)
uvx --from keymap-drawer python scripts/gen-layout.py avalanche --dts path/to/avalanche.dtsi --source "where it came from"
```

In local mode, point a profile at it. For the online samples, add the name to `LAYOUTS`
(`web/online.js`) and create `keymaps/<keyboard>.example.keymap`.

## Development

```sh
npm start            # local mode
npm test             # node --test
npm run build:web    # builds dist/ (static site)
npx wrangler pages dev dist   # site + Functions at http://localhost:8788
```

To try it against a copy of a keymap: `ZMK_KEYMAP_PATH=/tmp/x.keymap npm start`.

## Documentation

The technical documents are in Portuguese.

- [`docs/arquitetura.md`](docs/arquitetura.md): modules, data flow, local vs. online mode.
- [`docs/deploy.md`](docs/deploy.md): Cloudflare Pages, GitHub App, domain, caching.
- [`docs/seguranca.md`](docs/seguranca.md): tokens, keys, proxy, CSP, what leaves the browser.
- [`AGENTS.md`](AGENTS.md): rules for editing the `.keymap` with an agent.
- [`CONTRIBUTING.md`](CONTRIBUTING.md): conventions and pull requests.
- `openspec/`: specifications of the local editor.

### Languages

Portuguese is the source. The home page and the guide have one file per language
(`web/home.en.html`, `web/docs.en.html`). The editor and the trainer are translated at runtime
by `web/i18n.js`, from the dictionary in `web/en.js`: a new string in the app shows up in
Portuguese under `/en/` until it gets an entry there.

## License

MIT. See [`LICENSE`](LICENSE).

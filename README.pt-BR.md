<p align="center"><img src="assets/keebhub-logo-512.png" alt="" width="96" /></p>

# KeebHub

Editor visual de keymaps [ZMK](https://zmk.dev), com build pelo seu próprio GitHub e treino de
digitação no seu keymap. No ar em **[keebhub.dev](https://keebhub.dev)**; também roda na sua máquina.

> [English](README.md) · **Português**

[![O editor mostrando um keymap de Lily58](assets/screenshot-editor.png)](https://keebhub.dev/editor)

**[Experimente sem login](https://keebhub.dev/editor)**: o editor e o treino abrem com um keymap de
exemplo.

O KeebHub é um projeto de hobby: gratuito, de código aberto e sem contas próprias. A única coisa
guardada no servidor é a chave do coach com IA, opcional e cifrada; o resto fica no seu navegador
ou no seu repositório do GitHub.

## O que faz

- **Editor visual.** Layers, hold-tap, macros e behaviors no desenho do teclado. Diff visual e
  textual antes de salvar. O `.keymap` é a fonte única da verdade e só o trecho alterado é reescrito.
- **Build no seu GitHub.** O editor abre um PR no seu repositório `zmk-config`, acompanha o
  GitHub Actions e oferece o firmware para baixar. O KeebHub não compila nada.
- **Treino no seu keymap.** Mostra a tecla a apertar, a layer a segurar e quando precisa de Shift.
  Modos: palavras (PT/EN), números e símbolos, código.
- **Coach com IA (opcional).** Analisa seus erros com um modelo da sua conta no OpenRouter.
- **Edição por agente (modo local).** Um agente como o Claude Code edita o mesmo `.keymap`; veja
  [`AGENTS.md`](AGENTS.md).

Para quem ainda não tem teclado, a referência no Brasil é a [Tupinikeebs](https://tupinikeebs.com/)
(detalhes em [keebhub.dev/docs#buy](https://keebhub.dev/docs#buy)).

O site tem versão em inglês em [keebhub.dev/en](https://keebhub.dev/en/) e um guia de uso em
[keebhub.dev/docs](https://keebhub.dev/docs). Online, qualquer teclado ZMK funciona: o desenho é derivado do repositório do usuário ou do ZMK (`src/layout/derive.js`), com uma grade como último recurso. Layouts empacotados: **Lily58, Corne, Sofle, Avalanche e roBa**. Para empacotar outro, veja [Adicionar um teclado](#adicionar-um-teclado).

## Dois jeitos de usar

| | Online ([keebhub.dev](https://keebhub.dev)) | Local (`npm start`) |
|---|---|---|
| Onde o keymap fica | Rascunho no navegador | Arquivo em disco |
| Repo de build | API do GitHub, via login | Clone local + `git`/`gh` |
| Login | GitHub App (só o repo que você escolher) | Não tem |
| Teclados | Qualquer teclado ZMK | Os que têm layout em `src/layout/` |
| Compartilhar por link | Sim | Não |
| Cheatsheet/PDF | Não | Sim |
| Edição por agente | Não | Sim |
| Coach com IA (opcional) | Conta do OpenRouter ou chave colada, depois do login | `OPENROUTER_API_KEY` |

### Online

1. Abra [keebhub.dev](https://keebhub.dev) e clique **Entrar com GitHub**. Sem login, o editor
   abre com um keymap de exemplo.
2. Instale o app **só** no seu repositório `zmk-config`.
3. No Editor, escolha o repositório no seletor de perfil, edite e clique **Enviar pro build**.

Ainda não tem um `zmk-config`? Siga o [ZMK User Setup](https://zmk.dev/docs/user-setup). O
repositório precisa ter o keymap em `config/<teclado>.keymap`.

### Local

Requisitos: **Node ≥ 20**. Sem dependências npm.

```sh
git clone https://github.com/Okaada/keebhub
cd keebhub
cp config.example.json config.json
npm start                # http://127.0.0.1:5173
```

No primeiro boot o perfil `example` (Lily58) é carregado a partir de
`keymaps/lily58.example.keymap`.

Opcionais:

- [uv](https://docs.astral.sh/uv/) para o cheatsheet (`uvx keymap-drawer`) e `rsvg-convert`
  (pacote `librsvg`) para o PDF.
- `git` e [`gh`](https://cli.github.com) autenticado, para enviar ao repo de build.
- `OPENROUTER_API_KEY` no ambiente, para o coach com IA.

Seus arquivos reais (`config.json`, `profiles/*.json`, `keymaps/*.keymap`) são ignorados pelo git;
só os `*.example.*` são versionados.

## Editor

- **Abas de layer** trocam a layer; duplo-clique renomeia (`display-name`).
- **Clique numa tecla** abre o painel com behaviors e parâmetros.
- **Cores**: tecla comum, modificador, hold-tap, layer e função de firmware.
- **Behaviors**: editar e criar hold-tap, mod-morph, macro e outros.
- **Pré-visualizar**: o que o Salvar vai gravar, no teclado (verde = adicionada, amarelo =
  alterada, vermelho = removida) ou em texto.
- **Tester**: aperte as teclas físicas para conferir o mapeamento.
- **Enviar pro build**: mostra o diff contra o repositório, cria branch + commit + PR e acompanha
  o build até o firmware.
- **Puxar do build**: traz de volta a versão do repositório depois do merge.
- **Layers**: criar, duplicar, mover e apagar em qualquer posição; `&mo`/`&lt`, combos, layers
  condicionais e `#define` de layer são renumerados juntos.
- **Combos** e **layers condicionais** (tri-layer), num painel próprio.
- **Encoders**: um botão por encoder quando o keymap tem `sensor-bindings`.
- **Funções do firmware**: Bluetooth, saída, mouse, RGB, backlight, energia; o `#include`
  necessário entra sozinho.
- **Importar / Exportar** o `.keymap` como arquivo.
- **Layout do sistema**: legendas em `US` ou `ABNT2`.

Só online: **Compartilhar** copia um link com o keymap dentro (nada é guardado no site).

Só no modo local: **Recarregar** (relê o arquivo após uma edição do agente), **Cheatsheet** e
**+ Perfil**.

## Treino

![O treino destacando a próxima tecla no teclado](assets/screenshot-trainer.png)

`/trainer` usa o keymap do perfil ativo no Editor. O texto só usa caracteres que o seu keymap
consegue digitar. Acertos e erros por tecla ficam no seu navegador. `Esc` ou `Tab` sorteia outro
texto; `Enter` repete ao fim da rodada.

**Layout do sistema** (`US` ou `ABNT2`, também no Editor): o keycode do ZMK aponta uma tecla
física e o sistema decide o caractere; com `ABNT2`, `SEMI` é `ç` e `FSLH` é `;`. **Mapa de erros**
pinta o teclado pela taxa de erro de cada tecla, somando todas as rodadas.

Limites: sem letras acentuadas (pedem tecla morta + letra); teclas mortas ficam fora dos
exercícios; combos, macros e tap-dance não entram no mapa de caracteres; o mapa é de erros do
treino, não de uso real.

### Coach com IA

Totalmente opcional: todo o resto funciona sem ele. É BYOK (traga a sua chave) na **sua** conta do
[OpenRouter](https://openrouter.ai); o KeebHub não vende créditos nem cobra nada. Três caminhos:

1. **Conectar com OpenRouter**: um clique; o OpenRouter cria uma chave só para o KeebHub, com
   teto de gasto e validade que você confirma.
2. **Colar uma chave** `sk-or-…`.
3. **Local**: `OPENROUTER_API_KEY=sk-or-… npm start`. A chave não sai da sua máquina.

Os caminhos 1 e 2 pedem login com o GitHub. A chave é cifrada pelo AWS KMS e só o texto cifrado é
guardado, ligado à sua conta do GitHub; ela é aberta apenas para fazer uma chamada do coach e
nunca volta ao navegador. **Desconectar** apaga. Quem opera o site poderia, tecnicamente, abrir
uma chave guardada: mantenha o teto baixo ou use o caminho 3. Passo a passo em
[keebhub.dev/docs#coach](https://keebhub.dev/docs#coach).

São enviados apenas o keymap e os contadores de erro; o painel mostra o conteúdo exato antes do
envio. Detalhes em [`docs/seguranca.md`](docs/seguranca.md).

## Perfis (modo local)

Um perfil (`profiles/<nome>.json`) descreve um teclado:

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

`config.json` é o config global: `{ "activeProfile": "<nome>", "port": 5173 }`. `buildRepo` é
opcional: sem ele, editor, behaviors, tester e cheatsheet funcionam; só o envio ao build não.

> O `board` no `build.yaml` do repo de build precisa casar com a versão do ZMK. No HWMv2 do
> Zephyr 4.1, `nice_nano_v2` virou `nice_nano//zmk`. Fixar o ZMK em `config/west.yml` evita quebras.

## Adicionar um teclado

O layout (`src/layout/<teclado>.layout.json`) traz as posições das teclas **na ordem exata dos
`bindings`**, mais `keyCount`, `rows` e `viewBox`. Gere com o `keymap-drawer`:

```sh
# teclado que o keymap-drawer já conhece
uvx --from keymap-drawer python scripts/gen-layout.py corne --zmk corne
# ou a partir do physical layout (devicetree) do shield
uvx --from keymap-drawer python scripts/gen-layout.py avalanche --dts caminho/avalanche.dtsi --source "de onde veio"
```

No modo local, aponte um perfil para ele. No modo online, inclua o nome em `LAYOUTS`
(`web/online.js`) e crie `keymaps/<teclado>.example.keymap` (o exemplo do modo demo).

## Desenvolvimento

```sh
npm start            # modo local
npm test             # node --test
npm run build:web    # gera dist/ (site estático)
npx wrangler pages dev dist   # site + Functions em http://localhost:8788
```

Para testar contra uma cópia do keymap: `ZMK_KEYMAP_PATH=/tmp/x.keymap npm start`.

## Documentação

- [`docs/arquitetura.md`](docs/arquitetura.md): módulos, fluxo de dados, modo local × online.
- [`docs/deploy.md`](docs/deploy.md): Cloudflare Pages, GitHub App, domínio, cache.
- [`docs/seguranca.md`](docs/seguranca.md): tokens, chaves, proxy, CSP, o que sai do navegador.
- [`AGENTS.md`](AGENTS.md): regras para editar o `.keymap` por agente.
- [`CONTRIBUTING.md`](CONTRIBUTING.md): convenções e pull requests.
- `openspec/`: especificações do editor local.

### Idiomas

O português é a fonte. Home e docs têm um arquivo por idioma (`web/home.en.html`,
`web/docs.en.html`). Editor e treino são traduzidos em tempo de execução por `web/i18n.js`, a
partir do dicionário `web/en.js`: um texto novo no app aparece em português em `/en/` até ganhar
uma entrada lá.

## Licença

MIT. Veja [`LICENSE`](LICENSE).

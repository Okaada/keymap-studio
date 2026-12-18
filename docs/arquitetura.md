# Arquitetura

O KeebHub tem um núcleo de lógica pura, sem IO, e duas "cascas" que o usam: o servidor local e o
site estático. As duas expõem as mesmas rotas `/api/*`, então a interface (`web/app.js`) é uma só.

```
                 ┌───────────────── web/ (interface) ─────────────────┐
                 │ app.js · trainer.js · ai.js · legend.js · charmap.js │
                 └───────────────┬────────────────────┬───────────────┘
                     fetch /api/*│                    │online.api()
                 ┌───────────────▼──────┐   ┌─────────▼────────────────┐
   modo local    │ src/server.js (Node) │   │ web/online.js (browser)  │   modo online
                 │ arquivo em disco     │   │ rascunho no localStorage │
                 │ git + gh             │   │ /api/gh → API do GitHub  │
                 └───────────────┬──────┘   └─────────┬────────────────┘
                                 └─────────┬──────────┘
                                 ┌─────────▼─────────┐
                                 │ src/keymap/ (puro)│
                                 └───────────────────┘
```

## Como a interface escolhe o modo

`app.js` e `trainer.js` fazem `import("./online.js")`. O servidor local **não** serve esse
arquivo (a lista em `STATIC`, em `src/server.js`, o deixa de fora de propósito): o import falha e a
interface usa `fetch` contra o servidor. No site, o arquivo existe e as rotas rodam no navegador.

## Núcleo: `src/keymap/`

| Arquivo | Papel |
|---|---|
| `parser.js` | `.keymap` → modelo (layers, bindings, encoders, behaviors, combos, layers condicionais), guardando offsets |
| `serializer.js` | modelo → `.keymap`, reescrevendo só o que mudou (round-trip por offset) |
| `validate.js` | teclas por layer, aridade, encoders, combos, layers condicionais, limite de 32 layers |
| `catalog.js`, `behaviorTypes.js` | catálogo de behaviors e seus tipos de parâmetro |
| `apply.js` | aplica o payload da interface no modelo |
| `session.js` | sessão de edição: payload para a UI, salvar, pré-visualizar, exportar, conferir um importado, comparar dois textos |
| `reorder.js` | move/apaga layers no texto e renumera toda referência por índice (bindings, macros, combos, layers condicionais, `#define`) |
| `share.js` | keymap ↔ código do link compartilhado (deflate + base64url), com limites de tamanho |
| `diff.js` | diff unificado em JS puro |
| `visualDiff.js` | diff estruturado (teclas adicionadas/alteradas/removidas) |
| `cheatsheet.js` | só Node: `keymap-drawer` + `rsvg-convert` |

Invariante: serializar sem editar devolve o arquivo byte a byte idêntico (há teste).

O que o serializer escreve além dos `bindings`: nós de layer inteiros (criar/apagar no fim),
`sensor-bindings`, propriedades de behaviors, e os nós-lista `combos` e `conditional_layers`
(um parser/serializer genérico: só a propriedade alterada é reescrita; o nó é criado antes do
`keymap` se não existir). Ao usar pela primeira vez um behavior que precisa de header
(`catalog.js`, campo `include`), o `#include` é acrescentado.

## Layouts: `src/layout/`

`*.layout.json` são os layouts empacotados. `derive.js` monta, no mesmo formato, o layout de
qualquer outro teclado a partir de um info.json do QMK, de um `zmk,physical-layout` em devicetree
ou, sem nada disso, de uma grade com as linhas do keymap. `web/online.js` (`deriveLayout`) decide
a ordem das fontes e guarda o resultado no `localStorage`.

## Interface: `web/`

| Arquivo | Papel |
|---|---|
| `home.html` | página inicial estática, sem JavaScript; o teclado de vitrine é gerado no build |
| `index.html` + `app.js` | editor |
| `trainer.html` + `trainer.js` | treino |
| `ai.js` | painel do coach com IA |
| `legend.js` | rótulo e cor de cada tecla; HTML do teclado fluido (home e treino) |
| `charmap.js` | caractere → tecla do keymap (layer, posição, Shift), por layout do sistema (US, ABNT2); mapa de erros por tecla |
| `words.js` | textos de treino |
| `online.js` | backend do modo online: implementa `/api/*` no navegador |
| `style.css`, `_headers` | estilos; CSP e cabeçalhos do site |

## Servidor do site: `functions/` (Cloudflare Pages Functions)

| Rota | Papel |
|---|---|
| `api/auth/login`, `callback`, `logout` | login com GitHub App; token em cookie `HttpOnly` |
| `api/gh/[[path]]` | proxy para `api.github.com`, restrito a `user` e `repos/*` |
| `api/ai/[action]` | coach: OAuth PKCE do OpenRouter, chave colada, repasse do chat; chave cifrada pelo AWS KMS no D1 (`migrations/`) |
| `api/_middleware.js` | `nosniff` e CSP de negação total em toda resposta de `/api/*` |

`src/ai/openrouter.js` é compartilhado pela Function e pelo servidor local. `src/ai/kms.js` é o
cliente do AWS KMS (SigV4 com Web Crypto, sem SDK), usado só pela Function.

## Fluxo: editar e enviar ao build (online)

1. `online.js` lê `config/<teclado>.keymap` do repositório pela API do GitHub e abre uma sessão.
2. Salvar valida e grava o texto no `localStorage` (rascunho por repositório).
3. **Enviar pro build** compara rascunho × repositório, cria um branch a partir do branch padrão,
   grava o arquivo, abre o PR e passa a consultar o Actions.
4. Build concluído: lista os artefatos; o link de download passa pelo proxy, que devolve o
   redirecionamento assinado do GitHub.

No modo local o passo 1 lê do disco, o 2 grava no disco, e o 3 usa `git` e `gh` no clone do
repositório de build (`src/sync/`).

## Build do site

`npm run build:web` roda dois scripts:

- `scripts/build-web.mjs` copia scripts, estilos e dados para `dist/a/<hash>/`, onde `<hash>`
  é calculado do conteúdo, e reescreve as referências nas páginas. Esses arquivos podem ficar em
  cache para sempre; um deploy novo muda o hash.
- `scripts/render-home.mjs` desenha o teclado de vitrine dentro de `dist/index.html`.

## Testes

`npm test` (`node --test`): parser, serializer, validação, perfis, diffs, mapa de caracteres,
allowlist do proxy e validação do pedido ao modelo. Mudanças visuais se conferem no navegador.

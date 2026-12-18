# Segurança e privacidade

O KeebHub não tem banco de dados e não guarda dados de usuário no servidor. Este documento diz
onde cada segredo fica e o que sai do navegador.

## Resumo

| Dado | Onde fica | Quem lê |
|---|---|---|
| Token do GitHub | cookie `__Host-ks_token` (`HttpOnly`, `Secure`, `SameSite=Lax`, 8 h) | só `functions/api/gh` |
| Chave do OpenRouter | cookie `__Secure-ks_ai` (`HttpOnly`, `Secure`, `Path=/api/ai`, 30 dias) | só `functions/api/ai` |
| Rascunho do keymap | `localStorage` do navegador | a página |
| Estatísticas de treino | `localStorage` do navegador | a página |
| Client secret do GitHub App | variável secreta do Cloudflare Pages | só `functions/api/auth` |

O JavaScript da página nunca lê o token nem a chave. As Functions não gravam nem registram nenhum
dos dois.

## Login com GitHub

- GitHub App, não OAuth App: o usuário escolhe os repositórios; o KeebHub não enxerga os outros.
- Permissões: Contents e Pull requests (escrita), Actions (leitura).
- O `state` do OAuth é aleatório, vai num cookie `__Host-` `HttpOnly` e é comparado no retorno.
- A sessão dura 8 horas. Não há refresh token: depois disso, entra-se de novo. O rascunho não se perde.

## Proxy `/api/gh`

- Destino fixo: `api.github.com`.
- Só passam `user`, `user/installations…` e `repos/<dono>/<repo>/…`. A checagem é feita sobre o
  caminho **já normalizado**, então `..` codificado (`%2e%2e`) não escapa; separadores codificados
  (`%2f`, `%5c`) são recusados.
- Toda requisição que não é `GET` exige `Origin` igual à origem do site.
- O parâmetro `callback` é removido (sem JSONP).
- A resposta repassa só `content-type` e `location`.

## Coach com IA

Três caminhos para a chave, em ordem de quanto o usuário precisa confiar no site:

1. **Modo local**: `OPENROUTER_API_KEY` no ambiente. A chave não passa pelo navegador nem pelo site.
2. **Conectar com OpenRouter** (OAuth PKCE): o usuário autoriza no OpenRouter, que cria uma chave
   dedicada. O KeebHub sugere teto de US$ 5 e validade de 30 dias; o usuário ajusta e pode revogar
   no painel do OpenRouter. Não há segredo de aplicação no servidor.
3. **Chave colada**: enviada uma vez por `POST` e trocada pelo cookie.

Nos caminhos 2 e 3 a chave **transita** pelo servidor a cada chamada. A recomendação é usar uma
chave só para o KeebHub, com teto de gasto baixo: se vazar, o prejuízo é o teto.

O que é enviado ao modelo: nome do teclado, bindings de cada layer, até 25 caracteres com seus
contadores de acerto/erro e posição, e a lista de caracteres digitáveis. O painel mostra o JSON
exato em "O que será enviado". Nenhum dado pessoal.

Limites do repasse (`src/ai/openrouter.js`): só modelo e mensagens `system`/`user`, no máximo 4
mensagens de 40 000 caracteres. A resposta do modelo é tratada como dado não confiável: entra na
página apenas como texto, e o treino sugerido é filtrado para caracteres que o keymap digita.

## Conteúdo de terceiros

- **Importar** e **link compartilhado** trazem um `.keymap` escrito por outra pessoa. Os dois
  passam pela mesma conferência (`checkImport`): limite de tamanho, precisa parsear e ter o número
  de teclas do teclado. O texto só vira HTML depois de escape.
- O link compartilhado carrega o keymap no fragmento da URL (`#s=`), que o navegador não envia ao
  servidor: nada é guardado no site. O código tem limite de tamanho antes e depois de
  descomprimir. Um layout que venha no link é refeito só com os números das teclas
  (`sanitizeLayout`); qualquer outro campo é descartado.
- Abrir um link não escreve no `localStorage` nem no GitHub: as edições ficam no
  `sessionStorage` da aba. **Usar no meu repositório** só cria um rascunho local, e pergunta antes
  de substituir um rascunho existente.
- Para desenhar um teclado sem layout empacotado, o navegador lê pelo proxy arquivos do
  repositório do usuário e do repositório público `zmkfirmware/zmk`. Deles só saem números de
  posição das teclas.

## Navegador

- CSP das páginas: `default-src 'none'; script-src 'self'; connect-src 'self'; form-action 'none';
  base-uri 'none'; frame-ancestors 'none'` (`style-src` permite inline por causa do
  posicionamento das teclas). Sem scripts de terceiros.
- Respostas de `/api/*`: `nosniff` e CSP de negação total.
- Conteúdo vindo de `.keymap` ou da API do GitHub passa por escape antes de ir para o HTML.

## Modo local

O servidor escuta só em `127.0.0.1`. As rotas do coach recusam `POST` vindo de outra origem, para
que um site aberto no navegador não gaste a sua chave.

## Limites conhecidos

- Ninguém de fora consegue provar que o código no ar é o do repositório. Quem não quiser confiar
  no site tem o modo local.
- Um XSS no domínio não leria o token nem a chave, mas poderia usar os proxies enquanto a aba
  estiver aberta. A CSP é a defesa contra isso.
- `GET /api/gh/...` não exige `Origin`; a API do GitHub não tem efeito colateral em `GET` e a
  resposta não é legível de outra origem.

## Relatar um problema

Abra uma issue em <https://github.com/Okaada/keebhub/issues>. Para algo sensível, use o
relato privado de vulnerabilidade do GitHub (aba *Security* do repositório), se estiver habilitado.

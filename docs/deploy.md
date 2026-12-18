# Deploy

O site roda no **Cloudflare Pages** (arquivos estáticos + Functions). O único estado no servidor
é a tabela de chaves do coach (D1), cifradas pelo AWS KMS; sem ela o resto do site funciona igual.

## 1. GitHub App

GitHub → Settings → Developer settings → **GitHub Apps** → New (não *OAuth Apps*).

- **Callback URL**: `https://<domínio>/api/auth/callback`
- **Repository permissions**: Contents (read/write), Pull requests (read/write), Actions (read)
- Webhook: desativado
- **Setup URL**: `https://<domínio>/editor`, com "Redirect on update" marcado: depois de instalar, o
  usuário volta direto para o editor
- Gere um **client secret**

Cada usuário instala o app apenas no repositório `zmk-config` dele; o KeebHub só enxerga os
repositórios instalados.

## 2. Projeto no Cloudflare Pages

```sh
npx wrangler login
npx wrangler pages project create keebhub --production-branch main
```

No painel do projeto → Settings → Variables and Secrets (Production):

| Variável | Valor |
|---|---|
| `GITHUB_CLIENT_ID` | Client ID do GitHub App (começa com `Iv`) |
| `GITHUB_CLIENT_SECRET` | client secret (tipo *Secret*) |
| `GITHUB_APP_SLUG` | o nome do app na URL `github.com/apps/<slug>`; usado pelo botão "Instalar no GitHub" |

O coach com IA é opcional também para quem publica: sem a seção 2b ele responde 503 no site e
segue funcionando no modo local.

## 2b. Cofre de chaves do coach (AWS KMS + D1)

Cada usuário traz a própria chave do OpenRouter; o site a guarda cifrada.

**AWS** (custo: US$ 1/mês pela chave; 20 000 requisições/mês grátis):

```sh
aws kms create-key --description "KeebHub: chaves do coach" --region us-east-1   # anote KeyId e Arn
aws iam create-user --user-name keebhub-coach
aws iam put-user-policy --user-name keebhub-coach --policy-name kms-coach --policy-document '{
  "Version": "2012-10-17",
  "Statement": [{ "Effect": "Allow", "Action": ["kms:Encrypt", "kms:Decrypt"], "Resource": "<Arn da chave>" }]
}'
aws iam create-access-key --user-name keebhub-coach                              # anote os dois valores
```

O usuário IAM só cifra e abre com essa chave: não cria, não apaga nem lê outra coisa.

**Cloudflare**:

```sh
npx wrangler d1 create keebhub
npx wrangler d1 execute keebhub --remote --file migrations/0001_ai_keys.sql
```

No painel do projeto → Settings → Bindings → adicione **D1 database** com nome `DB` apontando para
`keebhub`. Em Variables and Secrets:

| Variável | Valor |
|---|---|
| `AWS_REGION` | região da chave, ex.: `us-east-1` |
| `KMS_KEY_ID` | KeyId (ou Arn) da chave do KMS |
| `AWS_ACCESS_KEY_ID` | access key do usuário `keebhub-coach` (tipo *Secret*) |
| `AWS_SECRET_ACCESS_KEY` | secret access key (tipo *Secret*) |

Trocar a chave do KMS deixa ilegíveis as chaves já guardadas: os usuários conectam de novo.

## 3. Publicar

```sh
npm run build:web
npx wrangler pages deploy dist --project-name keebhub --branch main
```

Rode a partir da raiz do repositório: o `wrangler` empacota a pasta `functions/` junto.
Variáveis novas só valem depois de um novo deploy.

Alternativa: ligar o projeto ao repositório (integração Git) com build command
`npm run build:web` e output `dist`.

## 4. Domínio

Painel do projeto → Custom domains → adicione o domínio. Com a zona na mesma conta, o Cloudflare
cria o registro DNS. Atualize o Callback URL do GitHub App se o domínio mudar.

## Cache

- Páginas HTML: sempre revalidadas.
- Tudo em `/a/<hash>/`: `Cache-Control: public, max-age=31536000, immutable` (regra em
  `dist/_headers`, gerada pelo build).

O hash existe porque a zona pode aplicar um *Browser Cache TTL* próprio a `.js`/`.css`: sem ele, um
deploy podia servir página nova com script antigo por horas. Depois de publicar, a troca das
páginas pode levar até cerca de um minuto para propagar.

## Desenvolvimento local do site

```sh
printf 'GITHUB_CLIENT_ID=...\nGITHUB_CLIENT_SECRET=...\n' > .dev.vars   # ignorado pelo git
npm run build:web
npx wrangler pages dev dist      # http://localhost:8788

# com o coach: variáveis da AWS no .dev.vars e um D1 local
npx wrangler d1 execute keebhub --local --file migrations/0001_ai_keys.sql
npx wrangler pages dev dist --d1 DB=keebhub
```

Para o login funcionar em `localhost`, use um GitHub App de desenvolvimento com o callback
`http://localhost:8788/api/auth/callback`.

## Conferir depois do deploy

```sh
B=https://<domínio>
curl -s -o /dev/null -w '%{http_code}\n' $B/ $B/editor $B/trainer        # 200 200 200
curl -s -o /dev/null -w '%{http_code}\n' $B/api/gh/user                   # 401 (sem sessão)
curl -s -o /dev/null -w '%{redirect_url}\n' $B/api/auth/login             # github.com/login/oauth/authorize?client_id=Iv…
curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'origin: https://evil.example' $B/api/ai/chat   # 403
```

`curl` não substitui abrir as páginas no navegador: ele não pega CSS ou script bloqueado por CSP.

## Integração Git: atenção às configurações de build

Se o projeto Pages estiver ligado ao repositório, **todo push na `main` dispara um deploy**. Ele só
funciona com:

- Build command: `npm run build:web`
- Build output directory: `dist`

Sem isso o Cloudflare publica a raiz do repositório: `/` responde 404 e o site sai do ar. Sintoma:
`curl -s https://<domínio>/editor | grep -c '/a/'` devolve `0`. Para recuperar na hora, rode o
deploy manual da seção 3; para corrigir de vez, ajuste os dois campos em Settings → Builds.

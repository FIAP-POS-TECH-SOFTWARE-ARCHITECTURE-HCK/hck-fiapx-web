# hck-fiapx-web

Página web do FIAP X (Nuxt).

## Como funciona

Nuxt 4 em SSR. O navegador conversa só com o servidor Nuxt (e com o S3, no envio do vídeo):

- as rotas `/bff/*` (em `server/routes/bff`) fazem login no auth e guardam o JWT no cookie `fiapx_sessao` (`httpOnly`, `sameSite=lax`, `secure` em produção, 1 h). O token nunca chega ao JavaScript da página;
- as demais chamadas são repassadas para o auth e o video por dentro do cluster, com `Authorization: Bearer`, `x-correlation-id` (recebido ou gerado) e `X-Forwarded-For`;
- status e corpo de erro dos serviços voltam sem mudança (formato `{ statusCode, codigo, mensagem, correlacaoId }`). Um 401 do serviço apaga o cookie.

| Rota                             | Serviço                                                |
| -------------------------------- | ------------------------------------------------------ |
| `POST /bff/auth/entrar`          | `POST /api/auth/login` (responde 204 e grava o cookie) |
| `POST /bff/auth/cadastro`        | `POST /api/auth/cadastro`                              |
| `POST /bff/auth/sair`            | apaga o cookie                                         |
| `GET` / `DELETE /bff/auth/me`    | `/api/auth/me` (o `DELETE` também apaga o cookie)      |
| `GET` / `POST /bff/videos`       | `/api/videos`                                          |
| `GET` / `DELETE /bff/videos/:id` | `/api/videos/:id`                                      |
| `GET /bff/videos/:id/download`   | `/api/videos/:id/download`                             |
| `GET /health`                    | —                                                      |

## Configuração

| Variável                           | Padrão                  | Descrição                                                           |
| ---------------------------------- | ----------------------- | ------------------------------------------------------------------- |
| `NUXT_AUTH_URL`                    | `http://localhost:3001` | Auth por dentro do cluster                                          |
| `NUXT_VIDEO_URL`                   | `http://localhost:3002` | Video por dentro do cluster                                         |
| `NUXT_PUBLIC_TAMANHO_MAXIMO_BYTES` | `524288000`             | Limite mostrado e validado no navegador (o servidor valida de novo) |
| `PORT`                             | `3000`                  | Porta HTTP                                                          |

## Rodando local

```bash
npm ci
npm run dev        # http://localhost:3000, com auth e video rodando em 3001 e 3002
```

## Testes

```bash
npm run lint:check   # ESLint e checagem de tipos
npm test             # servidor (BFF) e componentes
npm run test:cov     # com cobertura (mínimo de 80%)
```

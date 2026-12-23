# hck-fiapx-web

## O que é

Página web do FIAP X (Nuxt).

Telas de cadastro, login, "Meus vídeos" (envio de vários arquivos com progresso, status atualizado a cada 5 s, download do zip e exclusão) e conta. Responsabilidade, entradas, saídas e decisões locais em [docs/arquitetura.md](docs/arquitetura.md).

### Como funciona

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

## Como rodar localmente

> Primeira vez no projeto? O [guia de execução](https://github.com/FIAP-POS-TECH-SOFTWARE-ARCHITECTURE-HCK/hck-fiapx-infra-db/blob/main/docs/guia-de-execucao.md) mostra o passo a passo do zero: clonar os repositórios, rodar
> tudo localmente e subir numa conta do AWS Academy.

**Só a web**, apontando para auth e video rodando em 3001 e 3002 (cada um sobe com o próprio `docker-compose.dev.yml`; veja o README deles):

```bash
npm ci
npm run dev        # http://localhost:3000, com auth e video rodando em 3001 e 3002
```

**O sistema inteiro** (Postgres, Redis, MiniStack, Mailpit, os 4 serviços e a web) sobe com `scripts/ambiente-e2e.sh`, descrito abaixo em [Teste e2e](#teste-e2e).

### Teste e2e

Roda o fluxo completo no navegador (cadastro, envio de 3 arquivos, status, download do zip, e-mail de falha, exclusão e saída) com os 4 serviços e a web rodando juntos. Requer Node 22, Docker e ffmpeg, e os repositórios dos serviços clonados ao lado deste (`../hck-fiapx-*`).

```bash
npm run e2e:fixtures            # gera os vídeos de teste em e2e/fixtures (não versionados)
npx playwright install chromium
npm run e2e:ambiente            # Postgres, Redis, MiniStack, Mailpit, os 4 serviços e a web
npm run e2e
npm run e2e:ambiente -- --parar
```

Os logs de cada serviço ficam em `.e2e/logs`. Para Postgres ou Redis em outra porta, use `E2E_PORTA_POSTGRES` e `E2E_PORTA_REDIS`; para serviços em outras pastas, `AUTH_DIR`, `VIDEO_DIR`, `PROCESSOR_DIR` e `NOTIFICATION_DIR`.

No GitHub, o workflow `E2E` roda esse fluxo a cada push na `develop`, com a `develop` de cada serviço. Ele não é check obrigatório.

## Testes e cobertura

```bash
npm run lint:check   # ESLint e checagem de tipos
npm test             # servidor (BFF) e componentes
npm run test:cov     # com cobertura (mínimo de 80%)
```

A cobertura mínima é de 80% (linhas e branches). `npm run sonar:scan` roda a análise no SonarQube e o quality gate "Cobertura 80", com o mesmo script do CI (SonarQube em `SONAR_HOST_URL`, padrão `http://localhost:9000`).

![Análise no SonarQube](docs/evidencias/sonar.png)

## CI/CD

- **CI** (`.github/workflows/ci.yml`, workflow comum da organização) em todo PR: `lint` (ESLint e tipos), `testes` (Vitest com cobertura), `qualidade` (SonarQube), `build` da imagem e `seguranca` (`npm audit` e Trivy). O workflow `E2E` roda o fluxo completo em push na `develop`.

Os manifestos ficam em `k8s/` (2 a 4 réplicas, Ingress em `/`, auth e video pelos Services do cluster). O workflow `CD` publica em homolog a cada push na `develop` e em prod a cada push na `main`.

## Configuração

| Variável                           | Padrão                  | Descrição                                                           |
| ---------------------------------- | ----------------------- | ------------------------------------------------------------------- |
| `NUXT_AUTH_URL`                    | `http://localhost:3001` | Auth por dentro do cluster                                          |
| `NUXT_VIDEO_URL`                   | `http://localhost:3002` | Video por dentro do cluster                                         |
| `NUXT_HSTS`                        | `false`                 | Envia `Strict-Transport-Security` (ligado no k8s, atrás de HTTPS)   |
| `NUXT_CSP_CONEXOES`                | bucket S3 em us-east-1  | Origens do envio direto ao S3 na CSP (`connect-src`)                |
| `NUXT_PUBLIC_TAMANHO_MAXIMO_BYTES` | `524288000`             | Limite mostrado e validado no navegador (o servidor valida de novo) |
| `PORT`                             | `3000`                  | Porta HTTP                                                          |

## Links

- [Arquitetura da web](docs/arquitetura.md)
- [Visão geral da arquitetura do FIAP X](https://github.com/FIAP-POS-TECH-SOFTWARE-ARCHITECTURE-HCK/hck-fiapx-video-service/blob/main/docs/arquitetura/visao-geral.md)
- Organização: [FIAP-POS-TECH-SOFTWARE-ARCHITECTURE-HCK](https://github.com/FIAP-POS-TECH-SOFTWARE-ARCHITECTURE-HCK)

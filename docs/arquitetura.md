# Arquitetura do hck-fiapx-web

Parte do FIAP X. A visão do sistema inteiro (containers, fluxos, ADRs) está na [visão geral da arquitetura](https://github.com/FIAP-POS-TECH-SOFTWARE-ARCHITECTURE-HCK/hck-fiapx-video-service/blob/main/docs/arquitetura/visao-geral.md).

## Responsabilidade

A interface do usuário: cadastro, login, envio de vários vídeos com progresso por arquivo, lista com o status de cada um, download do zip, exclusão de vídeo e de conta. Também é o BFF que guarda a sessão e conversa com as APIs.

## Entradas

| Origem | O quê |
| --- | --- |
| Navegador (rota `$default` do gateway) | páginas (`/entrar`, `/cadastro`, `/videos`, `/conta`) e rotas de servidor `/bff/*` |

## Saídas

| Destino | O quê |
| --- | --- |
| auth e video, pelos Services do cluster | chamadas com `Authorization: Bearer`, `x-correlation-id` e `X-Forwarded-For` |
| S3 (do navegador) | o vídeo, pelo POST pré-assinado devolvido pelo video-service; o zip, pelo GET pré-assinado |

## Decisões locais

- **Token só no servidor:** o login grava o JWT no cookie `fiapx_sessao` (`httpOnly`, `sameSite=lax`, `secure` em produção, 1 h); o JavaScript da página nunca vê o token. Um 401 das APIs apaga o cookie.
- **Erros repassados sem mudança** (`{ statusCode, codigo, mensagem, correlacaoId }`), e a página traduz os códigos em mensagens.
- **Polling de 5 s** na lista enquanto há vídeo em estado não final; a listagem sai do cache Redis do video-service.
- **Validação no navegador** de extensão e tamanho antes de registrar (o servidor valida de novo).
- **CSP** com o bucket do S3 em `connect-src`, HSTS atrás de HTTPS e cabeçalhos de segurança.

ADRs relacionadas: [0014 Nuxt SSR no EKS](https://github.com/FIAP-POS-TECH-SOFTWARE-ARCHITECTURE-HCK/hck-fiapx-video-service/blob/main/docs/arquitetura/adr/0014-nuxt-ssr-no-eks.md), [0004 upload direto no S3](https://github.com/FIAP-POS-TECH-SOFTWARE-ARCHITECTURE-HCK/hck-fiapx-video-service/blob/main/docs/arquitetura/adr/0004-upload-direto-no-s3.md).

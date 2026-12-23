#!/usr/bin/env bash
# Sobe o FIAP X inteiro na máquina para o teste e2e: dependências (Postgres, Redis, MiniStack, Mailpit),
# recursos AWS locais, os 4 serviços e a web (build de produção).
# Uso: npm run e2e:ambiente            (sobe tudo e espera ficar pronto)
#      npm run e2e:ambiente -- --parar  (para os processos iniciados)
# Os serviços são lidos de pastas irmãs (../hck-fiapx-*). Para usar outras, defina AUTH_DIR, VIDEO_DIR,
# PROCESSOR_DIR e NOTIFICATION_DIR. Requer Node 22, Docker e ffmpeg (processor).
# Postgres e Redis em outras portas: E2E_PORTA_POSTGRES e E2E_PORTA_REDIS (padrão 5432 e 6379).
set -euo pipefail
export MSYS_NO_PATHCONV=1

WEB_DIR="$(cd "$(dirname "$0")/.." && pwd)"
# No Git Bash do Windows, caminho no formato C:/... para Docker e Node entenderem.
if command -v cygpath >/dev/null 2>&1; then WEB_DIR="$(cygpath -m "$WEB_DIR")"; fi
BASE="$(dirname "$WEB_DIR")"
AUTH_DIR="${AUTH_DIR:-$BASE/hck-fiapx-auth-service}"
VIDEO_DIR="${VIDEO_DIR:-$BASE/hck-fiapx-video-service}"
PROCESSOR_DIR="${PROCESSOR_DIR:-$BASE/hck-fiapx-processor}"
NOTIFICATION_DIR="${NOTIFICATION_DIR:-$BASE/hck-fiapx-notification-service}"
ESTADO="$WEB_DIR/.e2e"
mkdir -p "$ESTADO/logs"

log() { echo "[e2e] $*"; }
falhar() {
	echo "[e2e] ERRO: $*" >&2
	exit 1
}

# Encerra os processos de uma rodada anterior (pids guardados e quem escuta nas portas 3000 a 3004).
parar_processos() {
	for arquivo in "$ESTADO"/*.pid; do
		[ -e "$arquivo" ] || continue
		pid="$(cat "$arquivo")"
		kill "$pid" 2>/dev/null || true
		rm -f "$arquivo"
	done
	# No Git Bash do Windows o pid guardado é do bash, não do node: encerra quem escuta nas portas.
	if command -v taskkill >/dev/null 2>&1; then
		for porta in 3000 3001 3002 3003 3004; do
			netstat -ano | awk -v p=":$porta" '$2 ~ p"$" && $4 == "LISTENING" { print $5 }' | sort -u |
				while read -r winpid; do taskkill /F /PID "$winpid" >/dev/null 2>&1 || true; done
		done
	fi
}

parar() {
	parar_processos
	docker compose -f "$WEB_DIR/scripts/docker-compose.e2e.yml" down >/dev/null 2>&1 || true
	log "processos e dependências parados"
}

if [ "${1:-}" = "--parar" ]; then
	parar
	exit 0
fi

for pasta in "$AUTH_DIR" "$VIDEO_DIR" "$PROCESSOR_DIR" "$NOTIFICATION_DIR"; do
	[ -f "$pasta/package.json" ] || falhar "serviço não encontrado em $pasta"
done
command -v ffmpeg >/dev/null || falhar "ffmpeg não encontrado (o processor precisa dele)"

# Uma rodada anterior que falhou no meio deixa serviços rodando: eles seguram as portas e, no Windows,
# os arquivos do Prisma que o build regenera.
parar_processos

esperar_http() {
	local url="$1" nome="$2" limite=$((SECONDS + ${3:-120}))
	# Redirecionamento do shell: com MSYS_NO_PATHCONV=1, o curl do Git Bash não acha o -o /dev/null.
	until curl -fsS "$url" >/dev/null; do
		[ "$SECONDS" -lt "$limite" ] || falhar "$nome não respondeu em $url (veja $ESTADO/logs)"
		sleep 2
	done
	log "$nome pronto"
}

# 1) Dependências e recursos AWS locais
log "subindo Postgres, Redis, MiniStack e Mailpit"
docker compose -f "$WEB_DIR/scripts/docker-compose.e2e.yml" up -d --wait
esperar_http http://localhost:4566/_ministack/health MiniStack
WEB_ORIGEM=http://localhost:3000 MINISTACK_CONTAINER=hck-fiapx-e2e-ministack-1 bash "$VIDEO_DIR/scripts/aws-local.sh" >"$ESTADO/logs/aws-local.log"

# 2) Configuração comum
export AWS_ENDPOINT_URL=http://localhost:4566 AWS_REGION=us-east-1 AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test
export LOG_LEVEL=info
CONTA=000000000000
PG="postgresql://fiapx:fiapx@localhost:${E2E_PORTA_POSTGRES:-5432}"
REDIS="redis://localhost:${E2E_PORTA_REDIS:-6379}"
FILAS="http://localhost:4566/$CONTA"
TOPICO_EVENTOS="arn:aws:sns:us-east-1:$CONTA:hck-fiapx-eventos-local"
[ -f "$ESTADO/jwt.pem" ] || node -e "process.stdout.write(require('crypto').generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({type:'pkcs8',format:'pem'}))" >"$ESTADO/jwt.pem"

preparar() {
	local pasta="$1" nome="$2"
	log "build de $nome"
	(cd "$pasta" && { [ -d node_modules ] || npm ci --no-audit --no-fund >"$ESTADO/logs/$nome-install.log" 2>&1; } &&
		{ [ ! -f prisma/schema.prisma ] || npx prisma generate >"$ESTADO/logs/$nome-prisma.log" 2>&1; } &&
		npm run build >"$ESTADO/logs/$nome-build.log" 2>&1) ||
		falhar "build de $nome falhou (veja $ESTADO/logs/$nome-build.log)"
}

iniciar() {
	local pasta="$1" nome="$2"
	shift 2
	[ ! -e "$ESTADO/$nome.pid" ] || kill "$(cat "$ESTADO/$nome.pid")" 2>/dev/null || true
	(cd "$pasta" && env NODE_ENV=production "$@" node dist/main.js >"$ESTADO/logs/$nome.log" 2>&1 &
		echo $! >"$ESTADO/$nome.pid")
}

# 3) Serviços
preparar "$AUTH_DIR" auth
(cd "$AUTH_DIR" && DATABASE_URL=$PG/fiapx_auth_local npx prisma migrate deploy >"$ESTADO/logs/auth-migrate.log" 2>&1) ||
	falhar "migrations do auth falharam"
iniciar "$AUTH_DIR" auth PORT=3001 \
	DATABASE_URL=$PG/fiapx_auth_local \
	JWT_PRIVATE_KEY="$(cat "$ESTADO/jwt.pem")" \
	JWT_ISSUER=http://localhost:3001/api/auth \
	SNS_TOPICO_EVENTOS_ARN="$TOPICO_EVENTOS" OUTBOX_INTERVALO_MS=1000
esperar_http http://localhost:3001/health auth

preparar "$VIDEO_DIR" video
(cd "$VIDEO_DIR" && DATABASE_URL=$PG/fiapx_video_local npx prisma migrate deploy >"$ESTADO/logs/video-migrate.log" 2>&1) ||
	falhar "migrations do video falharam"
iniciar "$VIDEO_DIR" video PORT=3002 \
	DATABASE_URL=$PG/fiapx_video_local \
	REDIS_URL="$REDIS" \
	JWT_ISSUER=http://localhost:3001/api/auth \
	JWKS_URL=http://localhost:3001/api/auth/.well-known/jwks.json \
	S3_BUCKET_VIDEOS="hck-fiapx-videos-local-$CONTA" \
	SNS_TOPICO_EVENTOS_ARN="$TOPICO_EVENTOS" \
	SQS_UPLOAD_EVENTOS_URL="$FILAS/hck-fiapx-upload-eventos-local" \
	SQS_VIDEO_EVENTOS_URL="$FILAS/hck-fiapx-video-eventos-local" \
	SQS_PROCESSAMENTO_DLQ_URL="$FILAS/hck-fiapx-processamento-local-dlq" \
	WEB_ORIGEM=http://localhost:3000 OUTBOX_INTERVALO_MS=1000 \
	TAMANHO_MAXIMO_BYTES=524288000 PRAZO_UPLOAD_MINUTOS=60
esperar_http http://localhost:3002/health video

preparar "$PROCESSOR_DIR" processor
iniciar "$PROCESSOR_DIR" processor PORT=3003 \
	SQS_PROCESSAMENTO_URL="$FILAS/hck-fiapx-processamento-local" \
	SNS_TOPICO_EVENTOS_ARN="$TOPICO_EVENTOS" \
	DIRETORIO_TRABALHO="$ESTADO/trabalho" DURACAO_MAXIMA_SEGUNDOS=1800
esperar_http http://localhost:3003/health processor

preparar "$NOTIFICATION_DIR" notification
iniciar "$NOTIFICATION_DIR" notification PORT=3004 \
	SQS_NOTIFICACAO_URL="$FILAS/hck-fiapx-notificacao-local" \
	DYNAMODB_TABELA_NOTIFICACOES=hck-fiapx-notificacoes-local \
	WEB_URL=http://localhost:3000 SMTP_HOST=localhost SMTP_PORT=1025 NOTIFICAR_SUCESSO=true
esperar_http http://localhost:3004/health notification

# 4) Web (build de produção, como no container)
log "build da web"
(cd "$WEB_DIR" && { [ -d node_modules ] || npm ci --no-audit --no-fund >"$ESTADO/logs/web-install.log" 2>&1; } &&
	npm run build >"$ESTADO/logs/web-build.log" 2>&1) || falhar "build da web falhou (veja $ESTADO/logs/web-build.log)"
[ ! -e "$ESTADO/web.pid" ] || kill "$(cat "$ESTADO/web.pid")" 2>/dev/null || true
(cd "$WEB_DIR" && NUXT_AUTH_URL=http://localhost:3001 NUXT_VIDEO_URL=http://localhost:3002 NUXT_CSP_CONEXOES=http://localhost:4566 PORT=3000 HOST=127.0.0.1 NODE_ENV=production \
	node .output/server/index.mjs >"$ESTADO/logs/web.log" 2>&1 &
	echo $! >"$ESTADO/web.pid")
esperar_http http://localhost:3000/health web

log "tudo no ar: web em http://localhost:3000, e-mails em http://localhost:8025"

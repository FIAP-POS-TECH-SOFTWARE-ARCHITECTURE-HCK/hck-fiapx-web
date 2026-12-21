# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY nuxt.config.ts tsconfig.json ./
COPY app ./app
COPY server ./server
COPY public ./public
RUN npx nuxt prepare && npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
# Só o node roda na imagem final: atualiza os pacotes do Alpine e remove npm, yarn e corepack,
# que trazem dependências próprias com vulnerabilidades e não são usados em execução.
RUN apk upgrade --no-cache && \
	rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-* \
		/usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/yarn /usr/local/bin/yarnpkg /usr/local/bin/corepack
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --chown=node:node --from=build /app/.output ./.output
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- "http://127.0.0.1:${PORT:-3000}/health" || exit 1
CMD ["node", ".output/server/index.mjs"]

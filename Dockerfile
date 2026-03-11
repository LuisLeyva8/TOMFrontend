# ════════════════════════════════════════════════════════════════════════════
#  ServiCore Frontend — Dockerfile (multi-stage, production-ready)
#  Base images: node:20-alpine (build) → nginx:stable-alpine (serve)
# ════════════════════════════════════════════════════════════════════════════

# ─── Etapa 1: Dependencias ──────────────────────────────────────────────────
FROM node:20-alpine AS deps
WORKDIR /app

# Copiar solo los archivos de dependencias para aprovechar la caché de Docker
COPY package.json package-lock.json ./

# Instalar con ci para reproducibilidad exacta (usa package-lock.json)
RUN npm ci --prefer-offline --no-audit --no-fund

# ─── Etapa 2: Build Angular ─────────────────────────────────────────────────
FROM node:20-alpine AS build-stage
WORKDIR /app

# Reusar node_modules de la etapa anterior (sin volver a descargar)
COPY --from=deps /app/node_modules ./node_modules

# Copiar el código fuente
COPY . .

# Build de producción de Angular
RUN npm run build -- --configuration=production

# ─── Etapa 3: Servidor Nginx ─────────────────────────────────────────────────
FROM nginx:stable-alpine AS production

# Metadatos de la imagen
LABEL maintainer="ServiCore Team"
LABEL description="ServiCore Frontend — Angular SPA served by Nginx"
LABEL version="1.0"

# Copiar el build de Angular (solo los archivos compilados, ~pocos MB)
COPY --from=build-stage /app/dist/pos-frontend/browser /usr/share/nginx/html

# Copiar configuración de Nginx
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copiar script de entrypoint (genera env-config.js en runtime)
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

# Puerto expuesto por el contenedor
EXPOSE 80

# Healthcheck para monitoreo del contenedor
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:80/ || exit 1

# El entrypoint inyecta las variables de entorno antes de arrancar Nginx
ENTRYPOINT ["/docker-entrypoint.sh"]

#!/bin/sh
# ─── docker-entrypoint.sh ───────────────────────────────────────────────────
# Genera /usr/share/nginx/html/assets/env-config.js con la URL del AI service.
#
# ARQUITECTURA:
#   - Las llamadas a /api/* y /sanctum/* se resuelven mediante proxy INTERNO
#     de nginx → backend:80 (sin pasar por internet, sin CORS)
#   - Solo el AI service (puerto 8001) necesita una URL externa configurable
# ────────────────────────────────────────────────────────────────────────────

set -e

# backendUrl vacío = mismo origen (nginx hace proxy a /api/* internamente)
BACKEND_URL=""
AI_URL="${AI_URL:-http://localhost:8001}"

mkdir -p /usr/share/nginx/html/assets

cat > /usr/share/nginx/html/assets/env-config.js <<EOF
// Generado automáticamente por docker-entrypoint.sh — NO EDITAR
window.__env = {
  backendUrl: "${BACKEND_URL}",
  aiUrl: "${AI_URL}"
};
EOF

echo "[ServiCore] env-config.js generado:"
echo "  backendUrl = (mismo origen — nginx proxy)"
echo "  aiUrl      = ${AI_URL}"

exec nginx -g "daemon off;"

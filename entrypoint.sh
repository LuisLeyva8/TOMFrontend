#!/bin/sh
set -e

# Asegurar que el directorio de assets existe
mkdir -p /usr/share/nginx/html/assets

# Recreate env.js
ENV_FILE="/usr/share/nginx/html/assets/env.js"
echo "(function(window) {" > "$ENV_FILE"
echo "  window.__env = window.__env || {};" >> "$ENV_FILE"

# API configs
[ -n "$API_URL" ] && echo "  window.__env.apiUrl = '$API_URL';" >> "$ENV_FILE"
[ -n "$API_AI" ] && echo "  window.__env.apiAi = '$API_AI';" >> "$ENV_FILE"

# Features
[ -n "$FEATURES_AI_INVENTORY" ] && echo "  window.__env.featuresAiInventory = $FEATURES_AI_INVENTORY;" >> "$ENV_FILE"
[ -n "$FEATURES_AI_MENU" ] && echo "  window.__env.featuresAiMenu = $FEATURES_AI_MENU;" >> "$ENV_FILE"
[ -n "$FEATURES_AI_WASTE" ] && echo "  window.__env.featuresAiWaste = $FEATURES_AI_WASTE;" >> "$ENV_FILE"

# Business
[ -n "$BUSINESS_NAME" ] && echo "  window.__env.businessName = '$BUSINESS_NAME';" >> "$ENV_FILE"
[ -n "$BUSINESS_TYPE" ] && echo "  window.__env.businessType = '$BUSINESS_TYPE';" >> "$ENV_FILE"
[ -n "$BUSINESS_LOCATION" ] && echo "  window.__env.businessLocation = '$BUSINESS_LOCATION';" >> "$ENV_FILE"
[ -n "$BUSINESS_CUISINE" ] && echo "  window.__env.businessCuisine = '$BUSINESS_CUISINE';" >> "$ENV_FILE"

# Session Timeouts
[ -n "$ADMIN_INACTIVITY_MINUTES" ] && echo "  window.__env.adminInactivityMinutes = $ADMIN_INACTIVITY_MINUTES;" >> "$ENV_FILE"
[ -n "$TOKEN_REFRESH_INTERVAL_MS" ] && echo "  window.__env.tokenRefreshIntervalMs = $TOKEN_REFRESH_INTERVAL_MS;" >> "$ENV_FILE"

echo "})(this);" >> "$ENV_FILE"

# Substituir el puerto en la configuración de Nginx para Railway
export PORT=${PORT:-80}
echo "Configurando Nginx para escuchar en el puerto: $PORT"
envsubst '${PORT}' < /etc/nginx/conf.d/default.conf > /etc/nginx/conf.d/default.conf.tmp && mv /etc/nginx/conf.d/default.conf.tmp /etc/nginx/conf.d/default.conf

# Verificar que el archivo se generó correctamente
echo "Contenido de la configuración de Nginx (servidor):"
grep "listen" /etc/nginx/conf.d/default.conf

# Start Nginx
exec "$@"

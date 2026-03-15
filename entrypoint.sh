#!/bin/sh
# Recreate env.js
rm -rf /usr/share/nginx/html/assets/env.js
touch /usr/share/nginx/html/assets/env.js

# Add assignment 
echo "(function(window) {" >> /usr/share/nginx/html/assets/env.js
echo "  window.__env = window.__env || {};" >> /usr/share/nginx/html/assets/env.js

# API configs
[ -n "$API_URL" ] && echo "  window.__env.apiUrl = '$API_URL';" >> /usr/share/nginx/html/assets/env.js
[ -n "$API_AI" ] && echo "  window.__env.apiAi = '$API_AI';" >> /usr/share/nginx/html/assets/env.js

# Features
[ -n "$FEATURES_AI_INVENTORY" ] && echo "  window.__env.featuresAiInventory = $FEATURES_AI_INVENTORY;" >> /usr/share/nginx/html/assets/env.js
[ -n "$FEATURES_AI_MENU" ] && echo "  window.__env.featuresAiMenu = $FEATURES_AI_MENU;" >> /usr/share/nginx/html/assets/env.js
[ -n "$FEATURES_AI_WASTE" ] && echo "  window.__env.featuresAiWaste = $FEATURES_AI_WASTE;" >> /usr/share/nginx/html/assets/env.js

# Business
[ -n "$BUSINESS_NAME" ] && echo "  window.__env.businessName = '$BUSINESS_NAME';" >> /usr/share/nginx/html/assets/env.js
[ -n "$BUSINESS_TYPE" ] && echo "  window.__env.businessType = '$BUSINESS_TYPE';" >> /usr/share/nginx/html/assets/env.js
[ -n "$BUSINESS_LOCATION" ] && echo "  window.__env.businessLocation = '$BUSINESS_LOCATION';" >> /usr/share/nginx/html/assets/env.js
[ -n "$BUSINESS_CUISINE" ] && echo "  window.__env.businessCuisine = '$BUSINESS_CUISINE';" >> /usr/share/nginx/html/assets/env.js

# Session Timeouts
[ -n "$ADMIN_INACTIVITY_MINUTES" ] && echo "  window.__env.adminInactivityMinutes = $ADMIN_INACTIVITY_MINUTES;" >> /usr/share/nginx/html/assets/env.js
[ -n "$TOKEN_REFRESH_INTERVAL_MS" ] && echo "  window.__env.tokenRefreshIntervalMs = $TOKEN_REFRESH_INTERVAL_MS;" >> /usr/share/nginx/html/assets/env.js

echo "})(this);" >> /usr/share/nginx/html/assets/env.js

# Start Nginx
exec "$@"

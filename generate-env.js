const fs = require('fs');
const path = require('path');

const env = process.env;

const content = `(function (window) {
    window.__env = window.__env || {};
    window.__env.apiUrl = '${env.API_URL || 'http://localhost:8000'}';
    window.__env.apiAi = '${env.API_AI || 'http://localhost:8001'}';
    window.__env.featuresAiInventory = ${env.FEATURES_AI_INVENTORY ?? true};
    window.__env.featuresAiMenu = ${env.FEATURES_AI_MENU ?? true};
    window.__env.featuresAiWaste = ${env.FEATURES_AI_WASTE ?? true};
    window.__env.businessName = '${env.BUSINESS_NAME || 'Mi Restaurante'}';
    window.__env.businessType = '${env.BUSINESS_TYPE || 'restaurante'}';
    window.__env.businessLocation = '${env.BUSINESS_LOCATION || 'México'}';
    window.__env.businessCuisine = '${env.BUSINESS_CUISINE || 'variada'}';
    window.__env.adminInactivityMinutes = ${env.ADMIN_INACTIVITY_MINUTES || 5};
    window.__env.tokenRefreshIntervalMs = ${env.TOKEN_REFRESH_INTERVAL_MS || 60000};
})(this);
`;

const outputPath = path.join(__dirname, 'src', 'assets', 'env.js');
fs.writeFileSync(outputPath, content);
console.log('env.js generado con variables de entorno del sistema');

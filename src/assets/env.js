(function (window) {
    window.__env = window.__env || {};

    window.__env.apiUrl = 'http://localhost:8000';
    window.__env.apiAi = 'http://localhost:8000';

    window.__env.featuresAiInventory = true;
    window.__env.featuresAiMenu = true;
    window.__env.featuresAiWaste = true;

    window.__env.businessName = 'Mi Restaurante';
    window.__env.businessType = 'restaurante';
    window.__env.businessLocation = 'México';
    window.__env.businessCuisine = 'variada';

    window.__env.adminInactivityMinutes = 5;
    window.__env.tokenRefreshIntervalMs = 60000;
})(this);

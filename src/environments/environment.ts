export const environment = {
    production: false,
    apiUrl: window.__env?.apiUrl || 'http://localhost:8000',           // API principal PHP/Laravel
    api: {
        main: '',         // Alias explícito de la API principal
        ai: window.__env?.apiAi || 'http://localhost:8001'          // Microservicio de IA (Python)
    },
    features: {
        ai_inventory: window.__env?.featuresAiInventory !== undefined ? window.__env.featuresAiInventory : true,
        ai_menu: window.__env?.featuresAiMenu !== undefined ? window.__env.featuresAiMenu : true,
        ai_waste: window.__env?.featuresAiWaste !== undefined ? window.__env.featuresAiWaste : true
    },
    // ► Configura estos datos según tu negocio
    business: {
        name: window.__env?.businessName || 'Mi Restaurante',
        type: window.__env?.businessType || 'restaurante',
        location: window.__env?.businessLocation || 'México',
        cuisine: window.__env?.businessCuisine || 'variada'
    },
    sessionTimeouts: {
        adminInactivityMinutes: window.__env?.adminInactivityMinutes || 5,
        tokenRefreshIntervalMs: window.__env?.tokenRefreshIntervalMs || 60000
    },
    theme: {
        brandBlue: '#1e293b',
        brandOrange: '#f97316',
        brandEmerald: '#10b981',
        brandRed: '#ef4444'
    }
};

export const environment = {
    // ► BACKEND — URL del túnel Cloudflare activo (ver APP_URL en ServiCore-Laravel/.env)
    apiUrl: 'http://localhost:8000',
    api: {
        main: '',
        // ► AI SERVICE — URL del túnel Cloudflare activo (ver AI_SERVICE_URL en ServiCore-Laravel/.env)
        ai: 'http://localhost:8001'
    },
    features: {
        ai_inventory: false,    // IA que recomienda platillos segun los eventos
        ai_menu: false,        // IA que recomienda pitch a los meseros
        ai_waste: false       // IA que recomienda que platillos preparar segun el inventario
    },
    // ► Configura estos datos según tu negocio
    business: {
        name: 'Mi Restaurante',
        type: 'restaurante',
        location: 'México',
        cuisine: 'variada'
    },
    sessionTimeouts: {
        adminInactivityMinutes: 5,
        tokenRefreshIntervalMs: 60000
    },
    theme: {
        brandBlue: '#1e293b',
        brandOrange: '#f97316',
        brandEmerald: '#10b981',
        brandRed: '#ef4444'
    }
};

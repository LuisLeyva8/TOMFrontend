export const environment = {
    production: false,
    apiUrl: 'https://spoken-creating-incentive-experiences.trycloudflare.com',           // API principal PHP/Laravel (sin cambios)
    api: {
        main: '',         // Alias explícito de la API principal
        ai: 'http://localhost:8001'          // Microservicio de IA (Python)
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

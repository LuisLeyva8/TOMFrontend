// ─── Configuración de runtime (Docker) ─────────────────────────────────────
// En Docker, las URLs se inyectan en window.__env por docker-entrypoint.sh
// En desarrollo local (ng serve), se usan los valores fallback de abajo.
declare global {
    interface Window {
        __env?: {
            backendUrl?: string;
            aiUrl?: string;
        };
    }
}

// URLs por defecto para desarrollo local con ng serve
const DEFAULT_BACKEND_URL = 'http://localhost:8000';
const DEFAULT_AI_URL = 'http://localhost:8001';

// Lee desde window.__env si existe (modo Docker), sino usa los valores por defecto
// backendUrl vacío ("") = mismo origen, nginx hace proxy /api/* → backend internamente
const envBackend = (typeof window !== 'undefined' && window.__env !== undefined)
    ? (window.__env.backendUrl ?? DEFAULT_BACKEND_URL)
    : DEFAULT_BACKEND_URL;
const envAi = (typeof window !== 'undefined' && window.__env?.aiUrl) || DEFAULT_AI_URL;

const backendUrl = envBackend;  // puede ser "" para relativo, o una URL absoluta
const aiUrl = envAi;

export const environment = {
    production: false,
    apiUrl: backendUrl,
    api: {
        main: backendUrl,
        ai: aiUrl
    },
    features: {
        ai_inventory: true,
        ai_menu: true,
        ai_waste: true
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

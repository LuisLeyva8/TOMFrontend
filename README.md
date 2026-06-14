# TOMFrontend — Frontend Angular

## Descripción

La interfaz web principal del sistema POS de restaurante, construida con **Angular 21** y **TailwindCSS**. Dashboard moderno y responsivo diseñado para cuatro roles:

- **Administrador**: Gestión completa del sistema, usuarios, inventario, reportes y editor visual de planta (Floor Plan).
- **Cajero**: Procesamiento de pagos, cierre de caja y visor de planta del restaurante.
- **Cocinero**: Vista de cocina con órdenes en tiempo real (pantalla KDS).
- **Mesero**: Toma de órdenes en mesa, gestión de pedidos y solicitudes de clientes.

## Arquitectura del Sistema

```
App Móvil (React Native)
    │ WebView
    ▼
Frontend Angular (:4200)
    │                        │
    │ REST /api/*            │ REST /api/ai/*
    │ WebSocket /ws          │
    ▼                        ▼
TOMBackend FastAPI (:8000)  Microservicio IA (:8001)
         │
         ▼
      MariaDB
```

## Requisitos

| Herramienta | Versión |
|---|---|
| Node.js | 20+ |
| npm | 10+ |
| Angular CLI | 21+ |

---

## Variables de Entorno (Configuración)

Angular utiliza los archivos en `src/environments/` para configurar las URLs de los servicios externos:

| Archivo | Uso |
|---|---|
| `src/environments/environment.ts` | Producción y entorno por defecto |
| `src/environments/environment.development.ts` | Desarrollo local |

### Cómo configurar las URLs

Edita el archivo según tu entorno:

**`src/environments/environment.ts`** (por defecto / producción):
```typescript
export const environment = {
    production: false,   // cambiar a true en producción
    apiUrl: 'http://localhost:8000',        // URL del TOMBackend FastAPI
    api: {
        main: 'http://localhost:8000',      // TOMBackend FastAPI
        ai:   'http://localhost:8001'       // Microservicio IA Python
    },
    // ... resto de configuración de negocio
};
```

### Variables según el escenario

| Escenario | `api.main` | `api.ai` |
|---|---|---|
| Desarrollo Local | `http://localhost:8000` | `http://localhost:8001` |
| Emulador Android | `http://10.0.2.2:8000` | `http://10.0.2.2:8001` |
| Túnel Cloudflare | `https://xxxx.trycloudflare.com` | `https://yyyy.trycloudflare.com` |
| Producción | `https://api.tudominio.com` | `https://ai.tudominio.com` |

> **Nota**: Angular no usa archivos `.env` como Node.js. Todas las configuraciones de entorno van en `src/environments/`.

---

## Configuración para Desarrollo Local

### 1. Instalar dependencias
```bash
npm install
```

### 2. Verificar la configuración de entorno

Asegúrate que `src/environments/environment.ts` tenga:
```typescript
apiUrl: 'http://localhost:8000',
api: {
    main: 'http://localhost:8000',
    ai:   'http://localhost:8001'
}
```

### 3. Iniciar el servidor de desarrollo
```bash
npm start
```

El frontend estará disponible en: **http://localhost:4200**

> El comando `npm start` usa `ng serve --proxy-config proxy.conf.json` que ya maneja el proxy hacia el backend.

---

## Uso con Túneles (ngrok / cloudflared)

Necesitas túneles para usar el sistema con:
- Dispositivos físicos (celulares en la misma red o fuera de ella)
- Demostrar el sistema a personas fuera de tu red local

### 1. Iniciar los servicios locales

```bash
npm start  # Frontend Angular
```

Asegúrate también de tener el Backend y el Microservicio IA corriendo.

### 2. Crear túneles para el Backend y el IA

```bash
# Túnel para TOMBackend FastAPI (otra terminal)
cloudflared tunnel --url http://localhost:8000

# Túnel para Microservicio IA (otra terminal)
cloudflared tunnel --url http://localhost:8001

# Opcional: Túnel para este Frontend (si usas dispositivo físico)
cloudflared tunnel --url http://localhost:4200
```

### 3. Actualizar las URLs en `environment.ts`

```typescript
export const environment = {
    production: false,
    apiUrl: 'https://tu-tunnel-backend.trycloudflare.com',
    api: {
        main: 'https://tu-tunnel-backend.trycloudflare.com',
        ai:   'https://tu-tunnel-ai.trycloudflare.com'
    },
    // ...
};
```

> ⚠️ No olvides reiniciar el servidor dev (`npm start`) después de cambiar `environment.ts` para que tome efecto.

### 4. Si también creas un túnel para el Frontend

Actualiza en la App Móvil (`mobile_servicore/App.js`):
```javascript
const WEB_URL = 'https://tu-tunnel-frontend.trycloudflare.com';
```

---

## Configuración para Producción

### 1. Configurar las URLs de producción en `environment.ts`
```typescript
export const environment = {
    production: true,
    apiUrl: 'https://api.tudominio.com',
    api: {
        main: 'https://api.tudominio.com',
        ai:   'https://ai.tudominio.com'
    },
    // ...
};
```

### 2. Compilar el proyecto
```bash
npm run build
```

Los archivos estáticos se generarán en:
```
dist/pos-frontend/browser/
```

### 3. Desplegar con Nginx (ejemplo)
```nginx
server {
    listen 80;
    server_name app.tudominio.com;
    root /var/www/tomfrontend/dist/pos-frontend/browser;
    index index.html;

    # Esencial para Single Page Application (SPA)
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Cache de assets estáticos
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
```

---

## Flujo de Ejecución del Sistema

```
Usuario → [App Móvil] → WebView → [Frontend Angular :4200]
                                          │            │
                              REST /api/* │            │ REST /api/ai/*
                              WS  /ws     │            │
                                          ▼            ▼
                          [TOMBackend FastAPI :8000]  [Python IA :8001]
                                    │
                                    ▼
                                [MariaDB]
```

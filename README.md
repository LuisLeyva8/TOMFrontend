# ServiCore — Frontend Angular

[![Docker CI/CD](https://github.com/TU_USUARIO/ServiCore_Frontend/actions/workflows/docker.yml/badge.svg)](https://github.com/TU_USUARIO/ServiCore_Frontend/actions/workflows/docker.yml)
[![Docker Hub](https://img.shields.io/docker/v/TUUSUARIO/servicore-frontend?label=Docker%20Hub)](https://hub.docker.com/r/TUUSUARIO/servicore-frontend)

## Descripción

La interfaz web principal de ServiCore, construida con **Angular 21** y **TailwindCSS**. Es un dashboard moderno y responsivo diseñado para cuatro roles:

- **Administrador**: Gestión completa del sistema, usuarios, inventario y reportes.
- **Cajero**: Procesamiento de pagos y cierre de caja.
- **Cocinero**: Vista de cocina con órdenes en tiempo real (pantalla KDS).
- **Mesero**: Toma de órdenes en mesa, gestión de pedidos.

## Arquitectura del Sistema

```
App Móvil (React Native)
    │ WebView
    ▼
Frontend Angular (:4200)
    │                        │
    │ REST /api/*            │ REST /api/ai/*
    ▼                        ▼
Backend Laravel (:8000)    Microservicio IA (:8001)
```

## Requisitos

| Herramienta | Versión |
|---|---|
| Node.js | 20+ |
| npm | 10+ |
| Angular CLI | 19+ |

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
    apiUrl: 'http://localhost:8000',        // URL del Backend Laravel
    api: {
        main: 'http://localhost:8000',      // Backend Laravel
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
# Túnel para Backend Laravel (otra terminal)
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
    root /var/www/servicore-frontend/dist/pos-frontend/browser;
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
                                          ▼            ▼
                              [Laravel :8000]    [Python IA :8001]
                                    │
                                    ▼
                                [MariaDB]
```

---

## 🐳 Docker — Guía Completa

### Tres modos de ejecución

| Modo | Comando | Descripción |
|---|---|---|
| **Desarrollo local** | `npm start` | Sin Docker, recarga en caliente |
| **Desarrollo Docker** | `docker compose -f docker-compose.dev.yml up --build` | Build local, backend en contenedor |
| **Producción** | `docker compose up -d` | Imágenes desde Docker Hub |

---

### Modo 1 — Desarrollo Local (sin Docker)

Este flujo **no cambia**. Sigue funcionando exactamente igual:

```bash
# Instalar dependencias
npm install

# Iniciar servidor de desarrollo
npm start
# → Frontend en http://localhost:4200
# → Proxy configurado hacia http://localhost:8000 (backend)
```

---

### Modo 2 — Desarrollo con Docker (build local)

Construye la imagen localmente y levanta todo el stack:

```bash
# 1. Crear el archivo de variables de entorno
cp .env.example .env
# Editar .env con tus valores

# 2. Levantar el stack (construye la imagen)
docker compose -f docker-compose.dev.yml up --build

# → Frontend en http://localhost:80
# → Backend en  http://localhost:8000
# → PhpMyAdmin en http://localhost:8080

# Detener
docker compose -f docker-compose.dev.yml down
```

---

### Modo 3 — Producción con Docker Hub

Usa las imágenes pre-construidas publicadas en Docker Hub:

```bash
# 1. Crear el archivo de variables de entorno
cp .env.example .env
# Rellena: DOCKERHUB_USERNAME, DB_PASSWORD, DB_ROOT_PASSWORD, APP_KEY

# 2. Levantar el stack de producción
docker compose up -d

# → Frontend en http://localhost (puerto 80)
# → Backend en  http://localhost:8000

# Ver logs en tiempo real
docker compose logs -f

# Detener
docker compose down

# Detener y eliminar volúmenes (⚠️ borra la base de datos)
docker compose down -v
```

#### Activar PhpMyAdmin en producción (modo debug)

```bash
docker compose --profile debug up -d
# → PhpMyAdmin en http://localhost:8080
```

---

### Variables de Entorno (Docker)

Copia `.env.example` a `.env` y ajusta los valores:

```bash
cp .env.example .env
```

| Variable | Descripción | Ejemplo |
|---|---|---|
| `DOCKERHUB_USERNAME` | Tu usuario de Docker Hub | `luisleyva` |
| `FRONTEND_PORT` | Puerto del frontend | `80` |
| `BACKEND_PORT` | Puerto del backend | `8000` |
| `DB_DATABASE` | Nombre de la base de datos | `servicore` |
| `DB_USERNAME` | Usuario de BD | `servicore` |
| `DB_PASSWORD` | Contraseña de BD | `(secreto)` |
| `DB_ROOT_PASSWORD` | Contraseña root de BD | `(secreto)` |
| `APP_KEY` | Clave de encriptación Laravel | `base64:...` |
| `AI_URL` | URL del microservicio IA | `http://backend:8001` |

---

## 🚀 CI/CD — GitHub Actions

### Cómo funciona

Cada **push a la rama `main`** dispara el workflow `.github/workflows/docker.yml` que:

1. Hace checkout del repositorio
2. Configura Docker Buildx (multi-plataforma)
3. Se autentica en Docker Hub con los Secrets
4. Construye la imagen Docker
5. Publica en Docker Hub con tres tags:
   - `:latest` — siempre la última versión
   - `:sha-xxxxxxx` — identificado por commit
   - `:YYYYMMDD-HHmm` — identificado por fecha

### Paso 1 — Crear repositorio en Docker Hub

1. Ve a **[hub.docker.com](https://hub.docker.com)** e inicia sesión
2. Haz clic en **"Create Repository"**
3. Nombre: `servicore-frontend`
4. Visibilidad: **Public** (o Private si prefieres)
5. Haz clic en **"Create"**

Repite para el backend: `servicore-backend`

### Paso 2 — Crear Access Token en Docker Hub

1. En Docker Hub ve a: **Account Settings → Security → New Access Token**
2. Nombre: `github-actions-servicore`
3. Permisos: **Read & Write**
4. Copia el token generado (solo se muestra una vez)

### Paso 3 — Configurar Secrets en GitHub

1. Ve a tu repositorio en GitHub
2. Navega a: **Settings → Secrets and variables → Actions**
3. Crea los siguientes **Repository secrets**:

| Secret | Valor |
|---|---|
| `DOCKERHUB_USERNAME` | Tu nombre de usuario en Docker Hub |
| `DOCKERHUB_TOKEN` | El Access Token generado en el paso anterior |

### Paso 4 — Hacer push a main

```bash
git add .
git commit -m "feat: add Docker and CI/CD infrastructure"
git push origin main
```

El workflow se ejecutará automáticamente. Puedes ver el progreso en:
**GitHub → Actions → Build & Push Docker Image**

---

## 📦 Arquitectura de Contenedores

```
┌─────────────────────────────────────────────────────┐
│                   Red Docker Interna                │
│                                                     │
│  ┌──────────────┐     proxy /api/*     ┌──────────┐ │
│  │   Frontend   │ ──────────────────►  │ Backend  │ │
│  │  (nginx:80)  │                      │ (php:80) │ │
│  └──────────────┘                      └──────────┘ │
│         ▲                                    │      │
│         │                                    ▼      │
│      Browser                           ┌──────────┐ │
│    (puerto 80)                         │  MariaDB │ │
│                                        └──────────┘ │
└─────────────────────────────────────────────────────┘
```

El nginx del frontend actúa como proxy reverso:
- Peticiones a `/api/*` → backend interno (sin CORS)
- Peticiones a `/sanctum/*` → backend interno
- Todo lo demás → Angular SPA (`index.html`)

---

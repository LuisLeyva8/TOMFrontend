# ServiCore_Frontend (Omnichannel Web Admin)

## Descripción
La interfaz web principal de ServiCore, construida con **Angular 19** y **TailwindCSS**. Es un dashboard moderno y receptivo diseñado para administradores, cajeros, cocineros y meseros.

## Arquitectura
Este frontend consume servicios de:
- **Backend Laravel**: Para datos de negocio y autenticación.
- **Microservicio IA**: Para funciones inteligentes de inventario y recomendaciones.

## Requisitos
- **Node.js** v20+
- **npm** (manejador de paquetes)
- **Angular CLI** v19+

## Variables de Entorno (Configurations)

Angular utiliza los archivos en `src/environments/` para configurar variables globales del sistema según el entorno (producción, desarrollo o local).

Archivo clave: `src/environments/environment.ts`

```typescript
export const environment = {
    production: false,
    apiUrl: 'http://localhost:8000',           // API principal Laravel (Backend)
    api: {
        main: 'http://localhost:8000',         // Alias explícito de la API principal
        ai: 'http://localhost:8001'           // Microservicio de IA (Python)
    },
    // ... mas configuraciones de negocio
};
```

---

## Configuración para Desarrollo Local

1. Instalar dependencias:
   ```bash
   npm install
   ```
2. Ejecutar Servidor:
   ```bash
   npm start
   ```
   El frontend estará disponible en: `http://localhost:4200`

---

## Uso con Túneles (ngrok / cloudflared)
Si necesitas exponer el frontend a internet para usarlo con la APP Móvil:

1. Ejecuta el túnel:
   ```bash
   cloudflared tunnel --url http://localhost:4200
   ```
2. Toma la URL generada (ej. `https://xxxx.trycloudflare.com`).
3. Actualiza en la **APP Móvil (App.js)** la variable `WEB_URL` con esta nueva URL.
4. Asegúrate que en los backends (Laravel y Python) hayas agregado esta URL nueva a sus respectivos archivos `.env` en la sección de **ALLOWED_ORIGINS**.

---

## Configuración para Producción
1. Construir el proyecto:
   ```bash
   npm run build
   ```
   Esto generará un directorio `dist/pos-frontend/browser` con archivos estáticos (HTML, JS, CSS).
2. Desplegar los archivos en un servidor web como **Nginx** o **Apache**.
3. Asegúrate de configurar la redirección de rutas de Angular (`single-page application`) en tu servidor web.

---

## Guía de Estilos y Temas
El proyecto utiliza **TailwindCSS** para un diseño rápido y responsive. Puedes personalizar los colores de la marca en `src/environments/environment.ts` bajo la clave `theme`.

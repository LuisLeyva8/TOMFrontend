# ServiCore Frontend 🚀

Este proyecto es la interfaz de usuario del sistema de Punto de Venta (POS) para restaurantes, construido con [Angular](https://angular.dev/).

## 🛠️ Requisitos Previos

*   [Node.js](https://nodejs.org/) (Versión 18 o superior recomendada)
*   [Angular CLI](https://angular.dev/tools/cli) (Opcional, se puede usar `npm run` en su lugar)

## 🏗️ Cómo Levantar el Proyecto

1.  **Instalar dependencias:**
    ```bash
    npm install
    ```

2.  **Iniciar servidor de desarrollo:**
    ```bash
    npm start
    # o bien
    ng serve
    ```

3.  **Acceder a la aplicación:**
    Abre tu navegador en [http://localhost:4200/](http://localhost:4200/). La aplicación se recargará automáticamente si realizas cambios en el código.

## ⚙️ Variables de Entorno

El proyecto utiliza archivos de entorno ubicados en `src/environments/` para configurar diferentes comportamientos según el ambiente (desarrollo o producción).

*   `environment.ts`: Configuración por defecto.
*   `environment.development.ts`: Configuración específica para desarrollo local.

### Cómo configurar las APIs
Para que el Frontend sepa dónde están el Backend y la IA, debes editar el archivo `src/environments/environment.development.ts` (en desarrollo) o `environment.ts` (en producción).

1.  **Backend (Laravel):** Cambia `apiUrl` por la URL de tu backend.
    *   *Si usas túnel:* `https://api.tu-dominio.com`
    *   *Si es local:* `http://localhost:8000`
2.  **IA (Python):** Cambia `api.ai` por la URL de tu servicio de IA.
    *   *Si usas túnel:* `https://ia.tu-dominio.com`
    *   *Si es local:* `http://localhost:8001`

> [!IMPORTANT]
> Si vas a usar el sistema fuera de tu red local (por internet), **ambas URLs deben ser las URLs públicas de tus túneles Cloudflare**, de lo contrario el navegador no podrá conectar los servicios.

---

## 🐋 Despliegue Automático con Docker

El proyecto está diseñado para que, al levantar el Backend con Docker Compose, el Frontend se configure y exponga **automáticamente**.

### ¿Qué hace el Docker automáticamente?
1.  **Compilación Pro:** Descarga Node.js, instala dependencias y genera una versión optimizada para producción.
2.  **Servidor Web:** Levanta un servidor Nginx interno para servir la aplicación de forma ultrarrápida.
3.  **Túnel de Acceso:** Inicia un contenedor de Cloudflare que crea un "puente" seguro hacia internet.

### Pasos para el arranque total:
Desde la carpeta raíz del backend (`ServiCore-Laravel/`):

```bash
# 1. Asegúrate de tener los tokens en ServiCore-Laravel/.env
# TUNNEL_FRONTEND_TOKEN=tu_token_aqui

# 2. Levanta todo el ecosistema
docker compose up -d --build
```

### URLs y Monitoreo
*   **Acceso Local:** `http://localhost:4200`
*   **Acceso Público:** Se define en tu panel de Cloudflare Zero Trust.
*   **Ver los logs del túnel:**
    ```bash
    docker logs -f pos_tunnel_frontend
    ```

### Resolución de problemas
*   **Error 502/404:** Verifica que el contenedor `pos_frontend_angular` esté corriendo con `docker ps`.
*   **No conecta con la API:** Revisa que el navegador no esté bloqueando peticiones Mixed Content (si usas HTTP en lugar de HTTPS) y que las URLs en el archivo `environment.ts` sean las correctas.



## 📦 Construcción (Build)

Para generar los archivos de producción:
```bash
npm run build
```
Los archivos optimizados se guardarán en el directorio `dist/`.

## 🧪 Pruebas

*   **Unit Tests:** `npm test` (usa Vitest).
*   **E2E Tests:** `npm run e2e`.

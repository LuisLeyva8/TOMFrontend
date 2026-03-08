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

### ¿Para qué se usan?

Estas variables permiten cambiar dinámicamente:
*   **URLs de API:** Define a dónde se conecta el frontend (ej. `apiUrl` para el backend PHP y `api.ai` para el microservicio de IA).
*   **Feature Toggles:** Activar o desactivar funcionalidades como predicciones de inventario (`ai_inventory`), recomendaciones de menú (`ai_menu`) o alertas de desperdicio (`ai_waste`).
*   **Información del Negocio:** Personalizar el nombre, tipo de cocina y ubicación del restaurante.
*   **Timeouts de Sesión:** Ajustar tiempos de inactividad para administradores.
*   **Temas Visuales:** Definir los colores primarios de la marca.

## 📦 Construcción (Build)

Para generar los archivos de producción:
```bash
npm run build
```
Los archivos optimizados se guardarán en el directorio `dist/`.

## 🧪 Pruebas

*   **Unit Tests:** `npm test` (usa Vitest).
*   **E2E Tests:** `npm run e2e`.

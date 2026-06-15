import { NgModule, LOCALE_ID, APP_INITIALIZER } from "@angular/core";
import { BrowserModule } from "@angular/platform-browser";
import { CommonModule, registerLocaleData } from "@angular/common";
import localeEs from '@angular/common/locales/es';

registerLocaleData(localeEs, 'es');
import { FormsModule } from "@angular/forms";
import {
  provideHttpClient,
  withInterceptorsFromDi,
  HTTP_INTERCEPTORS,
} from "@angular/common/http";
import { AppConfigService } from "./app-config.service";

import { AppRoutingModule } from "./app-routing-module";
import { App } from "./app";
import { Login } from "./auth/login/login";
import { Sidebar } from "./admin/layout/sidebar/sidebar";
import { Navbar } from "./admin/layout/navbar/navbar";
import { AdminLayout } from "./admin/layout/admin-layout/admin-layout";
import { Dashboard } from "./admin/dashboard/dashboard";
import { Orders } from "./admin/orders/orders/orders";
import { Products } from "./admin/products/products";
import { Mesas } from "./admin/mesas/mesas";
import { ReservacionesService } from "./admin/mesas/reservaciones.service";
import { NotFoundComponent } from "./not-found/not-found";
import { JwtInterceptor } from "./auth/jwt.interceptor";
import { ApiUrlInterceptor } from "./auth/api-url.interceptor";
import { Empleados } from "./admin/empleados/empleados";
import { Reportes } from "./admin/reportes/reportes";
import { Inventario } from "./admin/inventario/inventario";
import { Calendario } from "./admin/calendario/calendario";
import { Facturacion } from './admin/facturacion/facturacion';
import { Invoice } from './admin/invoice/invoice';
import { CajeroLayout } from "./cajero/cajero-layout/cajero-layout";
import { Caja } from "./cajero/caja/caja";
import { CajeroMesas } from "./cajero/cajero-mesas/cajero-mesas";
import { MeseroLayout } from "./mesero/mesero-layout/mesero-layout";
import { MesasMesero } from "./mesero/mesas/mesas";
import { NuevaOrden } from "./mesero/nueva-orden/nueva-orden";
import { MisOrdenes } from "./mesero/mis-ordenes/mis-ordenes";
import { CocinaLayout } from "./cocina/cocina-layout/cocina-layout";
import { Ordenes } from "./cocina/ordenes/ordenes";
import { AiPanel } from "./admin/ai-panel/ai-panel";
import { Configuracion } from "./admin/settings/settings";
import { GestionMesas } from "./admin/settings/components/gestion-mesas/gestion-mesas";
import { NotificationComponent } from "./shared/components/notification/notification";
import { PublicMenu } from "./public-menu/public-menu";
import { DigitalMenu } from "./admin/digital-menu/digital-menu";
import { Promociones } from "./admin/promociones/promociones";
import { PromocionesMe } from "./mesero/promociones/promociones-mesero";
import { PublicRequest } from "./public-request/public-request";
import { FloorPlanBuilder } from './admin/floor-plan/floor-plan-builder/floor-plan-builder';
import { FloorPlanViewer } from './admin/floor-plan/floor-plan-viewer/floor-plan-viewer';
import { EncodeUriPipe } from './shared/pipes/encode-uri.pipe';

@NgModule({
  declarations: [
    App,
    Login,
    Sidebar,
    Navbar,
    AdminLayout,
    Dashboard,
    Orders,
    Products,
    Mesas,
    NotFoundComponent,
    Empleados,
    Reportes,
    Inventario,
    Calendario,
    Facturacion,
    Invoice,
    CajeroLayout,
    Caja,
    CajeroMesas,
    MeseroLayout,
    MesasMesero,
    NuevaOrden,
    MisOrdenes,
    CocinaLayout,
    Ordenes,
    AiPanel,
    Configuracion,
    GestionMesas,
    NotificationComponent,
    PublicMenu,
    PublicRequest,
    EncodeUriPipe,
    DigitalMenu,
    Promociones,
    PromocionesMe,
    FloorPlanBuilder,
    FloorPlanViewer,
  ],
  imports: [BrowserModule, CommonModule, AppRoutingModule, FormsModule],
  providers: [
    provideHttpClient(withInterceptorsFromDi()),
    ReservacionesService,
    { provide: HTTP_INTERCEPTORS, useClass: ApiUrlInterceptor, multi: true },
    { provide: HTTP_INTERCEPTORS, useClass: JwtInterceptor, multi: true },
    { provide: LOCALE_ID, useValue: 'es' },
    {
      provide: APP_INITIALIZER,
      useFactory: (cfg: AppConfigService) => () => cfg.init(),
      deps: [AppConfigService],
      multi: true,
    },
  ],
  bootstrap: [App],
})
export class AppModule { }

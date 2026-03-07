import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { Login } from './auth/login/login';
import { AdminLayout } from './admin/layout/admin-layout/admin-layout';
import { Dashboard } from './admin/dashboard/dashboard';
import { Orders } from './admin/orders/orders/orders';
import { Products } from './admin/products/products';
import { Mesas } from './admin/mesas/mesas';
import { Empleados } from './admin/empleados/empleados';
import { Reportes } from './admin/reportes/reportes';
import { Inventario } from './admin/inventario/inventario';
import { NotFoundComponent } from './not-found/not-found';
import { AuthGuard } from './auth/auth.guard';
import { CajeroLayout } from './cajero/cajero-layout/cajero-layout';
import { CocinaLayout } from './cocina/cocina-layout/cocina-layout';
import { Ordenes as OrdenesCocina } from './cocina/ordenes/ordenes';
import { Caja } from './cajero/caja/caja';
import { MeseroLayout } from './mesero/mesero-layout/mesero-layout';
import { MesasMesero } from './mesero/mesas/mesas';
import { NuevaOrden } from './mesero/nueva-orden/nueva-orden';
import { MisOrdenes } from './mesero/mis-ordenes/mis-ordenes';

const routes: Routes = [
  { path: '', redirectTo: '/login', pathMatch: 'full' },
  { path: 'login', component: Login },
  {
    path: 'admin',
    component: AdminLayout,
    canActivate: [AuthGuard],
    canActivateChild: [AuthGuard],
    data: { roles: [1] },
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', component: Dashboard },
      { path: 'orders', component: Orders },
      { path: 'products', component: Products },
      { path: 'mesas', component: Mesas },
      { path: 'employees', component: Empleados },
      { path: 'reports', component: Reportes },
      { path: 'inventory', component: Inventario }
    ]
  },
  {
    path: 'cajero',
    component: CajeroLayout,
    canActivate: [AuthGuard],
    canActivateChild: [AuthGuard],
    data: { roles: [4] },
    children: [
      { path: '', redirectTo: 'caja', pathMatch: 'full' },
      { path: 'caja', component: Caja },
    ]
  },
  {
    path: 'mesero',
    component: MeseroLayout,
    canActivate: [AuthGuard],
    canActivateChild: [AuthGuard],
    data: { roles: [2] },
    children: [
      { path: '', redirectTo: 'mesas', pathMatch: 'full' },
      { path: 'mesas', component: MesasMesero },
      { path: 'nueva-orden', component: NuevaOrden },
      { path: 'ordenes', component: MisOrdenes },
    ]
  },
  {
    path: 'cocina',
    component: CocinaLayout,
    canActivate: [AuthGuard],
    canActivateChild: [AuthGuard],
    data: { roles: [1, 3] },
    children: [
      { path: '', redirectTo: 'ordenes', pathMatch: 'full' },
      { path: 'ordenes', component: OrdenesCocina },
    ]
  },
  { path: '**', component: NotFoundComponent }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }

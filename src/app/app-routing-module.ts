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

const routes: Routes = [
  { path: '', redirectTo: '/login', pathMatch: 'full' },
  { path: 'login', component: Login },
  {
    path: 'admin',
    component: AdminLayout,
    canActivate: [AuthGuard],      // Proteger la ruta principal del admin
    canActivateChild: [AuthGuard], // Proteger todas sus subrutas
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
  { path: '**', component: NotFoundComponent }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }

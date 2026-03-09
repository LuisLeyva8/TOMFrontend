import { Injectable } from '@angular/core';
import { CanActivate, CanActivateChild, ActivatedRouteSnapshot, RouterStateSnapshot, Router } from '@angular/router';
import { Auth } from './auth';

@Injectable({
    providedIn: 'root'
})
export class AuthGuard implements CanActivate, CanActivateChild {

    constructor(private authService: Auth, private router: Router) { }

    canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
        return this.checkAccess(route);
    }

    canActivateChild(childRoute: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
        return this.checkAccess(childRoute);
    }

    private checkAccess(route: ActivatedRouteSnapshot): boolean {
        // Permitir acceso público a la consulta de facturas
        if (route.routeConfig?.path === 'factura/consulta') {
            return true;
        }

        if (!this.authService.isLoggedIn()) {
            this.router.navigate(['/login']);
            return false;
        }

        // Check role-based access if route has roles data
        const allowedRoles: number[] | undefined = route.data?.['roles'] || route.parent?.data?.['roles'];
        if (allowedRoles && allowedRoles.length > 0) {
            const userRole = this.authService.getUserRole();
            if (!allowedRoles.includes(userRole)) {
                // Redirect to the correct module based on role
                switch (userRole) {
                    case 1: this.router.navigate(['/admin/dashboard']); break;
                    case 2: this.router.navigate(['/mesero']); break;
                    case 3: this.router.navigate(['/cocina']); break;
                    case 4: this.router.navigate(['/cajero']); break;
                    default: this.router.navigate(['/login']);
                }
                return false;
            }
        }

        return true;
    }
}

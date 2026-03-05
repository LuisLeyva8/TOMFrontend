import { Injectable } from '@angular/core';
import { CanActivate, CanActivateChild, ActivatedRouteSnapshot, RouterStateSnapshot, Router } from '@angular/router';
import { Auth } from './auth';

@Injectable({
    providedIn: 'root'
})
export class AuthGuard implements CanActivate, CanActivateChild {

    constructor(private authService: Auth, private router: Router) { }

    canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
        return this.checkLogin();
    }

    canActivateChild(childRoute: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
        return this.checkLogin();
    }

    private checkLogin(): boolean {
        // isLoggedIn() ahora también verifica si el JWT ha expirado
        if (this.authService.isLoggedIn()) {
            return true;
        }

        // Si no está logueado (no hay token o expiró), forzamos redirección al login
        this.router.navigate(['/login']);
        return false;
    }
}

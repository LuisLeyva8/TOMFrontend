import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
import { HttpRequest, HttpHandler, HttpEvent, HttpInterceptor, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Router } from '@angular/router';

@Injectable()
export class JwtInterceptor implements HttpInterceptor {

    constructor(private router: Router) { }

    intercept(request: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
        // Obtenemos el token desde el localStorage
        const token = localStorage.getItem('jwt_token');

        // Comprobamos si la petición es hacia nuestra API
        const isApiUrl = request.url.startsWith('/api') ||
            request.url.includes('.php') ||
            request.url.startsWith(environment.apiUrl);

        // Si tenemos token y la URL es de nuestra API, lo agregamos a los headers
        if (token && isApiUrl) {
            request = request.clone({
                setHeaders: {
                    Authorization: `Bearer ${token}`,
                    'Api-Token': `Bearer ${token}`
                }
            });
        }

        return next.handle(request).pipe(
            catchError((error: HttpErrorResponse) => {
                if (error.status === 401) {
                    // El token expiró o es inválido, cerramos sesión
                    localStorage.removeItem('jwt_token');
                    this.router.navigate(['/login']);
                }
                return throwError(() => error);
            })
        );
    }
}

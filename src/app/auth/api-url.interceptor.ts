import { Injectable } from '@angular/core';
import { HttpRequest, HttpHandler, HttpEvent, HttpInterceptor } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable()
export class ApiUrlInterceptor implements HttpInterceptor {
    intercept(request: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
        const apiUrl = environment.apiUrl;
        const isRelative = request.url.startsWith('/api') || request.url.startsWith('/storage');
        if (apiUrl && isRelative) {
            request = request.clone({ url: apiUrl + request.url });
        }
        return next.handle(request);
    }
}

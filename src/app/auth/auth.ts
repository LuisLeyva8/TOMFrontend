import { environment } from '../../environments/environment';
import { Injectable, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { Router } from '@angular/router';

export interface LoginResponse {
  success: boolean;
  message?: string;
  usuario?: string;
  categoria_id?: number;
  token?: string;
}

@Injectable({
  providedIn: 'root',
})
export class Auth {
  // Using relative path assuming development proxy or same-origin deployment
  private apiUrl = environment.apiUrl + '/api/login_angular.php';

  // Signal for global inactivity alert
  public inactivityMessage = signal<string | null>(null);

  constructor(private http: HttpClient, private router: Router) {
    this.initInactivityTracking();

    // Revisar validez del token e inactividad periódicamente
    setInterval(() => {
      this.checkTokenValidity();
      this.checkAdminInactivity();
    }, environment.sessionTimeouts.tokenRefreshIntervalMs);
  }

  private initInactivityTracking(): void {
    const events = ['mousedown', 'mousemove', 'keypress', 'touchstart', 'scroll'];
    events.forEach(ev => {
      document.addEventListener(ev, () => {
        if (this.isLoggedIn()) {
          localStorage.setItem('last_activity', Date.now().toString());
        }
      }, { passive: true });
    });
  }

  private checkAdminInactivity(): void {
    if (this.getUserRole() === 1) { // 1 = Administrador
      const last = parseInt(localStorage.getItem('last_activity') || Date.now().toString(), 10);
      const diff = Date.now() - last;
      const timeoutMs = environment.sessionTimeouts.adminInactivityMinutes * 60 * 1000;

      if (diff >= timeoutMs) {
        const msg = `Sesión cerrada por inactividad. El administrador ha estado inactivo más de ${environment.sessionTimeouts.adminInactivityMinutes} minutos.`;
        this.forceLogout();
        // Trigger global alert
        this.inactivityMessage.set(msg);
      }
    }
  }

  public clearInactivityAlert(): void {
    this.inactivityMessage.set(null);
  }

  private checkTokenValidity(): void {
    const token = localStorage.getItem('jwt_token');
    if (token && this.isTokenExpired(token)) {
      console.warn('Su sesión ha expirado. Redirigiendo...');
      this.forceLogout();
    }
  }

  private forceLogout(): void {
    this.localLogout();
    this.router.navigate(['/login']);
  }

  login(usuario: string, password: string, remember: boolean): Observable<LoginResponse> {
    const headers = new HttpHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' });
    const body = new URLSearchParams();
    body.set('usuario', usuario);
    body.set('password', password);
    if (remember) {
      body.set('remember', 'on');
    }

    return this.http.post<LoginResponse>(this.apiUrl, body.toString(), {
      headers: headers,
      withCredentials: true // Extremely important to maintain PHP Sessions
    }).pipe(
      tap(response => {
        if (response.success && response.categoria_id) {
          localStorage.setItem('user_role', response.categoria_id.toString());
          localStorage.setItem('user_name', response.usuario || '');
          if (response.token) {
            localStorage.setItem('jwt_token', response.token);
          }
        }
      })
    );
  }

  logout(): Observable<any> {
    localStorage.removeItem('user_role');
    localStorage.removeItem('user_name');
    localStorage.removeItem('jwt_token');
    return this.http.get(environment.apiUrl + '/logout.php', { withCredentials: true, responseType: 'text' });
  }

  isLoggedIn(): boolean {
    const token = localStorage.getItem('jwt_token');
    if (!token) {
      return false; // No hay token, no está logueado
    }

    if (this.isTokenExpired(token)) {
      this.localLogout(); // Si expiró, limpiamos los datos locales
      return false;
    }

    return true; // Hay token y no ha expirado
  }

  // Decodifica un JWT básico desde el base64
  private decodeToken(token: string): any {
    try {
      const payloadBase64 = token.split('.')[1];
      const decodedJson = atob(payloadBase64.replace(/-/g, '+').replace(/_/g, '/'));
      return JSON.parse(decodedJson);
    } catch (e) {
      return null;
    }
  }

  // Verifica si el token ya expiró
  private isTokenExpired(token: string): boolean {
    const decoded = this.decodeToken(token);
    if (!decoded || !decoded.exp) return true;

    // decoded.exp viene en segundos, Date.now() en milisegundos
    const expirationTime = decoded.exp * 1000;
    return Date.now() > expirationTime;
  }

  // Un método para limpiar variables sin llamar al backend (para auto-expiración)
  private localLogout(): void {
    localStorage.removeItem('user_role');
    localStorage.removeItem('user_name');
    localStorage.removeItem('jwt_token');
  }

  getUserRole(): number {
    const role = localStorage.getItem('user_role');
    return role ? parseInt(role, 10) : 0;
  }
}

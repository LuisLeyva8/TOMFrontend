import { environment } from '../../environments/environment';
import { Injectable, signal, WritableSignal, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { Router } from '@angular/router';
import { ThemeService, Theme } from '../shared/services/theme.service';

export interface UserInfo {
  id?: number;
  nombre?: string;
  usuario?: string;
  rol?: number;
  foto_perfil?: string;
  tema?: string;
  last_credential_id?: string;
}

export interface LoginResponse {
  success: boolean;
  message?: string;
  usuario?: string;
  categoria_id?: number;
  token?: string;
  user?: UserInfo;
}

@Injectable({
  providedIn: 'root',
})
export class Auth {
  // Using relative path assuming development proxy or same-origin deployment
  private apiUrl = environment.apiUrl + '/api/login';

  // Reactivity for user info
  public usuarioActual = signal<UserInfo | null>(null);

  // Signal for global inactivity alert
  public inactivityMessage = signal<string | null>(null);

  private themeService = inject(ThemeService);

  constructor(private http: HttpClient, private router: Router) {
    this.initInactivityTracking();
    this.refreshUserFromStorage();

    // Revisar validez del token e inactividad periódicamente
    setInterval(() => {
      this.checkTokenValidity();
      this.checkAdminInactivity();
      this.handleTokenRefresh();
    }, environment.sessionTimeouts.tokenRefreshIntervalMs);

    // Heartbeat cada 2 minutos para mantener sesión activa en BD
    setInterval(() => {
      if (this.isLoggedIn()) {
        this.http.post(environment.apiUrl + '/api/heartbeat', {}, { withCredentials: true }).subscribe();
      }
    }, 2 * 60 * 1000);
  }

  public refreshUserFromStorage(): void {
    const roleStr = localStorage.getItem('user_role');
    const name = localStorage.getItem('user_name');
    const photo = localStorage.getItem('user_photo');
    const tema = localStorage.getItem('user_theme');

    if (roleStr && name) {
      this.usuarioActual.set({
        rol: parseInt(roleStr, 10),
        nombre: name,
        usuario: name, // assuming username for display if none else
        foto_perfil: photo || undefined,
        tema: tema || 'sistema'
      });
      // Ensure theme is applied right after reading from storage
      this.themeService.initTheme();
      
      const appliedTheme = this.themeService.currentTheme();
      this.usuarioActual.update(u => u ? { ...u, tema: appliedTheme } : u);
    } else {
      this.usuarioActual.set(null);
    }
  }

  public saveUserData(data: UserInfo): void {
    if (data.nombre) localStorage.setItem('user_name', data.nombre);
    if (data.foto_perfil) {
      const photoUrl = (data.foto_perfil.startsWith('http') || data.foto_perfil.startsWith('data:'))
        ? data.foto_perfil
        : environment.apiUrl + data.foto_perfil;
      localStorage.setItem('user_photo', photoUrl);
    }
    if (data.tema) {
      const roleId = localStorage.getItem('user_role');
      if (roleId) {
        localStorage.setItem(`user_theme_role_${roleId}`, data.tema);
      }
      localStorage.setItem('user_theme', data.tema);
    }
    this.refreshUserFromStorage();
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
      tap(response => this.handleLoginResponse(response))
    );
  }

  loginBiometric(usuario: string | null, webAuthnService: any, lastBioId?: string): Observable<LoginResponse> {
    return webAuthnService.login(usuario || undefined, lastBioId).pipe(
      tap((response: LoginResponse) => this.handleLoginResponse(response))
    );
  }

  private handleLoginResponse(response: LoginResponse): void {
        if (response.success && response.categoria_id) {
          localStorage.setItem('user_role', response.categoria_id.toString());
          localStorage.setItem('user_name', response.usuario || '');

          let photoUrl = '';
          if (response.user?.foto_perfil) {
            photoUrl = (response.user.foto_perfil.startsWith('http') || response.user.foto_perfil.startsWith('data:'))
              ? response.user.foto_perfil
              : environment.apiUrl + response.user.foto_perfil;
            localStorage.setItem('user_photo', photoUrl);
          } else {
            localStorage.removeItem('user_photo');
          }

          if (response.token) {
            localStorage.setItem('jwt_token', response.token);
            localStorage.setItem('last_activity', Date.now().toString());
          }

          if (response.user?.tema) {
            const roleId = response.categoria_id.toString();
            localStorage.setItem(`user_theme_role_${roleId}`, response.user.tema);
            localStorage.setItem('user_theme', response.user.tema);
          }

          // Guardar ID de la huella para acceso directo futuro
          if (response.user?.last_credential_id) {
            localStorage.setItem('last_biometric_id', response.user.last_credential_id);
          }

          // Update active signal
          this.usuarioActual.set({
            id: response.user?.id,
            nombre: response.user?.nombre || response.usuario,
            usuario: response.usuario,
            rol: response.categoria_id,
            foto_perfil: photoUrl || undefined,
            tema: response.user?.tema || 'sistema'
          });

        // Asegurar que el tema se inicialice para el nuevo rol inmediatamente
        this.themeService.initTheme();
      }
  }

  // Refresca el token si el usuario está activo y el token no ha expirado aún
  private handleTokenRefresh(): void {
    if (!this.isLoggedIn()) return;

    // Verificar si ha habido actividad en los últimos 15 minutos
    const last = parseInt(localStorage.getItem('last_activity') || '0', 10);
    const diff = Date.now() - last;
    const fifteenMinutesMs = 15 * 60 * 1000;

    // Si ha estado inactivo más de 60 minutos (tokens son de 8h), dejamos que el token expire naturalmente
    const sixtyMinutesMs = 60 * 60 * 1000;
    if (diff >= sixtyMinutesMs) return;

    const token = localStorage.getItem('jwt_token');
    if (!token) return;

    const decoded = this.decodeToken(token);
    if (!decoded || !decoded.exp) return;

    const nowSeconds = Math.floor(Date.now() / 1000);
    const timeUntilExp = decoded.exp - nowSeconds;

    // Si faltan menos de 5 minutos para que expire el token, lo refrescamos
    if (timeUntilExp > 0 && timeUntilExp < 300) {
      this.refreshToken().subscribe();
    }
  }

  public refreshToken(): Observable<any> {
    return this.http.post<any>(environment.apiUrl + '/api/refresh-token', {}, { withCredentials: true })
      .pipe(
        tap(response => {
          if (response.success && response.token) {
            localStorage.setItem('jwt_token', response.token);
            console.log('Token refrescado automáticamente');
          }
        })
      );
  }

  logout(): Observable<any> {
    this.localLogout();
    // L-01: Logout via POST para evitar CSRF (el backend espera POST)
    return this.http.post(environment.apiUrl + '/api/logout', {}, { withCredentials: true });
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
    // Si es un token de Sanctum (formato simple con '|') no intentamos decodificarlo
    if (token && (token.includes('|') || !token.includes('.'))) {
      return false; // Delegamos validación al backend
    }

    const decoded = this.decodeToken(token);
    if (!decoded || !decoded.exp) return true;

    // decoded.exp viene en segundos, Date.now() en milisegundos
    const expirationTime = decoded.exp * 1000;
    return Date.now() > expirationTime;
  }

  public syncThemeOnBackend(theme: Theme): Observable<any> {
    return this.http.post<any>(environment.apiUrl + '/api/perfil', { tema: theme }, { withCredentials: true }).pipe(
      tap(response => {
        if (!response.error) {
          console.log('Preferencia de tema sincronizada con el servidor');
          // Actualizar señal local
          this.usuarioActual.update(u => u ? { ...u, tema: theme } : u);
        }
      })
    );
  }

  // Un método para limpiar variables sin llamar al backend (para auto-expiración)
  public localLogout(): void {
    localStorage.removeItem('user_role');
    localStorage.removeItem('user_name');
    localStorage.removeItem('user_photo');
    localStorage.removeItem('jwt_token');
    this.usuarioActual.set(null);
    
    // Re-inicializar el tema para volver al valor por defecto (sistema/global)
    // Esto previene que el tema del usuario que sale se quede pegado en el login
    this.themeService.initTheme();
  }

  getUserRole(): number {
    const role = localStorage.getItem('user_role');
    return role ? parseInt(role, 10) : 0;
  }
}

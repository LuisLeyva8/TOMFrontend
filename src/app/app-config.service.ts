import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Auth, UserInfo } from './auth/auth';
import { environment } from '../environments/environment';
import { lastValueFrom, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ThemeService, Theme } from './shared/services/theme.service';

@Injectable({
  providedIn: 'root'
})
export class AppConfigService {
  private http = inject(HttpClient);
  private auth = inject(Auth);
  private themeService = inject(ThemeService);

  public negocio = signal<any>(null);
  public isInitialized = signal<boolean>(false);

  async init(): Promise<void> {
    if (this.isInitialized()) return;

    // Si hay un token, intentamos cargar la información del usuario y del negocio
    if (this.auth.isLoggedIn()) {
      try {
        console.log('AppConfig: Fetching initial data...');
        // Cargar Perfil y Negocio en paralelo
        const [perfilRes, negocioRes] = await Promise.all([
          lastValueFrom(this.http.get<any>(`${environment.apiUrl}/api/perfil`).pipe(
            catchError(() => of({ error: true }))
          )),
          lastValueFrom(this.http.get<any>(`${environment.apiUrl}/api/negocio`).pipe(
            catchError(() => of({ error: true }))
          ))
        ]);

        if (perfilRes && !perfilRes.error && perfilRes.data) {
          const userData = perfilRes.data;
          this.auth.saveUserData({
            id: userData.id,
            nombre: userData.nombre,
            usuario: userData.usuario,
            rol: this.auth.getUserRole(),
            foto_perfil: userData.foto_perfil,
            tema: userData.tema || 'sistema'
          });
          
          if (userData.tema) {
            this.themeService.setTheme(userData.tema as Theme);
          }
        }

        if (negocioRes && !negocioRes.error && negocioRes.data) {
          this.negocio.set(negocioRes.data);
          // Guardar en localStorage para acceso rápido si es necesario
          localStorage.setItem('negocio_nombre', negocioRes.data.nombre || '');
        }

        console.log('AppConfig: Initialized successfully');
      } catch (error) {
        console.error('AppConfig: Error during initialization', error);
      }
    } else {
      console.log('AppConfig: User not logged in, applying default theme');
      this.themeService.initTheme();
    }
    
    this.isInitialized.set(true);
  }
}

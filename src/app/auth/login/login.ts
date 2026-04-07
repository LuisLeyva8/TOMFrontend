import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '../auth';
import { ThemeService, Theme } from '../../shared/services/theme.service';
import { WebAuthnService } from '../../shared/services/webauthn.service';

@Component({
  selector: 'app-login',
  standalone: false,
  templateUrl: './login.html',
  styleUrls: ['./login.scss'],
})
export class Login implements OnInit {
  usuario = '';
  password = '';
  remember = false;
  showPassword = false;
  biometricMode = false;

  errorMessage = '';
  isLoading = false;

  constructor(
    private authService: Auth, 
    private router: Router,
    public themeService: ThemeService,
    private webAuthnService: WebAuthnService
  ) { }

  ngOnInit() {
    if (localStorage.getItem('jwt_token')) {
      const role = localStorage.getItem('user_role');
      if (role === '1') {
        this.router.navigate(['/admin/dashboard']);
      } else if (role === '2') {
        this.router.navigate(['/mesero']);
      } else if (role === '3') {
        this.router.navigate(['/cocina']);
      } else if (role === '4') {
        this.router.navigate(['/cajero/caja']);
      }
    }
  }

  togglePassword() {
    this.showPassword = !this.showPassword;
  }

  toggleBiometricMode() {
    this.biometricMode = !this.biometricMode;
    this.errorMessage = '';
  }

  clearError() {
    this.errorMessage = '';
  }

  onSubmit() {
    if (!this.usuario.trim() || !this.password) {
      this.errorMessage = 'Por favor, complete todos los campos.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    this.authService.login(this.usuario, this.password, this.remember).subscribe({
      next: (response) => {
        this.isLoading = false;
        // Redirect logic will be handled below based on role:
        // 1=Admin, 2=Mesero, 3=Cocina, 4=Cajero
        if (response.success) {
          switch (response.categoria_id) {
            case 1:
              this.router.navigate(['/admin/dashboard']);
              break;
            case 2:
              this.router.navigate(['/mesero']);
              break;
            case 3:
              this.router.navigate(['/cocina']);
              break;
            case 4:
              this.router.navigate(['/cajero']);
              break;
            default:
              this.router.navigate(['/login']); // Fallback
          }
        } else {
          this.errorMessage = response.message || 'Error al iniciar sesión';
        }
      },
      error: (err) => {
        this.isLoading = false;
        this.errorMessage = 'Error de conexión con el servidor.';
        console.error('Login error:', err);
      }
    });
  }

  onBiometricLogin() {
    if (!this.webAuthnService.isSupported()) {
      this.errorMessage = 'Tu navegador no soporta biometría o requiere HTTPS.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    const usuarioParaLogin = this.usuario.trim() || null;
    const lastBioId = localStorage.getItem('last_biometric_id') || undefined;

    this.authService.loginBiometric(usuarioParaLogin, this.webAuthnService, lastBioId).subscribe({
      next: (response) => {
        this.isLoading = false;
        if (response.success) {
          switch (response.categoria_id) {
            case 1: this.router.navigate(['/admin/dashboard']); break;
            case 2: this.router.navigate(['/mesero']); break;
            case 3: this.router.navigate(['/cocina']); break;
            case 4: this.router.navigate(['/cajero']); break;
            default: this.router.navigate(['/login']);
          }
        } else {
          this.errorMessage = response.message || 'Error en la huella';
        }
      },
      error: (err) => {
        this.isLoading = false;
        if (err.name === 'NotAllowedError') {
          this.errorMessage = 'Operación cancelada.';
        } else if (err.status === 404) {
          this.errorMessage = 'Usuario no encontrado.';
        } else if (err.status === 400) {
          this.errorMessage = 'Este usuario no tiene huellas registradas.';
        } else {
          this.errorMessage = 'Error al verificar la huella.';
        }
        console.error('Biometric Login Error:', err);
      }
    });
  }

  getThemeIcon(): string {
    const theme = this.themeService.currentTheme();
    switch (theme) {
      case 'claro': return 'light_mode';
      case 'oscuro': return 'dark_mode';
      default: return 'desktop_windows';
    }
  }

  toggleTheme() {
    const current = this.themeService.currentTheme();
    let next: Theme;
    if (current === 'claro') next = 'oscuro';
    else if (current === 'oscuro') next = 'sistema';
    else next = 'claro';
    
    this.themeService.setTheme(next);
  }
}

import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '../auth';
import { ThemeService, Theme } from '../../shared/services/theme.service';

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

  errorMessage = '';
  isLoading = false;

  constructor(
    private authService: Auth, 
    private router: Router,
    public themeService: ThemeService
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

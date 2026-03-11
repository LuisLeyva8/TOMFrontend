import { Injectable, signal } from '@angular/core';

export type Theme = 'claro' | 'oscuro' | 'sistema';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  public currentTheme = signal<Theme>('sistema');

  constructor() {
    this.initTheme();

    // Escuchar cambios en la preferencia del sistema operativo
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (this.currentTheme() === 'sistema') {
        this.applyThemeClass('sistema');
      }
    });
  }

  public initTheme(): void {
    const roleId = localStorage.getItem('user_role');
    const storageKey = roleId ? `user_theme_role_${roleId}` : 'user_theme';
    let savedTheme = localStorage.getItem(storageKey) as Theme;

    if (!savedTheme) {
        savedTheme = localStorage.getItem('user_theme') as Theme;
    }

    if (savedTheme && ['claro', 'oscuro', 'sistema'].includes(savedTheme)) {
      this.currentTheme.set(savedTheme);
      this.applyThemeClass(savedTheme);
    } else {
      this.currentTheme.set('sistema');
      this.applyThemeClass('sistema');
    }
  }

  public setTheme(theme: Theme): void {
    this.currentTheme.set(theme);
    
    const roleId = localStorage.getItem('user_role');
    if (roleId) {
      localStorage.setItem(`user_theme_role_${roleId}`, theme);
    }
    
    // Always keep fallback updated for unexpected cases or simple syncs
    localStorage.setItem('user_theme', theme);
    this.applyThemeClass(theme);
  }

  public syncTheme(): void {
    this.initTheme();
  }

  private applyThemeClass(theme: Theme): void {
    const isDark =
      theme === 'oscuro' ||
      (theme === 'sistema' && window.matchMedia('(prefers-color-scheme: dark)').matches);

    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }
}

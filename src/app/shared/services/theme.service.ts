import { Injectable, signal } from '@angular/core';

export type Theme = 'claro' | 'oscuro' | 'sistema';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  public currentTheme = signal<Theme>('sistema');

  constructor() {
    this.initTheme();
    this.listenSystemTheme();
  }

  /** Escucha cambios en la preferencia del SO con soporte para WebView legacy */
  private listenSystemTheme(): void {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;

    const handler = () => {
      if (this.currentTheme() === 'sistema') {
        this.applyThemeClass('sistema');
      }
    };

    // Modern Chrome/WebView
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handler);
    } else if (typeof (mq as any).addListener === 'function') {
      // Legacy Android WebView fallback
      (mq as any).addListener(handler);
    }
  }

  public initTheme(): void {
    const savedTheme = localStorage.getItem('user_theme') as Theme;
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
    localStorage.setItem('user_theme', theme);
    this.applyThemeClass(theme);
  }

  public syncTheme(): void {
    this.initTheme();
  }

  private applyThemeClass(theme: Theme): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const isDark =
      theme === 'oscuro' ||
      (theme === 'sistema' && window.matchMedia?.('(prefers-color-scheme: dark)')?.matches === true);

    document.documentElement.classList.toggle('dark', isDark);
  }
}

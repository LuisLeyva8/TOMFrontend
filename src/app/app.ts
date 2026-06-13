import { Component, signal } from '@angular/core';
import { Auth } from './auth/auth';
import { environment } from '../environments/environment';
import { ThemeService } from './shared/services/theme.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  standalone: false,
  styleUrl: './app.scss'
})
export class App {
  protected readonly title = signal('pos-frontend');

  constructor(public auth: Auth, private themeService: ThemeService) {
    this.applyTheme();
  }

  private applyTheme() {
    const root = document.documentElement;
    const theme = environment.theme;

    // Inyectar colores del environment como variables CSS.
    // --brand-blue se escribe como par light/dark: un inline style sobre
    // --brand-blue directo anularía la regla .dark de styles.scss.
    root.style.setProperty('--brand-blue-light', theme.brandBlue);
    if (theme.brandBlueDark) {
      root.style.setProperty('--brand-blue-dark', theme.brandBlueDark);
    }
    root.style.setProperty('--brand-orange', theme.brandOrange);
    root.style.setProperty('--brand-emerald', theme.brandEmerald);
    root.style.setProperty('--brand-red', theme.brandRed);
  }
}

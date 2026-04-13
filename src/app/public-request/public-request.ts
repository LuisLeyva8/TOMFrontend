import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { CustomerRequestService } from '../shared/services/customer-request.service';
import { MenuService, BusinessInfo } from '../shared/services/menu.service';
import { ThemeService, Theme } from '../shared/services/theme.service';

@Component({
  selector: 'app-public-request',
  standalone: false,
  templateUrl: './public-request.html',
  styleUrls: ['./public-request.scss']
})
export class PublicRequest implements OnInit {
  token: string = '';
  restaurantInfo: BusinessInfo | null = null;
  waiterName: string = 'Tu Mesero';
  customMessage: string = '';
  selectedTableId: number | null = null;
  tableNumber: string = '';
  isTableToken: boolean = false;
  tables: any[] = [];
  loadingTables: boolean = false;
  loadingInfo: boolean = false;
  sending: boolean = false;
  
  // Lógica de temporizador (Anti-spam)
  isWaiting: boolean = false;
  remainingSeconds: number = 0;
  private timerInterval: any;

  // Toast notifications
  showToast: boolean = false;
  toastMessage: string = '';
  isError: boolean = false;

  constructor(
    private route: ActivatedRoute,
    private requestService: CustomerRequestService,
    private menuService: MenuService,
    public themeService: ThemeService,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.initTheme();
    this.token = this.route.snapshot.paramMap.get('token') || '';
    this.loadRestaurantInfo();
    this.loadTokenInfo();
    this.checkExistingTimer();
  }

  // Verificar si hay un temporizador activo en el almacenamiento local al recargar
  checkExistingTimer() {
    const endTime = localStorage.getItem(`request_timer_${this.token}`);
    if (endTime) {
      const now = new Date().getTime();
      const diff = Math.floor((parseInt(endTime) - now) / 1000);
      if (diff > 0) {
        this.startCountdown(diff);
      } else {
        localStorage.removeItem(`request_timer_${this.token}`);
      }
    }
  }

  startCountdown(seconds: number) {
    this.isWaiting = true;
    this.remainingSeconds = seconds;
    
    // Guardar tiempo de finalización
    const endTime = new Date().getTime() + (seconds * 1000);
    localStorage.setItem(`request_timer_${this.token}`, endTime.toString());

    if (this.timerInterval) clearInterval(this.timerInterval);

    this.timerInterval = setInterval(() => {
      this.remainingSeconds--;
      if (this.remainingSeconds <= 0) {
        this.isWaiting = false;
        clearInterval(this.timerInterval);
        localStorage.removeItem(`request_timer_${this.token}`);
      }
      this.cdr.detectChanges();
    }, 1000);
    this.cdr.detectChanges();
  }

  initTheme() {
    const savedTheme = localStorage.getItem('user_theme') as Theme;
    if (!savedTheme) {
      this.themeService.setTheme('claro');
    }
  }

  setTheme(theme: Theme) {
    this.themeService.setTheme(theme);
  }

  loadRestaurantInfo() {
    this.menuService.getPublicMenu('main').subscribe({
      next: (res: any) => {
        if (res && res.restaurant) {
          this.restaurantInfo = res.restaurant;
          this.cdr.detectChanges();
        }
      },
      error: () => {
      }
    });
  }

  sendRequest(type: string, label: string, icon: string) {
    if (this.sending || this.isWaiting) return;
    
    this.sending = true;
    this.requestService.sendPublicRequest(this.token, {
      table_id: this.selectedTableId,
      request_type: type,
      message: `${icon} ${label}`
    }).subscribe({
      next: () => {
        this.showSuccess(`Solicitud "${label}" enviada`);
        this.sending = false;
        this.startCountdown(60); // Iniciar espera de 1 minuto
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.showError(err.error?.message || 'Error al enviar la solicitud');
        this.sending = false;
        this.cdr.detectChanges();
      }
    });
  }

  sendCustomRequest() {
    if (!this.customMessage.trim() || this.sending || this.isWaiting) return;

    this.sending = true;
    this.requestService.sendPublicRequest(this.token, {
      table_id: this.selectedTableId,
      request_type: 'custom',
      message: this.customMessage.trim()
    }).subscribe({
      next: () => {
        this.showSuccess('Mensaje enviado al mesero');
        this.customMessage = '';
        this.sending = false;
        this.startCountdown(60); // Iniciar espera de 1 minuto
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.showError(err.error?.message || 'Error al enviar el mensaje');
        this.sending = false;
        this.cdr.detectChanges();
      }
    });
  }

  showSuccess(message: string) {
    this.toastMessage = message;
    this.isError = false;
    this.showToast = true;
    this.cdr.detectChanges();
    setTimeout(() => {
      this.showToast = false;
      this.cdr.detectChanges();
    }, 3000);
  }

  showError(message: string) {
    this.toastMessage = message;
    this.isError = true;
    this.showToast = true;
    this.cdr.detectChanges();
    setTimeout(() => {
      this.showToast = false;
      this.cdr.detectChanges();
    }, 3000);
  }

  loadTokenInfo() {
    this.loadingInfo = true;
    this.cdr.detectChanges();
    
    this.requestService.getPublicInfo(this.token).subscribe({
      next: (res: any) => {
        if (res.type === 'table') {
          this.isTableToken = true;
          this.tableNumber = res.table_number;
          this.selectedTableId = res.table_id;
          this.waiterName = res.waiter_name;
        } else if (res.type === 'waiter') {
          this.waiterName = res.waiter_name;
          this.loadPublicTables(); // Only load list if it's a waiter QR (generic)
        }
        this.loadingInfo = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.showError('Código QR no reconocido o inactivo');
        this.loadingInfo = false;
        this.cdr.detectChanges();
      }
    });
  }

  loadPublicTables() {
    this.loadingTables = true;
    this.cdr.detectChanges();
    
    this.requestService.getPublicTables().subscribe({
      next: (res: any) => {
        this.tables = res.mesas || [];
        this.loadingTables = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.loadingTables = false;
        this.cdr.detectChanges();
      }
    });
  }
}

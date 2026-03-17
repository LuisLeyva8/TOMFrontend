import { Component, OnInit } from '@angular/core';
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
  
  // Toast notifications
  showToast: boolean = false;
  toastMessage: string = '';
  isError: boolean = false;

  constructor(
    private route: ActivatedRoute,
    private requestService: CustomerRequestService,
    private menuService: MenuService,
    public themeService: ThemeService
  ) { }

  ngOnInit(): void {
    this.initTheme();
    this.token = this.route.snapshot.paramMap.get('token') || '';
    this.loadRestaurantInfo();
    this.loadTokenInfo();
  }

  initTheme() {
    const savedTheme = localStorage.getItem('user_theme') as Theme;
    if (!savedTheme) {
      // Por defecto modo claro para clientes externos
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
        }
      },
      error: () => {
        // Fallback or silent fail
      }
    });
  }

  sendRequest(type: string, label: string, icon: string) {
    if (this.sending) return;
    
    this.sending = true;
    this.requestService.sendPublicRequest(this.token, {
      table_id: this.selectedTableId,
      request_type: type,
      message: `${icon} ${label}`
    }).subscribe({
      next: () => {
        this.showSuccess(`Solicitud "${label}" enviada`);
        this.sending = false;
      },
      error: (err: any) => {
        this.showError(err.error?.message || 'Error al enviar la solicitud');
        this.sending = false;
      }
    });
  }

  sendCustomRequest() {
    if (!this.customMessage.trim() || this.sending) return;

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
      },
      error: (err: any) => {
        this.showError(err.error?.message || 'Error al enviar el mensaje');
        this.sending = false;
      }
    });
  }

  showSuccess(message: string) {
    this.toastMessage = message;
    this.isError = false;
    this.showToast = true;
    setTimeout(() => this.showToast = false, 3000);
  }

  showError(message: string) {
    this.toastMessage = message;
    this.isError = true;
    this.showToast = true;
    setTimeout(() => this.showToast = false, 3000);
  }

  loadTokenInfo() {
    this.loadingInfo = true;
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
      },
      error: (err) => {
        this.showError('Código QR no reconocido o inactivo');
        this.loadingInfo = false;
      }
    });
  }

  loadPublicTables() {
    this.loadingTables = true;
    this.requestService.getPublicTables().subscribe({
      next: (res: any) => {
        this.tables = res.mesas || [];
        this.loadingTables = false;
      },
      error: () => {
        this.loadingTables = false;
      }
    });
  }
}

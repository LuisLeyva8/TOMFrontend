import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { DashboardService, DashboardStats, RendimientoStats } from './dashboard.service';
import { MeseroService, DetalleOrden } from '../../mesero/mesero.service';
import { InventarioService } from '../inventario/inventario.service';
import { ProductsService, Product } from '../products/products.service';
import { AiService, ChefSuggestion } from '../ai.service';
import { environment } from '../../../environments/environment';
import { NotificationService } from '../../shared/services/notification.service';

@Component({
  selector: 'app-dashboard',
  standalone: false,
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit, OnDestroy {
  stats: DashboardStats | null = null;
  rendimientoStats: RendimientoStats | null = null;
  isLoading = true;
  isBackgroundLoading = false; // Soft reload state
  error = '';

  // Suggestions Review
  chefSuggestions: ChefSuggestion[] = [];
  isProcessingSuggestion = false;

  // Modal State
  showOrderModal = false;
  selectedOrder: DetalleOrden | null = null;
  isFetchingOrder = false;

  meserosActivosCount = 0;
  private refreshIntervalId: any;
  private lastFocusReload = 0;

  constructor(
    private dashboardService: DashboardService,
    private meseroService: MeseroService,
    private inventarioService: InventarioService,
    private productsService: ProductsService,
    private aiService: AiService,
    private notificationService: NotificationService,
    private cdr: ChangeDetectorRef
  ) { }

  get meserosWorking(): any[] {
    return this.stats?.meseros?.filter(m => m.trabajando) ?? [];
  }

  get aiEnabled(): boolean {
    return this.aiService.wasteEnabled;
  }

  get aiInventoryEnabled(): boolean {
    return this.aiService.inventoryEnabled;
  }

  ngOnInit() {
    this.loadStats();
    this.setupAutoRefresh();
    if (this.aiEnabled) {
      this.loadChefSuggestions();
    }
    // Defer AI prediction 3s — no bloquea carga inicial ni compite con stats por conexiones HTTP
    setTimeout(() => this.triggerAIPredictions(), 3000);
  }

  loadChefSuggestions() {
    this.aiService.getSuggestions().subscribe((res: any) => {
      if (!res.error) {
        this.chefSuggestions = res.suggestions;
        if (this.chefSuggestions.length > 0) {
          this.notificationService.info(
            `Tienes ${this.chefSuggestions.length} nuevas propuestas del chef pendientes de revisión.`,
            'Propuestas del Chef'
          );
        }
        this.cdr.detectChanges();
      }
    });
  }

  aceptarSugerencia(id: number) {
    this.isProcessingSuggestion = true;
    this.aiService.acceptSuggestion(id).subscribe({
      next: (res: any) => {
        this.isProcessingSuggestion = false;
        if (!res.error) {
          this.loadChefSuggestions();
          this.loadStats(true); // Actualizar KPIs si es necesario
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isProcessingSuggestion = false;
        this.cdr.detectChanges();
      }
    });
  }

  rechazarSugerencia(id: number) {
    this.isProcessingSuggestion = true;
    this.aiService.rejectSuggestion(id).subscribe({
      next: (res: any) => {
        this.isProcessingSuggestion = false;
        if (!res.error) {
          this.loadChefSuggestions();
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isProcessingSuggestion = false;
        this.cdr.detectChanges();
      }
    });
  }

  triggerAIPredictions() {
    if (!this.aiService.inventoryEnabled) return;

    // Obtener inventario actual y llamar a Gemini silenciosamente.
    // AiService ya maneja el cache usando sessionStorage.
    this.inventarioService.getItems().subscribe(res => {
      if (res.success) {
        const current_inventory = res.items.map(i => ({
          nombre: i.nombre,
          cantidad: i.cantidad,
          unidad_medida: i.unidad_medida,
          categoria: i.categoria
        }));

        this.aiService.predictInventory({
          business_type: environment.business.type,
          business_name: environment.business.name,
          location: environment.business.location,
          current_inventory
        }).subscribe(); // Se suscribe para que se ejecute y se guarde en cache
      }
    });
  }

  ngOnDestroy() {
    if (this.refreshIntervalId) {
      clearInterval(this.refreshIntervalId);
    }
  }

  // Refresca al volver a enfocar la ventana — máximo 1 vez por minuto
  @HostListener('window:focus')
  onWindowFocus() {
    const now = Date.now();
    if (now - this.lastFocusReload > 60_000) {
      this.lastFocusReload = now;
      this.loadStats(true);
    }
  }

  setupAutoRefresh() {
    // 300000 ms = 5 minutos
    this.refreshIntervalId = setInterval(() => {
      this.loadStats(true); // Soft reload
    }, 300000);
  }

  loadStats(isSoftReload?: boolean) {
    if (!isSoftReload) {
      this.isLoading = true;
    } else {
      this.isBackgroundLoading = true;
    }
    this.dashboardService.getStats('today').subscribe({
      next: (data) => {
        if (data.error) {
          this.error = data.message || 'Error fetching stats';
        } else {
          this.stats = data;
          this.meserosActivosCount = this.stats.meseros.filter(m => m.trabajando === true).length;
        }
        this.finalizeLoading();
      },
      error: (err) => {
        this.error = 'Error de conexión con el servidor.';
        this.finalizeLoading();
        console.error(err);
      }
    });

    this.dashboardService.getRendimiento().subscribe({
      next: (rData) => {
        if (!rData.error) {
          this.rendimientoStats = rData;
          if (!isSoftReload) this.cdr.detectChanges();
        }
      }
    });
  }

  private finalizeLoading() {
    this.isLoading = false;
    this.isBackgroundLoading = false;
    this.cdr.detectChanges(); // Emite el re-render manual
  }

  // Helper properties for products
  getMaxPopular(): number {
    if (!this.stats || !this.stats.productos_populares || this.stats.productos_populares.length === 0) {
      return 1;
    }
    // As items are ordered by 'veces_ordenado' descending, the first is the highest
    return Math.max(...this.stats.productos_populares.map(p => p.veces_ordenado));
  }

  // Helper functions for the template
  getTotalCategorySales(): number {
    if (!this.stats || !this.stats.ventas_por_categoria) return 1;
    let categorySum = 0;
    this.stats.ventas_por_categoria.forEach((c: any) => {
      // Force numeric addition to avoid string concatenation
      categorySum += Number(c.total_ventas || 0);
    });
    const mainTotal = Number(this.stats.ventas.total_ventas || 0);
    return mainTotal > 0 ? Math.max(mainTotal, categorySum) : (categorySum > 0 ? categorySum : 1);
  }

  getCategoryColor(index: number): string {
    const colors = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5'];
    return 'bg-' + colors[index % colors.length];
  }

  getCategoryHex(index: number): string {
    const colors = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#a855f7'];
    return colors[index % colors.length];
  }

  getDonutGradient(): string {
    if (!this.stats || !this.stats.ventas_por_categoria || this.stats.ventas_por_categoria.length === 0) {
      return 'conic-gradient(#f1f5f9 100%, #f1f5f9 0)';
    }

    let gradient = 'conic-gradient(';
    let currentPercentage = 0;

    // Calculate total from categories if the main total is 0 (e.g. mock data mismatch)
    let categorySum = 0;
    this.stats.ventas_por_categoria.forEach((c: any) => categorySum += Number(c.total_ventas || 0));
    const total = Number(this.stats.ventas.total_ventas || 0) > 0
      ? Math.max(Number(this.stats.ventas.total_ventas), categorySum)
      : (categorySum > 0 ? categorySum : 1);

    this.stats.ventas_por_categoria.slice(0, 5).forEach((cat: any, index: number) => {
      const percentage = (Number(cat.total_ventas || 0) / total) * 100;
      const color = this.getCategoryHex(index);

      const start = currentPercentage;
      currentPercentage += percentage;
      const end = currentPercentage;

      gradient += `${color} ${start}% ${end}%`;
      // Check if it's not the last element
      if (index < Math.min(this.stats!.ventas_por_categoria.length, 5) - 1) {
        gradient += ', ';
      }
    });

    // Fill the rest with light gray if it doesn't add up to 100% (due to omitted categories)
    if (currentPercentage < 100) {
      gradient += `, #f1f5f9 ${currentPercentage}% 100%`;
    }

    gradient += ')';
    return gradient;
  }

  getEstadoClasses(estado: string): string {
    const s = (estado || '').toLowerCase();
    switch (s) {
      case 'pendiente':
        return 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400';
      case 'por_pagar':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400';
      case 'entregado':
      case 'completada':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400';
      case 'cancelada':
        return 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400';
      default:
        return 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-400';
    }
  }

  verOrden(ordenId: number): void {
    this.isFetchingOrder = true;
    this.showOrderModal = true;
    this.selectedOrder = null;
    this.cdr.detectChanges();

    this.meseroService.getDetalleOrden(ordenId).subscribe({
      next: (res) => {
        if (!res.error) {
          this.selectedOrder = res.orden;
        } else {
          this.showOrderModal = false;
          // You might want to show an error message here
        }
        this.isFetchingOrder = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isFetchingOrder = false;
        this.showOrderModal = false;
        this.cdr.detectChanges();
      }
    });
  }

  cerrarModal(): void {
    this.showOrderModal = false;
    this.selectedOrder = null;
  }

  formatMonto(monto: any): string {
    const value = parseFloat(monto || 0);
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
  }
}


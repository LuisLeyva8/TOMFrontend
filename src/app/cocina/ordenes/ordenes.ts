import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CocinaService, CocinaData } from '../cocina.service';
import { InventarioService } from '../../admin/inventario/inventario.service';
import { AiService, WasteAlertResponse } from '../../admin/ai.service';
import { environment } from '../../../environments/environment';
import { ProductsService } from '../../admin/products/products.service';


@Component({
  selector: 'app-ordenes',
  standalone: false,
  templateUrl: './ordenes.html',
  styleUrls: ['./ordenes.scss']
})
export class Ordenes implements OnInit, OnDestroy {
  data: CocinaData | null = null;
  loading = true;
  autoRefreshEnabled = true;
  intervalId: any;
  errorMessage: string | null = null;

  // AI Waste
  aiWasteLoading = false;
  aiWasteResult: WasteAlertResponse | null = null;
  aiMenuAddingId: number | null = null;

  // Modals
  showRechazarModal = false;
  rechazarData = {
    ordenId: 0,
    productoId: 0,
    nombre: '',
    motivo: 'Agotado'
  };

  // Generic Confirm Modal
  showConfirmModal = false;
  confirmData = {
    title: '',
    message: '',
    type: 'info', // info, danger, warning
    icon: 'help',
    confirmText: 'Aceptar',
    cancelText: 'Cancelar',
    action: () => { }
  };

  constructor(
    private cocinaService: CocinaService,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone,
    private inventarioService: InventarioService,
    private aiService: AiService,
    private productsService: ProductsService
  ) { }

  // L-08: Comprobar si el usuario actual es administrador
  get esModoAdmin(): boolean {
    return parseInt(localStorage.getItem('user_role') || '0', 10) === 1;
  }

  get aiEnabled(): boolean {
    return this.aiService.wasteEnabled;
  }

  ngOnInit() {
    this.loadData();
    this.startAutoRefresh();
    this.triggerAIWasteAlerts();
  }

  triggerAIWasteAlerts() {
    if (!this.aiService.wasteEnabled) return;
    this.aiWasteLoading = true;

    // Obtener todo el inventario
    this.inventarioService.getItems().subscribe(res => {
      if (res.success && res.items.length > 0) {

        const all_inventory = res.items.map(i => ({
          nombre: i.nombre,
          cantidad: i.cantidad,
          unidad_medida: i.unidad_medida,
          categoria: i.categoria
        }));

        // Simulamos ingredientes próximos a vencer para el ejemplo
        // En la vida real, se filtrarían por fecha de caducidad si existiera en la BD.
        // Aquí tomamos los de "stock_bajo" o "critico" o los primeros 3.
        const expiring_items = res.items
          .filter(i => i.cantidad <= i.stock_minimo)
          .slice(0, 3)
          .map(i => ({
            name: i.nombre,
            expiry_days: Math.floor(Math.random() * 5) + 1, // Simulamos 1-5 días
            quantity: `${i.cantidad} ${i.unidad_medida || 'unidades'}`
          }));

        if (expiring_items.length === 0) return;

        this.aiService.getWasteAlerts({
          expiring_items,
          all_inventory,
          business_type: environment.business.type,
          restaurant_cuisine: environment.business.cuisine
        }).subscribe({
          next: (res) => {
            this.aiWasteResult = res;
            this.aiWasteLoading = false;
            this.cdr.detectChanges();
          },
          error: () => {
            this.aiWasteLoading = false;
            this.cdr.detectChanges();
          }
        });
      } else {
        this.aiWasteLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  sugerirEspecialAlAdmin(recipe: any, index: number) {
    this.aiMenuAddingId = index;
    const formData = new FormData();
    formData.append('nombre', 'Especial IA: ' + recipe.nombre);
    formData.append('descripcion', recipe.descripcion + ' [Ingredientes: ' + recipe.ingredientes_clave.join(', ') + ']');
    formData.append('precio', (recipe.precio_sugerido || Object.keys(recipe).length * 10).toString());
    formData.append('categoria', 'comida');
    formData.append('habilitado', '0'); // Se añade inhabilitado para que el administrador lo autorice

    this.productsService.createProduct(formData).subscribe({
      next: (res) => {
        this.aiMenuAddingId = null;
        if (!res.error) {
          this.abrirAlert('Notificación Enviada', 'La sugerencia del especial "' + recipe.nombre + '" ha sido enviada al administrador para su revisión y activación.', 'info');
        } else {
          this.abrirAlert('Error', res.message, 'danger');
        }
        this.cdr.detectChanges();
      },
      error: (e) => {
        this.aiMenuAddingId = null;
        this.abrirAlert('Error al Conectar', 'No se pudo enviar la recomendación, revisa tu conexión', 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  ngOnDestroy() {
    this.stopAutoRefresh();
  }

  loadData() {
    this.loading = true;
    this.errorMessage = null;

    this.cocinaService.getData().subscribe({
      next: (res) => {
        try {
          if (res && res.error === false) {
            this.data = res;
          } else {
            this.errorMessage = res?.message || 'Error al obtener las órdenes';
          }
        } catch (e: any) {
          this.errorMessage = 'Excepción procesando datos de cocina.';
        } finally {
          this.loading = false;
          this.cdr.detectChanges();
        }
      },
      error: (err) => {
        this.errorMessage = "Error de conexión HTTP. Intenta recargar la página.";
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  startAutoRefresh() {
    // runOutsideAngular para evitar que el tick del timer dispare CD en WebView
    this.intervalId = this.ngZone.runOutsideAngular(() =>
      setInterval(() => {
        if (this.autoRefreshEnabled && !this.loading) {
          this.ngZone.run(() => this.loadData());
        }
      }, 5000)
    );
  }

  stopAutoRefresh() {
    if (this.intervalId) clearInterval(this.intervalId);
  }

  toggleAutoRefresh() {
    this.autoRefreshEnabled = !this.autoRefreshEnabled;
  }

  iniciarPreparacion(ordenId: number) {
    this.cocinaService.actualizarEstado(ordenId, 'preparacion').subscribe({
      next: (res) => {
        if (!res.error) {
          this.loadData();
        } else {
          this.abrirAlert('Error', res.message, 'danger');
        }
      }
    });
  }

  completarOrden(ordenId: number) {
    this.abrirConfirm(
      'Completar Orden',
      '¿Marcar la orden #' + ordenId + ' como lista?',
      'info',
      'check_circle',
      '¡Listo!',
      () => {
        this.cocinaService.actualizarEstado(ordenId, 'listo').subscribe({
          next: (res) => {
            if (!res.error) this.loadData();
            else this.abrirAlert('Error', res.message, 'danger');
          }
        });
      }
    );
  }

  cancelarOrden(ordenId: number) {
    this.abrirConfirm(
      'Cancelar Orden',
      '¿Está seguro de cancelar la orden #' + ordenId + '?\nEsta acción no se puede deshacer.',
      'danger',
      'delete_forever',
      'Sí, Cancelar',
      () => {
        this.cocinaService.actualizarEstado(ordenId, 'cancelado').subscribe({
          next: (res) => {
            if (!res.error) this.loadData();
            else this.abrirAlert('Error', res.message, 'danger');
          }
        });
      }
    );
  }

  abrirRechazar(ordenId: number, productoId: number, itemNombre: string) {
    this.rechazarData = {
      ordenId,
      productoId,
      nombre: itemNombre,
      motivo: 'Agotado'
    };
    this.showRechazarModal = true;
  }

  cerrarRechazar() {
    this.showRechazarModal = false;
  }

  confirmarRechazo() {
    this.loading = true;
    this.showRechazarModal = false;

    this.cocinaService.rechazarItem(
      this.rechazarData.ordenId,
      this.rechazarData.productoId,
      this.rechazarData.motivo || 'Agotado'
    ).subscribe({
      next: (res) => {
        this.loading = false;
        if (!res.error) {
          this.loadData();
        } else {
          this.abrirAlert('Error', res.message, 'danger');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.loading = false;
        this.abrirAlert('Error', 'Error de red al notificar', 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  // Confirm Helpers
  abrirConfirm(title: string, message: string, type: string, icon: string, confirmText: string, action: () => void) {
    this.confirmData = {
      title, message, type, icon, confirmText, cancelText: 'Cancelar', action
    };
    this.showConfirmModal = true;
    this.cdr.detectChanges();
  }

  abrirAlert(title: string, message: string, type: string = 'info') {
    this.confirmData = {
      title,
      message,
      type,
      icon: type === 'danger' ? 'warning' : 'info',
      confirmText: 'Entendido',
      cancelText: '',
      action: () => { }
    };
    this.showConfirmModal = true;
    this.cdr.detectChanges();
  }

  cerrarConfirm() {
    this.showConfirmModal = false;
  }

  ejecutarConfirm() {
    this.showConfirmModal = false;
    if (this.confirmData.action) this.confirmData.action();
  }

  tieneMasOrdenes(mesa: string, currentId: number): boolean {
    if (!this.data) return false;
    return this.data.ordenes_pendientes.some(o => o.mesa === mesa && o.id !== currentId) ||
      this.data.ordenes_preparando.some(o => o.mesa === mesa && o.id !== currentId);
  }

  get consolidado(): { nombre: string, cantidad: number }[] {
    if (!this.data) return [];
    const map = new Map<string, number>();
    const allOrders = [...this.data.ordenes_pendientes, ...this.data.ordenes_preparando];

    allOrders.forEach(o => {
      o.items.forEach(it => {
        const current = map.get(it.nombre) || 0;
        // Force numeric addition to avoid string concatenation
        map.set(it.nombre, Number(current) + Number(it.cantidad));
      });
    });

    return Array.from(map.entries()).map(([nombre, cantidad]) => ({ nombre, cantidad }));
  }
}

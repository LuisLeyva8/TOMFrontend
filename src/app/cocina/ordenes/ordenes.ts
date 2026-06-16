import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { Subscription } from 'rxjs';
import { CocinaService, CocinaData, OrdenCocina } from '../cocina.service';
import { InventarioService } from '../../admin/inventario/inventario.service';
import { AiService, WasteAlertResponse } from '../../admin/ai.service';
import { environment } from '../../../environments/environment';
import { ProductsService } from '../../admin/products/products.service';
import { NotificationSoundService } from '../../shared/services/notification-sound.service';
import { NotificationService } from '../../shared/services/notification.service';
import { WsService } from '../../shared/services/ws.service';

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
  errorMessage: string | null = null;
  private knownOrderStats: Map<number, number> = new Map();
  private wsSub: Subscription | null = null;
  private wsConnSub: Subscription | null = null;
  private pendingRefresh = false;

  // AI Waste
  aiWasteLoading = false;
  aiWasteResult: WasteAlertResponse | null = null;
  aiMenuAddingId: number | null = null;
  shownRecipeNames: string[] = [];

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
    private inventarioService: InventarioService,
    private aiService: AiService,
    private productsService: ProductsService,
    private soundService: NotificationSoundService,
    private notify: NotificationService,
    private wsService: WsService
  ) { }

  get esModoAdmin(): boolean {
    return parseInt(localStorage.getItem('user_role') || '0', 10) === 1;
  }

  get aiEnabled(): boolean {
    return this.aiService.wasteEnabled;
  }

  ngOnInit() {
    this.loadData();
    this.triggerAIWasteAlerts();
    this.wsService.connect();
    this.wsSub = this.wsService.on('cocina_update').subscribe(() => {
      if (this.autoRefreshEnabled) {
        if (!this.loading) {
          this.loadData();
        } else {
          this.pendingRefresh = true;
        }
      }
    });
    this.wsConnSub = this.wsService.on('ws_connected').subscribe(() => {
      this.loadData();
    });
  }

  triggerAIWasteAlerts(force: boolean = false) {
    if (!this.aiService.wasteEnabled) return;

    if (force && this.aiWasteResult) {
      // Collect current names to avoid duplication in the next request
      const currentNames = this.aiWasteResult.daily_specials.map(s => s.nombre);
      currentNames.forEach(n => {
        if (!this.shownRecipeNames.includes(n)) {
          this.shownRecipeNames.push(n);
        }
      });
    }

    this.aiWasteLoading = true;

    this.inventarioService.getItems().subscribe(res => {
      if (res.success && res.items.length > 0) {
        const all_inventory = res.items.map(i => ({
          nombre: i.nombre,
          cantidad: i.cantidad,
          unidad_medida: i.unidad_medida,
          categoria: i.categoria
        }));

        const expiring_items = res.items
          .filter(i => i.cantidad <= i.stock_minimo)
          .slice(0, 10)
          .map(i => ({
            name: i.nombre,
            expiry_days: Math.floor(Math.random() * 5) + 1,
            quantity: `${i.cantidad} ${i.unidad_medida || 'unidades'}`
          }));

        if (expiring_items.length === 0) {
          this.aiWasteLoading = false;
          return;
        }

        this.aiService.getWasteAlerts({
          expiring_items,
          all_inventory,
          business_type: environment.business.type,
          restaurant_cuisine: environment.business.cuisine,
          exclude_names: this.shownRecipeNames
        }, force).subscribe({
          next: (res) => {
            if (force && this.aiWasteResult) {
              // Replace with new ones for better "variety" feel, but keep exclusion list growing
              this.aiWasteResult = {
                ...res,
                daily_specials: res.daily_specials
              };
            } else {
              this.aiWasteResult = res;
            }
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
    const suggestion = {
      nombre: 'Especial IA: ' + recipe.nombre,
      descripcion: recipe.descripcion + ' [Ingredientes: ' + recipe.ingredientes_clave.join(', ') + ']',
      precio: parseFloat(recipe.precio_sugerido || (Object.keys(recipe).length * 10).toString()),
      categoria: 'comida',
      imagen: recipe.imagen || null
    };

    this.aiService.createSuggestion(suggestion).subscribe({
      next: (res) => {
        this.aiMenuAddingId = null;
        if (!res.error) {
          this.abrirAlert('Sugerencia Enviada', 'La propuesta "' + recipe.nombre + '" ha sido enviada al administrador.', 'info');
        } else {
          this.abrirAlert('Error', res.message, 'danger');
        }
        this.cdr.detectChanges();
      },
      error: (e) => {
        this.aiMenuAddingId = null;
        this.abrirAlert('Error al Conectar', 'No se pudo enviar la sugerencia', 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  ngOnDestroy() {
    this.wsSub?.unsubscribe();
    this.wsConnSub?.unsubscribe();
  }

  loadData() {
    this.loading = true;
    this.pendingRefresh = false;
    this.cocinaService.getData().subscribe({
      next: (res) => {
        try {
          if (res && res.error === false) {
            let saved = JSON.parse(localStorage.getItem('cocina_checks') || '{}');
            (res.ordenes_preparando || []).forEach((o: any) => {
              (o.items || []).forEach((i: any) => {
                if (i.item_estado === 'listo' || i.item_estado === 'entregado') {
                  i._checked = true;
                  delete saved[i.item_id];
                } else if (saved[i.item_id]) {
                  i._checked = true;
                }
              });
            });
            localStorage.setItem('cocina_checks', JSON.stringify(saved));

            this.checkForNewOrders(res);
            this.data = res;
          } else {
            this.errorMessage = res?.message || 'Error al obtener las órdenes';
          }
        } catch (e: any) {
          this.errorMessage = 'Excepción procesando datos de cocina.';
        } finally {
          this.loading = false;
          this.cdr.detectChanges();
          if (this.pendingRefresh) {
            this.pendingRefresh = false;
            this.loadData();
          }
        }
      },
      error: (err) => {
        this.errorMessage = "Error de conexión HTTP.";
        this.loading = false;
        this.cdr.detectChanges();
        if (this.pendingRefresh) {
          this.pendingRefresh = false;
          this.loadData();
        }
      }
    });
  }

  private checkForNewOrders(res: CocinaData) {
    const allOrders = [...(res.ordenes_pendientes || []), ...(res.ordenes_preparando || [])];
    
    if (!this.data) {
        // First load, seed stats
        allOrders.forEach(o => {
            this.knownOrderStats.set(o.id, (o.items || []).length);
        });
        return;
    }

    let hasNew = false;
    let hasUpdate = false;

    allOrders.forEach((o: OrdenCocina) => {
      const oldCount = this.knownOrderStats.get(o.id);
      const newCount = (o.items || []).length;

      if (oldCount === undefined) {
        this.knownOrderStats.set(o.id, newCount);
        hasNew = true;
        this.notify.info(`Nueva orden de la Mesa ${o.mesa}`, `Orden #${o.id}`);
      } else if (newCount > oldCount) {
        this.knownOrderStats.set(o.id, newCount);
        hasUpdate = true;
        this.notify.warning(`Se agregaron productos a la Mesa ${o.mesa}`, `Actualización #${o.id}`);
      }
    });

    if (hasNew || hasUpdate) {
      this.soundService.playSound('nueva-orden');
    }
  }

  toggleAutoRefresh() {
    this.autoRefreshEnabled = !this.autoRefreshEnabled;
  }

  iniciarPreparacion(ordenId: number) {
    this.cocinaService.actualizarEstado(ordenId, 'preparacion').subscribe({
      next: (res) => {
        if (!res.error) this.loadData();
        else this.abrirAlert('Error', res.message, 'danger');
      }
    });
  }

  completarOrden(ordenId: number) {
    this.abrirConfirm(
      'Completar Orden',
      '¿Marcar toda la orden #' + ordenId + ' como lista?',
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

  toggleItemCheck(item: any, orden: any) {
    if (item.item_estado === 'entregado') return;
    
    if (item.item_estado === 'listo') {
        this.loading = true;
        this.cocinaService.revertirItem(orden.id, item.item_id).subscribe({
           next: () => {
              item.item_estado = 'preparacion';
              item._checked = false;
              this.loading = false;
              this.cdr.detectChanges();
           },
           error: () => { 
              this.loading = false; 
              this.abrirAlert('Error al Revertir', 'Acción no permitida', 'danger');
              this.cdr.detectChanges();
           }
        });
        return;
    }
    
    item._checked = !item._checked;
    let saved = JSON.parse(localStorage.getItem('cocina_checks') || '{}');
    if (item._checked) saved[item.item_id] = true;
    else delete saved[item.item_id];
    localStorage.setItem('cocina_checks', JSON.stringify(saved));
    this.cdr.detectChanges();
  }

  hasCheckedItems(orden: any): boolean {
    return orden.items && orden.items.some((i: any) => i._checked && i.item_estado !== 'entregado');
  }

  todosCheckeados(orden: any): boolean {
    if (!orden.items || orden.items.length === 0) return false;
    return orden.items.every((i: any) => i._checked || i.item_estado === 'listo' || i.item_estado === 'entregado');
  }

  notificarMesero(orden: any) {
    const checkedItemIds = orden.items.filter((i: any) => i._checked).map((i: any) => i.item_id);
    if (checkedItemIds.length === 0) return;

    this.loading = true;
    this.cocinaService.marcarItems(orden.id, checkedItemIds).subscribe({
      next: (res) => {
        this.loading = false;
        if (!res.error) {
          let saved = JSON.parse(localStorage.getItem('cocina_checks') || '{}');
          checkedItemIds.forEach((cid: number) => delete saved[cid]);
          localStorage.setItem('cocina_checks', JSON.stringify(saved));
          this.abrirAlert('Éxito', res.message, 'info');
          this.loadData(); 
        } else {
          this.abrirAlert('Error', res.message, 'danger');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.loading = false;
        this.abrirAlert('Error', 'Error de red', 'danger');
        this.cdr.detectChanges();
      }
    });
  }

  cancelarOrden(ordenId: number) {
    this.abrirConfirm('Cancelar Orden','¿Seguro?','danger','delete_forever','Sí', () => {
        this.cocinaService.actualizarEstado(ordenId, 'cancelada').subscribe({
          next: (res) => {
            if (!res.error) this.loadData();
            else this.abrirAlert('Error', res.message, 'danger');
          }
        });
    });
  }

  abrirRechazar(ordenId: number, productoId: number, itemNombre: string) {
    this.rechazarData = { ordenId, productoId, nombre: itemNombre, motivo: 'Agotado' };
    this.showRechazarModal = true;
  }

  cerrarRechazar() { this.showRechazarModal = false; }

  confirmarRechazo() {
    this.loading = true;
    this.showRechazarModal = false;
    this.cocinaService.rechazarItem(this.rechazarData.ordenId, this.rechazarData.productoId, this.rechazarData.motivo || 'Agotado').subscribe({
      next: (res) => {
        this.loading = false;
        if (!res.error) this.loadData();
        else this.abrirAlert('Error', res.message, 'danger');
        this.cdr.detectChanges();
      },
      error: () => {
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  abrirConfirm(title: string, message: string, type: string, icon: string, confirmText: string, action: () => void) {
    this.confirmData = { title, message, type, icon, confirmText, cancelText: 'Cancelar', action };
    this.showConfirmModal = true;
    this.cdr.detectChanges();
  }

  abrirAlert(title: string, message: string, type: string = 'info') {
    this.confirmData = { title, message, type, icon: type === 'danger' ? 'warning' : 'info', confirmText: 'OK', cancelText: '', action: () => { } };
    this.showConfirmModal = true;
    this.cdr.detectChanges();
  }

  cerrarConfirm() { this.showConfirmModal = false; }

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
    [...this.data.ordenes_pendientes, ...this.data.ordenes_preparando].forEach(o => {
      o.items.forEach(it => {
        const current = map.get(it.nombre) || 0;
        map.set(it.nombre, Number(current) + Number(it.cantidad));
      });
    });
    return Array.from(map.entries()).map(([nombre, cantidad]) => ({ nombre, cantidad }));
  }
}

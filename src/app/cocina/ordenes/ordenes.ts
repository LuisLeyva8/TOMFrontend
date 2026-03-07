import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CocinaService, CocinaData } from '../cocina.service';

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
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit() {
    this.loadData();
    this.startAutoRefresh();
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
    this.intervalId = setInterval(() => {
      if (this.autoRefreshEnabled && !this.loading) {
        this.loadData();
      }
    }, 5000);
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

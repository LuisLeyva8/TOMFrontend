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
    }, 10000);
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
        } else alert(res.message);
      }
    });
  }

  completarOrden(ordenId: number) {
    if (confirm('¿Marcar la orden #' + ordenId + ' como lista?')) {
      this.cocinaService.actualizarEstado(ordenId, 'listo').subscribe({
        next: (res) => {
          if (!res.error) this.loadData();
          else alert(res.message);
        }
      });
    }
  }

  cancelarOrden(ordenId: number) {
    if (confirm('¿Está seguro de cancelar la orden #' + ordenId + '?\nEsta acción no se puede deshacer.')) {
      this.cocinaService.actualizarEstado(ordenId, 'cancelado').subscribe({
        next: (res) => {
          if (!res.error) this.loadData();
          else alert(res.message);
        }
      });
    }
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
          alert(res.message);
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.loading = false;
        alert('Error de red al notificar');
        this.cdr.detectChanges();
      }
    });
  }
}

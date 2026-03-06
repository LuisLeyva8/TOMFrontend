import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { MeseroService, OrdenMesero } from '../mesero.service';

@Component({
    selector: 'app-mis-ordenes',
    standalone: false,
    templateUrl: './mis-ordenes.html',
    styleUrls: ['./mis-ordenes.scss']
})
export class MisOrdenes implements OnInit {
    ordenes: OrdenMesero[] = [];
    isLoading = true;
    error = '';
    filtroFecha = new Date().toISOString().slice(0, 10);

    // Modal detalle
    showDetalleModal = false;
    detalleOrden: any = null;
    cargandoDetalle = false;

    // Modal cancelar
    showCancelarModal = false;
    cancelOrdenId = 0;
    cancelMotivo = '';
    cancelComentarios = '';
    cancelando = false;
    cancelMotivoOpciones = [
        'Error en toma de pedido',
        'Cliente se retiró',
        'Producto no disponible',
        'Solicitud del cliente',
        'Otro'
    ];

    constructor(private meseroService: MeseroService, private cdr: ChangeDetectorRef) { }

    ngOnInit(): void {
        this.loadOrdenes();
    }

    loadOrdenes(): void {
        this.isLoading = true;
        this.meseroService.getMisOrdenes(this.filtroFecha).subscribe({
            next: (res) => {
                this.ordenes = res.error ? [] : res.ordenes;
                this.isLoading = false;
                this.cdr.detectChanges();
            },
            error: () => {
                this.error = 'Error al cargar órdenes';
                this.isLoading = false;
                this.cdr.detectChanges();
            }
        });
    }

    verDetalle(orden_id: number): void {
        this.cargandoDetalle = true;
        this.showDetalleModal = true;
        this.detalleOrden = null;
        this.meseroService.getDetalleOrden(orden_id).subscribe({
            next: (res) => {
                this.detalleOrden = res.error ? null : res.orden;
                this.cargandoDetalle = false;
                this.cdr.detectChanges();
            },
            error: () => {
                this.cargandoDetalle = false;
                this.cdr.detectChanges();
            }
        });
    }

    abrirCancelar(orden_id: number): void {
        this.cancelOrdenId = orden_id;
        this.cancelMotivo = '';
        this.cancelComentarios = '';
        this.showCancelarModal = true;
    }

    confirmarCancelacion(): void {
        if (!this.cancelMotivo) return;
        this.cancelando = true;
        this.meseroService.cancelarOrden(this.cancelOrdenId, this.cancelMotivo, this.cancelComentarios).subscribe({
            next: () => {
                this.showCancelarModal = false;
                this.cancelando = false;
                this.loadOrdenes();
            },
            error: () => {
                this.cancelando = false;
                alert('Error al cancelar la orden');
            }
        });
    }

    completarOrden(orden_id: number): void {
        if (!confirm('¿Completar esta orden y liberar la mesa?')) return;
        this.meseroService.completarOrden(orden_id).subscribe({
            next: () => { this.showDetalleModal = false; this.loadOrdenes(); },
            error: () => alert('Error al completar orden')
        });
    }

    // Helpers
    getEstadoClase(estado: string): string {
        switch (estado?.toLowerCase()) {
            case 'pendiente': return 'bg-amber-900/40 text-amber-300 border-amber-700/50';
            case 'preparacion':
            case 'preparando': return 'bg-blue-900/40 text-blue-300 border-blue-700/50';
            case 'listo': return 'bg-emerald-900/40 text-emerald-300 border-emerald-700/50';
            case 'completada': return 'bg-slate-700/40 text-slate-400 border-slate-600/50';
            case 'cancelado': return 'bg-red-900/40 text-red-400 border-red-700/50';
            default: return 'bg-slate-700/40 text-slate-400';
        }
    }

    formatMonto(n: number): string {
        return '$' + (n ?? 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }

    formatFecha(fecha: string): string {
        if (!fecha) return '-';
        try { return new Date(fecha).toLocaleString('es-MX', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }); }
        catch { return fecha; }
    }

    get ordenesActivas(): OrdenMesero[] {
        return this.ordenes.filter(o => !['completada', 'cancelado'].includes(o.estado?.toLowerCase()));
    }
}

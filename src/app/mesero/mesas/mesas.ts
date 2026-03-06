import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { MeseroService, Mesa } from '../mesero.service';

@Component({
    selector: 'app-mesas-mesero',
    standalone: false,
    templateUrl: './mesas.html',
    styleUrls: ['./mesas.scss']
})
export class MesasMesero implements OnInit, OnDestroy {
    mesas: Mesa[] = [];
    isLoading = true;
    error = '';

    // Modal cancelar orden
    showCancelarModal = false;
    cancelOrdenId = 0;
    cancelMotivoOpciones = [
        'Error en toma de pedido',
        'Cliente se retiró',
        'Producto no disponible',
        'Solicitud del cliente',
        'Otro'
    ];
    cancelMotivo = '';
    cancelComentarios = '';
    cancelando = false;

    // Modal detalle
    showDetalleModal = false;
    detalleOrden: any = null;
    cargandoDetalle = false;

    private autoRefreshInterval: any;

    constructor(
        private meseroService: MeseroService,
        private router: Router,
        private cdr: ChangeDetectorRef
    ) { }

    ngOnInit(): void {
        this.loadMesas();
        // Auto-refresh cada 15 segundos
        this.autoRefreshInterval = setInterval(() => this.loadMesas(true), 15000);
    }

    ngOnDestroy(): void {
        if (this.autoRefreshInterval) clearInterval(this.autoRefreshInterval);
    }

    loadMesas(silent = false): void {
        if (!silent) this.isLoading = true;
        this.meseroService.getMesas().subscribe({
            next: (res) => {
                if (!res.error) this.mesas = res.mesas;
                else this.error = 'Error al cargar mesas';
                this.isLoading = false;
                this.cdr.detectChanges();
            },
            error: () => {
                this.error = 'Error de conexión';
                this.isLoading = false;
                this.cdr.detectChanges();
            }
        });
    }

    irANuevaOrden(mesa: Mesa): void {
        this.router.navigate(['/mesero/nueva-orden'], {
            queryParams: { mesa: mesa.numero }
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
                this.loadMesas();
            },
            error: () => {
                this.cancelando = false;
                alert('Error al cancelar la orden');
            }
        });
    }

    completarOrden(orden_id: number): void {
        if (!confirm('¿Marcar esta orden como completada y liberar la mesa?')) return;
        this.meseroService.completarOrden(orden_id).subscribe({
            next: () => this.loadMesas(),
            error: () => alert('Error al completar la orden')
        });
    }

    // Helpers
    getEstadoMesaClass(estado: string): string {
        switch (estado?.toLowerCase()) {
            case 'libre': return 'border-emerald-500/50 bg-emerald-900/10';
            case 'ocupada': return 'border-orange-500/50 bg-orange-900/10';
            case 'reservada': return 'border-blue-500/50 bg-blue-900/10';
            case 'mantenimiento': return 'border-slate-500/50 bg-slate-800/30';
            default: return 'border-slate-600/50 bg-slate-800/20';
        }
    }

    getEstadoMesaBadge(estado: string): string {
        switch (estado?.toLowerCase()) {
            case 'libre': return 'bg-emerald-900/50 text-emerald-300 border border-emerald-700/50';
            case 'ocupada': return 'bg-orange-900/50 text-orange-300 border border-orange-700/50';
            case 'reservada': return 'bg-blue-900/50 text-blue-300 border border-blue-700/50';
            case 'mantenimiento': return 'bg-slate-700/50 text-slate-400 border border-slate-600/50';
            default: return 'bg-slate-700/50 text-slate-400';
        }
    }

    getEstadoOrdenClase(estado: string): string {
        switch (estado?.toLowerCase()) {
            case 'pendiente': return 'text-amber-400 bg-amber-900/30';
            case 'preparacion':
            case 'preparando': return 'text-blue-400 bg-blue-900/30';
            case 'listo': return 'text-green-400 bg-green-900/30';
            case 'entregado': return 'text-emerald-400 bg-emerald-900/30';
            default: return 'text-slate-400 bg-slate-800/30';
        }
    }

    getMesaIcon(estado: string): string {
        switch (estado?.toLowerCase()) {
            case 'libre': return 'table_restaurant';
            case 'ocupada': return 'restaurant';
            case 'reservada': return 'event_seat';
            default: return 'do_not_disturb';
        }
    }

    formatMonto(n: number): string {
        return '$' + (n ?? 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }

    formatHora(fecha: string): string {
        if (!fecha) return '-';
        try { return new Date(fecha).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }); }
        catch { return fecha; }
    }

    get mesasLibres(): number {
        return this.mesas.filter(m => m.estado?.toLowerCase() === 'libre').length;
    }
    get mesasOcupadas(): number {
        return this.mesas.filter(m => m.estado?.toLowerCase() === 'ocupada').length;
    }
}

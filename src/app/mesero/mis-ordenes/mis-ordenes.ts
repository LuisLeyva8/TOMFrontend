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
    filtroFecha = ''; // Por defecto vacio para mostrar todo
    limpiando = false;

    // Modal detalle
    showDetalleModal = false;
    detalleOrden: any = null;
    cargandoDetalle = false;

    // Modal cancelar
    showCancelarModal = false;
    cancelOrdenId = 0;
    cancelMotivo = '';
    cancelComentarios = '';
    cerrandoCuenta = false;
    cancelando = false;

    // Modal cancelar item
    showCancelarItemModal = false;
    cancelItemData = {
        orden_id: 0,
        producto_id: 0,
        cantidad: 1,
        maxCantidad: 1,
        productoNombre: ''
    };
    cancelItemMotivo = '';
    cancelItemComentarios = '';
    cancelandoItem = false;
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
        this.meseroService.getMisOrdenes(this.filtroFecha || undefined).subscribe({
            next: (res) => {
                this.ordenes = res.error ? [] : res.ordenes;
                this.isLoading = false;
                this.cdr.markForCheck();
            },
            error: () => {
                this.error = 'Error al cargar órdenes';
                this.isLoading = false;
                this.cdr.markForCheck();
            }
        });
    }

    limpiarHistorial(): void {
        if (!confirm('¿Deseas limpiar tu historial de órdenes? Las órdenes actuales dejarán de aparecer en esta sección, pero seguirán registradas en el sistema.')) return;

        this.limpiando = true;
        this.meseroService.limpiarHistorial().subscribe({
            next: (res) => {
                this.limpiando = false;
                if (!res.error) {
                    this.loadOrdenes();
                } else {
                    alert('Error al limpiar historial');
                }
                this.cdr.markForCheck();
            },
            error: () => {
                this.limpiando = false;
                alert('Error de conexión');
                this.cdr.markForCheck();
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
                this.cdr.markForCheck();
            },
            error: () => {
                this.cargandoDetalle = false;
                this.cdr.markForCheck();
            }
        });
    }

    cerrarDetalle(): void {
        this.showDetalleModal = false;
        this.detalleOrden = null;
    }

    abrirCancelar(orden_id: number): void {
        this.cancelOrdenId = orden_id;
        this.cancelMotivo = '';
        this.cancelComentarios = '';
        this.showCancelarModal = true;
    }

    cerrarCancelar(): void {
        this.showCancelarModal = false;
    }

    confirmarCancelacion(): void {
        if (!this.cancelMotivo) return;
        this.cancelando = true;
        this.meseroService.cancelarOrden(this.cancelOrdenId, this.cancelMotivo, this.cancelComentarios).subscribe({
            next: () => {
                this.showCancelarModal = false;
                this.cancelando = false;
                this.loadOrdenes();
                this.cdr.markForCheck();
            },
            error: () => {
                this.cancelando = false;
                alert('Error al cancelar la orden');
                this.cdr.markForCheck();
            }
        });
    }

    completarOrden(orden_id: number): void {
        if (!confirm('¿Completar esta orden y liberar la mesa?')) return;
        this.meseroService.completarOrden(orden_id).subscribe({
            next: () => {
                this.showDetalleModal = false;
                this.loadOrdenes();
                this.cdr.markForCheck();
            },
            error: () => {
                alert('Error al completar orden');
                this.cdr.markForCheck();
            }
        });
    }

    cerrarCuenta(orden_id: number): void {
        if (!confirm('¿Seguro que deseas cerrar esta cuenta? Una vez cerrada, pasará a caja para su cobro y no se podrán agregar más productos.')) return;
        this.cerrandoCuenta = true;
        this.meseroService.cerrarCuenta(orden_id).subscribe({
            next: (res) => {
                this.cerrandoCuenta = false;
                if (!res.error) {
                    this.verDetalle(orden_id);
                    this.loadOrdenes();
                } else {
                    alert(res.message || 'Error al cerrar cuenta');
                }
                this.cdr.markForCheck();
            },
            error: () => {
                this.cerrandoCuenta = false;
                alert('Error de conexión al cerrar cuenta');
                this.cdr.markForCheck();
            }
        });
    }

    abrirCancelarItem(orden_id: number, item: any): void {
        this.cancelItemData = {
            orden_id: orden_id,
            producto_id: item.producto_id,
            cantidad: 1,
            maxCantidad: item.cantidad,
            productoNombre: item.nombre
        };
        this.cancelItemMotivo = '';
        this.cancelItemComentarios = '';
        this.showCancelarItemModal = true;
    }

    cerrarCancelarItem(): void {
        this.showCancelarItemModal = false;
    }

    confirmarCancelacionItem(): void {
        if (!this.cancelItemMotivo || this.cancelItemData.cantidad < 1 || this.cancelItemData.cantidad > this.cancelItemData.maxCantidad) return;

        this.cancelandoItem = true;
        this.meseroService.cancelarItem(
            this.cancelItemData.orden_id,
            this.cancelItemData.producto_id,
            this.cancelItemData.cantidad,
            this.cancelItemMotivo,
            this.cancelItemComentarios
        ).subscribe({
            next: (res) => {
                this.cancelandoItem = false;
                this.showCancelarItemModal = false;
                if (!res.error) {
                    alert('Producto(s) cancelado(s) exitosamente');
                    // Recargar detalles y tabla
                    this.verDetalle(this.cancelItemData.orden_id);
                    this.loadOrdenes();
                } else {
                    alert(res.message || 'Error al cancelar producto');
                }
                this.cdr.markForCheck();
            },
            error: () => {
                this.cancelandoItem = false;
                alert('Error de conexión al cancelar producto');
                this.cdr.markForCheck();
            }
        });
    }

    // Helpers
    getEstadoClase(estado: string, comentarios?: string): string {
        if (this.tieneAgotado(comentarios || '')) {
            return 'bg-red-600 text-white border-red-700 animate-pulse font-black';
        }

        switch (estado?.toLowerCase()) {
            case 'pendiente': return 'bg-amber-900/40 text-amber-300 border-amber-700/50';
            case 'preparacion':
            case 'preparando': return 'bg-blue-900/40 text-blue-300 border-blue-700/50';
            case 'listo': return 'bg-emerald-900/40 text-emerald-300 border-emerald-700/50';
            case 'por_pagar': return 'bg-indigo-900/40 text-indigo-300 border-indigo-700/50';
            case 'entregado': return 'bg-indigo-900/40 text-indigo-300 border-indigo-700/50';
            case 'completada': return 'bg-slate-700/40 text-slate-400 border-slate-600/50';
            case 'cancelado': return 'bg-red-900/40 text-red-400 border-red-700/50';
            default: return 'bg-slate-700/40 text-slate-400';
        }
    }

    formatMonto(n: any): string {
        const val = Number(n) || 0;
        return '$' + val.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }

    tieneAgotado(comentarios: string): boolean {
        return (comentarios || '').includes('[AGOTADO]');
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

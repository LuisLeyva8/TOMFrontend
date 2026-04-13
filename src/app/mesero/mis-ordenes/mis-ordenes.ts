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
    filtroFecha = '';
    limpiando = false;

    // Modal detalle
    showDetalleModal = false;
    detalleOrden: any = null;
    cargandoDetalle = false;

    // Modal cancelar orden
    showCancelarModal = false;
    cancelOrdenId = 0;
    cancelMotivo = '';
    cancelComentarios = '';
    cerrandoCuenta = false;
    cancelando = false;

    // Modal cancelar item
    showCancelarItemModal = false;
    cancelItemData = { orden_id: 0, producto_id: 0, cantidad: 1, maxCantidad: 1, productoNombre: '' };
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

    // ── Modal Capturar Pago (Mesero) ──────────────────────────────────────
    showPagoModal = false;
    pagoOrden: any = null;
    metodosPago: { id: number; nombre: string; icono: string }[] = [];
    pagosSeleccionados: { metodo: string; monto: number | null }[] = [];
    propinaOpcion: '5' | '10' | '15' | '20' | '30' | 'otro' | 'sin' = 'sin';
    propinaCustom: number | null = null;
    capturandoPago = false;
    errorPago = '';

    get subtotalPago(): number {
        return parseFloat(this.pagoOrden?.subtotal) || parseFloat(this.pagoOrden?.total) || 0;
    }
    get propinaCalculada(): number {
        if (this.propinaOpcion === 'sin') return 0;
        if (this.propinaOpcion === 'otro') return +(this.propinaCustom || 0);
        return Math.round(this.subtotalPago * (parseInt(this.propinaOpcion) / 100) * 100) / 100;
    }
    get totalConPropina(): number {
        return Math.round((this.subtotalPago + this.propinaCalculada) * 100) / 100;
    }
    get sumaPagos(): number {
        return Math.round(this.pagosSeleccionados.reduce((acc, p) => acc + (+(p.monto || 0)), 0) * 100) / 100;
    }
    get diferenciaPagos(): number {
        return Math.abs(this.sumaPagos - this.totalConPropina);
    }
    get pagoValido(): boolean {
        return this.pagosSeleccionados.length > 0
            && this.pagosSeleccionados.every(p => (+(p.monto || 0)) > 0)
            && this.diferenciaPagos < 0.05;
    }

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
        if (!confirm('¿Deseas limpiar tu historial de órdenes?')) return;
        this.limpiando = true;
        this.meseroService.limpiarHistorial().subscribe({
            next: (res) => {
                this.limpiando = false;
                if (!res.error) this.loadOrdenes();
                else alert('Error al limpiar historial');
                this.cdr.markForCheck();
            },
            error: () => { this.limpiando = false; alert('Error de conexión'); this.cdr.markForCheck(); }
        });
    }

    verDetalle(orden_id: number): void {
        this.cargandoDetalle = true;
        this.showDetalleModal = true;
        this.detalleOrden = null;
        this.meseroService.getDetalleOrden(orden_id).subscribe({
            next: (res) => { this.detalleOrden = res.error ? null : res.orden; this.cargandoDetalle = false; this.cdr.markForCheck(); },
            error: () => { this.cargandoDetalle = false; this.cdr.markForCheck(); }
        });
    }

    cerrarDetalle(): void { this.showDetalleModal = false; this.detalleOrden = null; }

    abrirCancelar(orden_id: number): void {
        this.cancelOrdenId = orden_id;
        this.cancelMotivo = '';
        this.cancelComentarios = '';
        this.showCancelarModal = true;
    }

    cerrarCancelar(): void { this.showCancelarModal = false; }

    confirmarCancelacion(): void {
        if (!this.cancelMotivo) return;
        this.cancelando = true;
        this.meseroService.cancelarOrden(this.cancelOrdenId, this.cancelMotivo, this.cancelComentarios).subscribe({
            next: () => { this.showCancelarModal = false; this.cancelando = false; this.loadOrdenes(); this.cdr.markForCheck(); },
            error: () => { this.cancelando = false; alert('Error al cancelar la orden'); this.cdr.markForCheck(); }
        });
    }

    completarOrden(orden_id: number): void {
        if (!confirm('¿Completar esta orden y liberar la mesa?')) return;
        this.meseroService.completarOrden(orden_id).subscribe({
            next: () => { this.showDetalleModal = false; this.loadOrdenes(); this.cdr.markForCheck(); },
            error: () => { alert('Error al completar orden'); this.cdr.markForCheck(); }
        });
    }

    cerrarCuenta(orden_id: number): void {
        if (!confirm('¿Seguro que deseas cerrar esta cuenta? Pasará a caja para su cobro y no se podrán agregar más productos.')) return;
        this.cerrandoCuenta = true;
        this.meseroService.cerrarCuenta(orden_id).subscribe({
            next: (res) => {
                this.cerrandoCuenta = false;
                if (!res.error) { this.verDetalle(orden_id); this.loadOrdenes(); }
                else alert(res.message || 'Error al cerrar cuenta');
                this.cdr.markForCheck();
            },
            error: () => { this.cerrandoCuenta = false; alert('Error de conexión al cerrar cuenta'); this.cdr.markForCheck(); }
        });
    }

    abrirCancelarItem(orden_id: number, item: any): void {
        this.cancelItemData = { orden_id, producto_id: item.producto_id, cantidad: 1, maxCantidad: item.cantidad, productoNombre: item.nombre };
        this.cancelItemMotivo = '';
        this.cancelItemComentarios = '';
        this.showCancelarItemModal = true;
    }

    cerrarCancelarItem(): void { this.showCancelarItemModal = false; }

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
                if (!res.error) { this.verDetalle(this.cancelItemData.orden_id); this.loadOrdenes(); }
                else alert(res.message || 'Error al cancelar producto');
                this.cdr.markForCheck();
            },
            error: () => { this.cancelandoItem = false; alert('Error de conexión al cancelar producto'); this.cdr.markForCheck(); }
        });
    }

    // ── Capturar Pago Modal ───────────────────────────────────────────────

    abrirCapturarPago(orden: any): void {
        this.pagoOrden = orden;
        this.pagosSeleccionados = [{ metodo: '', monto: null }];
        this.propinaOpcion = 'sin';
        this.propinaCustom = null;
        this.capturandoPago = false;
        this.errorPago = '';
        this.showPagoModal = true;

        // Cargar métodos de pago si no están disponibles
        if (this.metodosPago.length === 0) {
            this.meseroService.getMetodosPago().subscribe({
                next: (res) => {
                    this.metodosPago = res.error ? this.defaultMetodos() : res.metodos;
                    // Poner el primero como default
                    if (this.metodosPago.length > 0 && this.pagosSeleccionados[0]) {
                        this.pagosSeleccionados[0].metodo = this.metodosPago[0].nombre;
                        this.pagosSeleccionados[0].monto = this.subtotalPago;
                    }
                    this.cdr.markForCheck();
                },
                error: () => {
                    this.metodosPago = this.defaultMetodos();
                    if (this.pagosSeleccionados[0]) {
                        this.pagosSeleccionados[0].metodo = this.metodosPago[0].nombre;
                        this.pagosSeleccionados[0].monto = this.subtotalPago;
                    }
                    this.cdr.markForCheck();
                }
            });
        } else {
            if (this.pagosSeleccionados[0]) {
                this.pagosSeleccionados[0].metodo = this.metodosPago[0].nombre;
                this.pagosSeleccionados[0].monto = this.subtotalPago;
            }
        }
    }

    cerrarPagoModal(): void {
        this.showPagoModal = false;
        this.pagoOrden = null;
    }

    agregarMetodoPago(): void {
        this.pagosSeleccionados.push({ metodo: this.metodosPago[0]?.nombre || 'Efectivo', monto: null });
    }

    quitarMetodoPago(index: number): void {
        if (this.pagosSeleccionados.length > 1) {
            this.pagosSeleccionados.splice(index, 1);
        }
    }

    distribuirEquitativamente(): void {
        const total = this.totalConPropina;
        const count = this.pagosSeleccionados.length;
        const base = Math.floor((total / count) * 100) / 100;
        const resto = Math.round((total - base * (count - 1)) * 100) / 100;
        this.pagosSeleccionados.forEach((p, i) => {
            p.monto = i === count - 1 ? resto : base;
        });
    }

    confirmarCapturarPago(): void {
        if (!this.pagoValido) {
            this.errorPago = `La suma de pagos ($${this.sumaPagos.toFixed(2)}) debe ser igual al total ($${this.totalConPropina.toFixed(2)})`;
            return;
        }
        this.errorPago = '';
        this.capturandoPago = true;

        const propinaLabel = this.propinaOpcion === 'sin' ? null
            : this.propinaOpcion === 'otro' ? 'Otro'
            : `${this.propinaOpcion}%`;

        const payload = {
            propina_monto: this.propinaCalculada,
            propina_porcentaje: propinaLabel,
            pagos_detalle: this.pagosSeleccionados.map(p => ({ metodo: p.metodo, monto: +(p.monto || 0) }))
        };

        this.meseroService.capturarPago(this.pagoOrden.id, payload).subscribe({
            next: (res) => {
                this.capturandoPago = false;
                if (!res.error) {
                    this.showPagoModal = false;
                    this.loadOrdenes();
                } else {
                    this.errorPago = res.message || 'Error al capturar pago';
                }
                this.cdr.markForCheck();
            },
            error: (err) => {
                this.capturandoPago = false;
                this.errorPago = err?.error?.message || 'Error de conexión';
                this.cdr.markForCheck();
            }
        });
    }

    private defaultMetodos() {
        return [
            { id: 1, nombre: 'Efectivo', icono: 'payments' },
            { id: 2, nombre: 'Tarjeta', icono: 'credit_card' },
            { id: 3, nombre: 'Transferencia', icono: 'qr_code_scanner' },
            { id: 4, nombre: 'Vales', icono: 'local_offer' },
        ];
    }

    // ── Helpers ───────────────────────────────────────────────────────────

    getEstadoClase(estado: string, comentarios?: string): string {
        if (this.tieneAgotado(comentarios || '')) return 'bg-red-600 text-white border-red-700 animate-pulse font-black';
        switch (estado?.toLowerCase()) {
            case 'pendiente': return 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700/50';
            case 'preparacion':
            case 'preparando': return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700/50';
            case 'listo': return 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700/50';
            case 'precuenta': return 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/40 dark:text-purple-300 dark:border-purple-700/50';
            case 'pago_capturado': return 'bg-teal-100 text-teal-700 border-teal-200 dark:bg-teal-900/40 dark:text-teal-300 dark:border-teal-700/50';
            case 'por_pagar':
            case 'entregado': return 'bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-900/40 dark:text-indigo-300 dark:border-indigo-700/50';
            case 'completada': return 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-700/40 dark:text-slate-400 dark:border-slate-600/50';
            case 'cancelado': return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-900/40 dark:text-red-400 dark:border-red-700/50';
            default: return 'bg-slate-100 text-slate-500 dark:bg-slate-700/40 dark:text-slate-400';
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

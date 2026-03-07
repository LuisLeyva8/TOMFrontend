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
    cerrandoCuenta = false;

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

    // Modal detalle
    showDetalleModal = false;
    detalleOrden: any = null;
    cargandoDetalle = false;

    // Notificaciones
    notifications: any[] = [];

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
        // No actualizar si hay algún modal abierto para no interferir con la UI
        if (silent && (this.showDetalleModal || this.showCancelarModal)) return;

        if (!silent) this.isLoading = true;
        this.meseroService.getMesas().subscribe({
            next: (res) => {
                if (!res.error) {
                    this.checkChangesForNotifications(res.mesas);
                    this.mesas = res.mesas;
                } else {
                    this.error = 'Error al cargar mesas';
                }
                this.isLoading = false;
                this.cleanExpiredNotifications();
                this.cdr.detectChanges();
            },
            error: () => {
                this.error = 'Error de conexión';
                this.isLoading = false;
                this.cdr.detectChanges();
            }
        });
    }

    private checkChangesForNotifications(newMesas: Mesa[]) {
        newMesas.forEach(newMesa => {
            if (newMesa.orden_activa) {
                // Notificación de Agotado
                const comentarios = newMesa.orden_activa.comentarios || '';
                if (comentarios.includes('[AGOTADO]')) {
                    const idNotif = `agotado-${newMesa.orden_activa.orden_id}`;
                    if (!this.notifications.find(n => n.id === idNotif)) {
                        const parts = comentarios.split('[AGOTADO]');
                        const userNotes = parts[0].trim();
                        const kitchenNote = (parts[1] || '').trim();

                        this.addNotification({
                            id: idNotif,
                            mesa: newMesa.numero,
                            titulo: '¡PRODUCTO AGOTADO!',
                            mensaje: userNotes,
                            extra: kitchenNote,
                            tipo: 'danger',
                            icon: 'production_quantity_limits'
                        });
                    }
                }

                // Notificación de Plato Listo
                const oldMesa = this.mesas.find(m => m.numero === newMesa.numero);
                if (oldMesa?.orden_activa && oldMesa.orden_activa.estado !== 'listo' && newMesa.orden_activa.estado === 'listo') {
                    this.addNotification({
                        id: `listo-${newMesa.orden_activa.orden_id}-${Date.now()}`,
                        mesa: newMesa.numero,
                        titulo: '¡PEDIDO LISTO!',
                        mensaje: `Pasa a cocina por la orden de la Mesa ${newMesa.numero}`,
                        tipo: 'success',
                        icon: 'restaurant'
                    });
                }
            }
        });
    }

    private addNotification(notif: any) {
        notif.timestamp = Date.now();
        this.notifications.unshift(notif);
        // Autoremove después de 15 minutos (900000 ms)
        setTimeout(() => this.removeNotification(notif.id), 900000);
    }

    removeNotification(id: string) {
        // Si es una notificación de agotado, avisamos al servidor para que limpie el comentario
        if (id.startsWith('agotado-')) {
            const orden_id = parseInt(id.split('-')[1], 10);
            if (orden_id) {
                this.meseroService.acusarNotificacion(orden_id).subscribe();
            }
        }

        this.notifications = this.notifications.filter(n => n.id !== id);
        this.cdr.detectChanges();
    }

    private cleanExpiredNotifications() {
        const now = Date.now();
        const fifteenMins = 900000;
        this.notifications = this.notifications.filter(n => (now - n.timestamp) < fifteenMins);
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

    cerrarCuenta(orden_id: number): void {
        if (!this.todosEntregados()) {
            alert('No puedes cerrar la cuenta hasta que todos los productos hayan sido entregados.');
            return;
        }
        if (!confirm('¿Seguro que deseas cerrar la cuenta de esta mesa? Una vez cerrada, pasará a caja para su cobro y no se podrán agregar más productos.')) return;
        this.cerrandoCuenta = true;
        this.meseroService.cerrarCuenta(orden_id).subscribe({
            next: (res) => {
                this.cerrandoCuenta = false;
                if (!res.error) {
                    this.cerrarDetalle();
                    this.loadMesas(true);
                } else {
                    alert(res.message || 'Error al cerrar cuenta');
                }
            },
            error: () => {
                this.cerrandoCuenta = false;
                alert('Error de conexión al cerrar cuenta');
            }
        });
    }

    entregarItem(producto_id: number): void {
        if (!this.detalleOrden) return;
        this.meseroService.entregarItem(this.detalleOrden.id, producto_id).subscribe({
            next: (res) => {
                if (!res.error) {
                    // Actualizar localmente para feedback inmediato
                    const item = this.detalleOrden?.items.find((i: any) => i.producto_id === producto_id);
                    if (item) item.item_estado = 'entregado';

                    if (res.orden_entregada && this.detalleOrden) {
                        this.detalleOrden.estado = 'entregado';
                    }
                    this.cdr.detectChanges();
                }
            }
        });
    }

    entregarTodo(): void {
        if (!this.detalleOrden) return;
        this.meseroService.entregarTodo(this.detalleOrden.id).subscribe({
            next: (res) => {
                if (!res.error) {
                    this.detalleOrden?.items.forEach((i: any) => i.item_estado = 'entregado');
                    if (this.detalleOrden) this.detalleOrden.estado = 'entregado';
                    this.cdr.detectChanges();
                }
            }
        });
    }

    todosEntregados(): boolean {
        if (!this.detalleOrden || !this.detalleOrden.items) return false;
        return this.detalleOrden.items.every((i: any) => i.item_estado === 'entregado');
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

    agregarProductos(orden_id: number): void {
        this.cerrarDetalle();
        this.router.navigate(['/mesero/nueva-orden'], {
            queryParams: { orden_id }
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
                    // Recargar detalles y mesas
                    this.verDetalle(this.cancelItemData.orden_id);
                    this.loadMesas(true);
                } else {
                    alert(res.message || 'Error al cancelar producto');
                }
            },
            error: () => {
                this.cancelandoItem = false;
                alert('Error de conexión al cancelar producto');
            }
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

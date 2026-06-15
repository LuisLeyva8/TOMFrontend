import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { Subscription } from 'rxjs';
import { Router } from '@angular/router';
import { MeseroService, Mesa } from '../mesero.service';
import { NotificationSoundService } from '../../shared/services/notification-sound.service';
import { WsService } from '../../shared/services/ws.service';
import { AppConfigService } from '../../app-config.service';
import { environment } from '../../../environments/environment';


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
    tipoAsignacion = 'estatica';

    // Modal cancelar orden (REMOVED - Admin only)
    cancelMotivoOpciones = [
        'Error en toma de pedido',
        'Cliente se retiró',
        'Producto no disponible',
        'Solicitud del cliente',
        'Otro'
    ];
    cerrandoCuenta = false;

    // Generic Confirm Modal
    showConfirmModal = false;
    confirmData = {
        title: '',
        message: '',
        type: 'info', // info, danger, warning, success
        icon: 'help',
        confirmText: 'Aceptar',
        cancelText: 'Cancelar',
        action: () => { }
    };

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
    showAbrirModal = false;
    mesasDisponibles: Mesa[] = [];
    selectedMesaIds: number[] = [];
    mesaPreseleccionada: Mesa | null = null;
    numPersonas = 2;
    abriendoMesa = false;
    cargandoDisponibles = false;
    showCambiarMesaModal = false;
    mesaActualId = 0;
    nuevaMesaId = 0;
    cambiandoMesa = false;

    // Modal Mover Platillos
    showMoverModal = false;
    moverOrdenId = 0;
    moverMesaOrigen = '';
    moverItemsSel: { item_id: number; nombre: string; maxCantidad: number; cantidad: number; precio: number }[] = [];
    moverMesaDestinoId = 0;
    moviendoItems = false;

    // Modal Fusionar Mesas
    showFusionarModal = false;
    fusionarOrigen: Mesa | null = null;
    fusionarDestinoId = 0;
    fusionando = false;

    // Modal Separar Mesa
    showSepararModal = false;
    separarPadre: Mesa | null = null;
    mesasHijas: { id: number; numero: number }[] = [];
    cargandoHijas = false;
    separando = false;

    // Modal Anular Orden
    showAnularModal = false;
    anularOrdenId = 0;
    anularMotivo = '';
    anularComentarios = '';
    anulando = false;

    // Modal Dividir Cuenta
    showDividirModal = false;
    itemsPorAsignar: any[] = [];
    subcuentasObj: any[] = [];
    dividiendoCuenta = false;
    ordenIdParaDividir: number = 0; // Guardamos el ID antes de cerrar el modal de detalle

    // Captura de pago en precuenta (mesero captura metodo + propina)
    pagoMetodos: string[] = [];
    propinaPorcentaje: number = -1; // -1 = ninguno seleccionado
    propinaImporte: number = 0;
    propinaPersonalizada: boolean = false;
    guardandoPago: boolean = false;
    metodosDisponibles = [
        { key: 'efectivo', label: 'Efectivo', icon: 'payments' },
        { key: 'tarjeta', label: 'Tarjeta', icon: 'credit_card' },
        { key: 'transferencia', label: 'Transferencia', icon: 'account_balance' },
        { key: 'vales', label: 'Vales', icon: 'redeem' }
    ];

    // Notificaciones
    notifications: any[] = [];

    // Modal QR
    showQrModal = false;
    qrData: { image: string, mesa: string | number, token: string } | null = null;
    cargandoQr = false;
    private _qrMesa: Mesa | null = null;

    private wsSub: Subscription | null = null;

    constructor(
        private meseroService: MeseroService,
        private router: Router,
        private cdr: ChangeDetectorRef,
        private ngZone: NgZone,
        private soundService: NotificationSoundService,
        private wsService: WsService,
        private appConfig: AppConfigService
    ) { }


    ngOnInit(): void {
        this.loadMesas();
        this.wsService.connect();
        this.wsSub = this.wsService.on('mesa_update').subscribe(() => {
            if (!this.showCancelarItemModal) {
                this.loadMesas(true);
            }
        });
    }

    ngOnDestroy(): void {
        this.wsSub?.unsubscribe();
    }

    loadMesas(silent = false): void {
        // Bloquear actualización de mesas enteras solo en modals críticos de interacción como cancelar
        if (silent && this.showCancelarItemModal) return;

        if (silent && this.showDetalleModal && this.detalleOrden?.id) {
            // Refrescar el detalle de la orden silente si el modal está abierto
            this.silentRefreshDetalle(this.detalleOrden.id);
        }

        if (!silent) this.isLoading = true;
        this.meseroService.getMesas().subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    if (!res.error) {
                        this.checkChangesForNotifications(res.mesas);
                        this.mesas = res.mesas;
                        this.tipoAsignacion = res.tipo_asignacion || 'estatica';
                    } else {
                        this.error = 'Error al cargar mesas';
                    }
                    this.isLoading = false;
                    this.cleanExpiredNotifications();
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    this.error = 'Error de conexión';
                    this.isLoading = false;
                    this.cdr.detectChanges();
                });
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

                        this.soundService.playSound('notificacion-general'); // O 'alert' si prefieres
                    }


                }

                // Notificación de Llamado de Mesero
                if (comentarios.includes('[LLAMADO]')) {
                    const idNotif = `llamado-${newMesa.orden_activa.orden_id}`;
                    if (!this.notifications.find(n => n.id === idNotif)) {
                        this.addNotification({
                            id: idNotif,
                            mesa: newMesa.numero,
                            titulo: '¡CLIENTE LLAMANDO!',
                            mensaje: `La mesa ${newMesa.numero} solicita asistencia`,
                            tipo: 'info',
                            icon: 'notifications_active'
                        });
                        this.soundService.playSound('llamado-mesero');
                    }
                }

                // Notificación de Plato Listo (desde comentarios de cocina)
                if (comentarios.includes('[LISTO]')) {
                    const idNotif = `listo-comentario-${newMesa.orden_activa.orden_id}`;
                    if (!this.notifications.find(n => n.id === idNotif)) {
                        const parts = comentarios.split('[LISTO]');
                        const msg = (parts[1] || '').split('\n')[0].trim();
                        
                        this.addNotification({
                            id: idNotif,
                            mesa: newMesa.numero,
                            titulo: '¡PLATILLOS LISTOS!',
                            mensaje: msg,
                            tipo: 'success',
                            icon: 'restaurant'
                        });
                        this.soundService.playSound('plato-listo');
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
                    
                    // Reproducir sonido
                    this.soundService.playSound('plato-listo');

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
        // Si es una notificación de agotado, llamado o platillo listo vía comentario,
        // avisamos al servidor para que limpie el comentario
        if (id.startsWith('agotado-') || id.startsWith('llamado-') || id.startsWith('listo-comentario-')) {
            const parts = id.split('-');
            const orden_id = parseInt(parts[parts.length - 1], 10);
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
        if (this.tipoAsignacion === 'dinamica') {
            if (mesa.estado === 'libre') {
                this.mesaPreseleccionada = mesa;
                this.abrirModalNuevaMesa(true);
                return;
            }
            if (mesa.orden_activa && (mesa.orden_activa as any).orden_id) {
                this.router.navigate(['/mesero/nueva-orden'], {
                    queryParams: { orden_id: (mesa.orden_activa as any).orden_id }
                });
                return;
            }
        } else {
            this.router.navigate(['/mesero/nueva-orden'], {
                queryParams: { mesa: mesa.numeroOriginal || mesa.numero }
            });
        }
    }

    puedoOperar(mesa: any): boolean {
        // Usar la bandera calculada por el backend que contempla modo estático/dinámico
        return mesa.puedo_operar === true;
    }

    verDetalle(orden_id: number): void {
        this.cargandoDetalle = true;
        this.showDetalleModal = true;
        this.detalleOrden = null;
        this.meseroService.getDetalleOrden(orden_id).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    this.detalleOrden = res.error ? null : res.orden;
                    this.cargandoDetalle = false;
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    this.cargandoDetalle = false;
                    this.cdr.detectChanges();
                });
            }
        });
    }

    private silentRefreshDetalle(orden_id: number): void {
        // Igual que verDetalle pero sin los state resets que causan brincos visuales
        this.meseroService.getDetalleOrden(orden_id).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    if (!res.error) {
                        this.detalleOrden = res.orden;
                        this.cdr.detectChanges();
                    }
                });
            }
        });
    }

    cerrarDetalle(): void {
        this.showDetalleModal = false;
        this.detalleOrden = null;
    }

    cerrarCuenta(orden_id: number): void {
        if (!this.todosEntregados()) {
            this.abrirAlert('Acción Requerida', 'No puedes cerrar la cuenta hasta que todos los productos hayan sido entregados.', 'warning');
            return;
        }

        this.abrirConfirm(
            'Cerrar Cuenta',
            '¿Seguro que deseas cerrar la cuenta de esta mesa?\nUna vez cerrada, pasará a caja para su cobro y no se podrán agregar más productos.',
            'warning',
            'account_balance_wallet',
            'Confirmar Cierre',
            () => {
                this.cerrandoCuenta = true;
                this.meseroService.cerrarCuenta(orden_id).subscribe({
                    next: (res) => {
                        this.cerrandoCuenta = false;
                        if (!res.error) {
                            this.cerrarDetalle();
                            this.loadMesas(true);
                        } else {
                            this.abrirAlert('Error', res.message || 'Error al cerrar cuenta', 'danger');
                        }
                        this.cdr.markForCheck();
                    },
                    error: () => {
                        this.cerrandoCuenta = false;
                        this.abrirAlert('Error de Conexión', 'No se pudo cerrar la cuenta. Verifica tu internet.', 'danger');
                        this.cdr.markForCheck();
                    }
                });
            }
        );
    }

    liberarMesaGratis(orden_id: number): void {
        this.abrirConfirm(
            'Liberar Mesa',
            'La cuenta es $0.00. ¿Deseas liberar la mesa directamente sin pasar a caja?',
            'success',
            'meeting_room',
            'Liberar Mesa',
            () => {
                this.cerrandoCuenta = true;
                this.meseroService.completarOrden(orden_id).subscribe({
                    next: (res) => {
                        this.cerrandoCuenta = false;
                        if (!res.error) {
                            this.cerrarDetalle();
                            this.loadMesas(true);
                        } else {
                            this.abrirAlert('Error', res.message || 'Error al liberar la mesa', 'danger');
                        }
                        this.cdr.markForCheck();
                    },
                    error: () => {
                        this.cerrandoCuenta = false;
                        this.abrirAlert('Error de Conexión', 'No se pudo liberar la mesa. Verifica tu internet.', 'danger');
                        this.cdr.markForCheck();
                    }
                });
            }
        );
    }

    entregarItem(producto_id: number): void {
        if (!this.detalleOrden) return;
        this.meseroService.entregarItem(this.detalleOrden.id, producto_id).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    if (!res.error) {
                        // Actualizar localmente para feedback inmediato
                        const item = this.detalleOrden?.items.find((i: any) => i.producto_id === producto_id);
                        if (item) item.item_estado = 'entregado';

                        if (res.orden_entregada && this.detalleOrden) {
                            this.detalleOrden.estado = 'entregado';
                        }
                        this.cdr.detectChanges();
                    }
                });
            }
        });
    }

    entregarTodo(): void {
        if (!this.detalleOrden) return;
        this.meseroService.entregarTodo(this.detalleOrden.id).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    if (!res.error) {
                        this.detalleOrden?.items.forEach((i: any) => {
                            if (i.item_estado === 'listo') i.item_estado = 'entregado';
                        });

                        // Si ya todo quedó entregado, el backend lo marca general como entregado
                        if (this.todosEntregados() && this.detalleOrden) {
                            this.detalleOrden.estado = 'entregado';
                        }
                        this.cdr.detectChanges();
                    }
                });
            }
        });
    }

    hayItemsListos(): boolean {
        if (!this.detalleOrden || !this.detalleOrden.items) return false;
        return this.detalleOrden.items.some((i: any) => i.item_estado === 'listo');
    }

    todosEntregados(): boolean {
        if (!this.detalleOrden || !this.detalleOrden.items) return false;
        return this.detalleOrden.items.every((i: any) => i.item_estado === 'entregado');
    }

    // ─── Captura de pago en precuenta ─────────────────────────────────────────

    toggleMetodoPago(key: string): void {
        const idx = this.pagoMetodos.indexOf(key);
        if (idx >= 0) this.pagoMetodos.splice(idx, 1);
        else this.pagoMetodos.push(key);
    }

    setPropinaPorcentaje(pct: number): void {
        if (pct === 0) {
            this.propinaPorcentaje = 0;
            this.propinaPersonalizada = true;
            this.propinaImporte = 0;
        } else {
            if (this.propinaPorcentaje === pct) {
                this.propinaPorcentaje = -1;
                this.propinaPersonalizada = false;
                this.propinaImporte = 0;
            } else {
                this.propinaPorcentaje = pct;
                this.propinaPersonalizada = false;
                this.propinaImporte = 0;
            }
        }
    }

    calcularPropina(): number {
        if (!this.detalleOrden) return 0;
        const subtotal = this.detalleOrden.subtotal ?? this.detalleOrden.total ?? 0;
        if (this.propinaPorcentaje > 0) {
            return Math.round((subtotal * this.propinaPorcentaje / 100) * 100) / 100;
        }
        if (this.propinaPorcentaje === 0 && this.propinaPersonalizada) {
            return this.propinaImporte ?? 0;
        }
        return 0;
    }

    guardarCapturaPago(): void {
        if (!this.detalleOrden || this.pagoMetodos.length === 0) return;
        this.guardandoPago = true;

        const propinaFinal = this.calcularPropina();
        const propinaLabel = this.propinaPorcentaje > 0 ? `${this.propinaPorcentaje}%` :
            (this.propinaPersonalizada ? 'Personalizada' : null);

        const montoPorMetodo: { metodo: string, monto: number }[] = [];
        const subtotal = this.detalleOrden.subtotal ?? this.detalleOrden.total ?? 0;
        const totalAPagar = subtotal + propinaFinal;
        const base = Math.round((totalAPagar / this.pagoMetodos.length) * 100) / 100;
        this.pagoMetodos.forEach((mp, idx) => {
            if (idx === this.pagoMetodos.length - 1) {
                montoPorMetodo.push({ metodo: mp, monto: Math.round((totalAPagar - (base * idx)) * 100) / 100 });
            } else {
                montoPorMetodo.push({ metodo: mp, monto: base });
            }
        });

        this.meseroService.capturarPago(this.detalleOrden.id, {
            propina_monto: propinaFinal,
            propina_porcentaje: propinaLabel,
            pagos_detalle: montoPorMetodo
        }).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    this.guardandoPago = false;
                    if (!res.error) {
                        if (this.detalleOrden) this.detalleOrden.estado = 'pago_capturado';
                        this.abrirAlert('Datos Enviados', 'El cajero puede confirmar el pago ahora.', 'success');
                        this.loadMesas(true);
                    } else {
                        this.abrirAlert('Error', res.message || 'No se pudo guardar el pago.', 'danger');
                    }
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    this.guardandoPago = false;
                    this.abrirAlert('Error de Conexión', 'No se pudo enviar los datos de pago.', 'danger');
                    this.cdr.detectChanges();
                });
            }
        });
    }

    // Removed duplicate formatMonto here

    abrirAnularOrden(orden_id: number): void {
        this.anularOrdenId = orden_id;
        this.anularMotivo = '';
        this.anularComentarios = '';
        this.showAnularModal = true;
    }

    cerrarAnularOrden(): void {
        this.showAnularModal = false;
    }

    confirmarAnulacion(): void {
        if (!this.anularMotivo) return;
        this.anulando = true;
        this.meseroService.cancelarOrden(this.anularOrdenId, this.anularMotivo, this.anularComentarios).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    this.anulando = false;
                    if (!res.error) {
                        this.showAnularModal = false;
                        this.abrirAlert('Orden Anulada', 'La orden ha sido cancelada correctamente.', 'success');
                        this.loadMesas();
                    } else {
                        this.abrirAlert('Error', res.message || 'No se pudo anular la orden.', 'danger');
                    }
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    this.anulando = false;
                    this.abrirAlert('Error de Conexión', 'No se pudo anular la orden. Verifica tu internet.', 'danger');
                    this.cdr.detectChanges();
                });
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
                this.ngZone.run(() => {
                    this.cancelandoItem = false;
                    this.showCancelarItemModal = false;
                    if (!res.error) {
                        this.abrirAlert('Éxito', 'Producto(s) cancelado(s) exitosamente', 'success');
                        // Recargar detalles y mesas
                        this.verDetalle(this.cancelItemData.orden_id);
                        this.loadMesas(true);
                    } else {
                        this.abrirAlert('Error', res.message || 'Error al cancelar producto', 'danger');
                    }
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    this.cancelandoItem = false;
                    this.abrirAlert('Error', 'Error de conexión al cancelar producto', 'danger');
                    this.cdr.detectChanges();
                });
            }
        });
    }

    abrirModalNuevaMesa(esPreseleccion = false): void {
        if (!esPreseleccion) this.mesaPreseleccionada = null;
        this.selectedMesaIds = this.mesaPreseleccionada ? [this.mesaPreseleccionada.id as number] : [];
        this.numPersonas = 2;
        this.showAbrirModal = true;
        this.cargarDisponibles();
    }

    private cargarDisponibles(): void {
        this.cargandoDisponibles = true;
        this.meseroService.getDisponibles().subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    if (!res.error) {
                        this.mesasDisponibles = res.mesas;
                    }
                    this.cargandoDisponibles = false;
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    this.cargandoDisponibles = false;
                    this.cdr.detectChanges();
                });
            }
        });
    }

    toggleMesaSelection(id: number): void {
        const index = this.selectedMesaIds.indexOf(id);
        if (index > -1) {
            this.selectedMesaIds.splice(index, 1);
        } else {
            this.selectedMesaIds.push(id);
        }
    }

    confirmarAbrirMesa(): void {
        if (this.selectedMesaIds.length === 0) return;
        this.abriendoMesa = true;
        this.meseroService.abrirMesa(this.selectedMesaIds, this.numPersonas).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    this.abriendoMesa = false;
                    if (!res.error) {
                        this.showAbrirModal = false;
                        this.loadMesas(true);
                        this.abrirAlert('Mesa Asignada', 'La mesa fue abierta. Ahora puedes tomar la orden.', 'success');
                    } else {
                        this.abrirAlert('Error', res.message, 'danger');
                    }
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    this.abriendoMesa = false;
                    this.abrirAlert('Error', 'Error de conexión', 'danger');
                    this.cdr.detectChanges();
                });
            }
        });
    }

    abrirCambiarMesa(mesaId: number): void {
        this.mesaActualId = mesaId;
        this.nuevaMesaId = 0;
        this.showCambiarMesaModal = true;
        this.cargarDisponibles();
    }

    confirmarCambiarMesa(): void {
        if (!this.nuevaMesaId) return;
        this.cambiandoMesa = true;
        this.meseroService.cambiarMesa(this.mesaActualId, this.nuevaMesaId).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    this.cambiandoMesa = false;
                    if (!res.error) {
                        this.showCambiarMesaModal = false;
                        this.loadMesas(true);
                        this.abrirAlert('Éxito', 'Mesa cambiada correctamente', 'success');
                    } else {
                        this.abrirAlert('Error', res.message, 'danger');
                    }
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    this.cambiandoMesa = false;
                    this.abrirAlert('Error', 'Error de conexión', 'danger');
                    this.cdr.detectChanges();
                });
            }
        });
    }


    // =========================================================================
    // MOVER PLATILLOS ENTRE MESAS
    // =========================================================================

    /** Estados de orden en los que ya no se permite mover platillos */
    private readonly ESTADOS_BLOQUEADOS = ['por_pagar', 'precuenta', 'pago_capturado', 'completada', 'cancelada'];

    puedeMoverPlatillos(): boolean {
        if (!this.detalleOrden) return false;
        return !this.ESTADOS_BLOQUEADOS.includes(this.detalleOrden.estado);
    }

    abrirMoverPlatillos(orden: any): void {
        if (!orden) return;
        this.moverOrdenId = orden.id;
        this.moverMesaOrigen = String(orden.mesa).split(',')[0].trim();
        this.moverItemsSel = (orden.items || [])
            .filter((i: any) => i.item_estado !== 'cancelada' && i.item_estado !== 'cancelado')
            .map((i: any) => ({
                item_id: i.id,
                nombre: i.nombre,
                maxCantidad: i.cantidad,
                cantidad: 0,
                precio: i.precio
            }));
        this.moverMesaDestinoId = 0;
        this.showDetalleModal = false;
        this.showMoverModal = true;
    }

    cerrarMoverPlatillos(): void {
        this.showMoverModal = false;
        this.moverItemsSel = [];
    }

    get mesasDestinoMover(): Mesa[] {
        return this.mesas.filter(m =>
            String(m.numeroOriginal || m.numero).split(',')[0].trim() !== this.moverMesaOrigen &&
            m.estado !== 'reservada' && m.estado !== 'mantenimiento'
        );
    }

    get totalItemsAMover(): number {
        return this.moverItemsSel.reduce((s, i) => s + i.cantidad, 0);
    }

    confirmarMoverPlatillos(): void {
        const items = this.moverItemsSel
            .filter(i => i.cantidad > 0)
            .map(i => ({ item_id: i.item_id, cantidad: i.cantidad }));
        if (items.length === 0 || !this.moverMesaDestinoId || this.moviendoItems) return;

        this.moviendoItems = true;
        this.meseroService.moverItems(this.moverOrdenId, this.moverMesaDestinoId, items).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    this.moviendoItems = false;
                    if (!res.error) {
                        this.cerrarMoverPlatillos();
                        this.loadMesas(true);
                        this.abrirAlert('Platillos Movidos', res.message || 'Los platillos fueron trasladados.', 'success');
                    } else {
                        this.abrirAlert('Error', res.message || 'No se pudieron mover los platillos.', 'danger');
                    }
                    this.cdr.detectChanges();
                });
            },
            error: (err) => {
                this.ngZone.run(() => {
                    this.moviendoItems = false;
                    const msg = err?.error?.message || 'Error de conexión al mover platillos.';
                    this.abrirAlert('Error', msg, 'danger');
                    this.cdr.detectChanges();
                });
            }
        });
    }

    // =========================================================================
    // FUSIONAR / SEPARAR AGRUPACIONES
    // =========================================================================

    abrirFusionar(mesa: Mesa): void {
        this.fusionarOrigen = mesa;
        this.fusionarDestinoId = 0;
        this.showFusionarModal = true;
    }

    cerrarFusionar(): void {
        this.showFusionarModal = false;
        this.fusionarOrigen = null;
    }

    get mesasDestinoFusion(): Mesa[] {
        return this.mesas.filter(m =>
            m.estado === 'ocupada' && m.id !== this.fusionarOrigen?.id && !!m.orden_activa
        );
    }

    confirmarFusionar(): void {
        if (!this.fusionarOrigen || !this.fusionarDestinoId || this.fusionando) return;
        this.fusionando = true;
        this.meseroService.fusionarMesas(this.fusionarOrigen.id, this.fusionarDestinoId).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    this.fusionando = false;
                    if (!res.error) {
                        this.cerrarFusionar();
                        this.loadMesas(true);
                        this.abrirAlert('Mesas Fusionadas', res.message || 'Las cuentas fueron unificadas.', 'success');
                    } else {
                        this.abrirAlert('Error', res.message || 'No se pudo fusionar.', 'danger');
                    }
                    this.cdr.detectChanges();
                });
            },
            error: (err) => {
                this.ngZone.run(() => {
                    this.fusionando = false;
                    const msg = err?.error?.message || 'Error de conexión al fusionar mesas.';
                    this.abrirAlert('Error', msg, 'danger');
                    this.cdr.detectChanges();
                });
            }
        });
    }

    esAgrupacion(mesa: Mesa): boolean {
        return String(mesa.numero).includes(',');
    }

    abrirSeparar(mesa: Mesa): void {
        this.separarPadre = mesa;
        this.mesasHijas = [];
        this.cargandoHijas = true;
        this.showSepararModal = true;
        this.meseroService.getMesasFisicas().subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    if (!res.error) {
                        this.mesasHijas = res.mesas
                            .filter(m => m.mesa_padre_id === mesa.id)
                            .map(m => ({ id: m.id, numero: m.numero }));
                    }
                    this.cargandoHijas = false;
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    this.cargandoHijas = false;
                    this.cdr.detectChanges();
                });
            }
        });
    }

    cerrarSeparar(): void {
        this.showSepararModal = false;
        this.separarPadre = null;
        this.mesasHijas = [];
    }

    separarMesaHija(mesaId: number): void {
        if (this.separando) return;
        this.separando = true;
        this.meseroService.separarMesa(mesaId).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    this.separando = false;
                    if (!res.error) {
                        this.mesasHijas = this.mesasHijas.filter(m => m.id !== mesaId);
                        if (this.mesasHijas.length === 0) this.cerrarSeparar();
                        this.loadMesas(true);
                        this.abrirAlert('Mesa Separada', res.message || 'La mesa fue liberada de la agrupación.', 'success');
                    } else {
                        this.abrirAlert('Error', res.message || 'No se pudo separar la mesa.', 'danger');
                    }
                    this.cdr.detectChanges();
                });
            },
            error: (err) => {
                this.ngZone.run(() => {
                    this.separando = false;
                    const msg = err?.error?.message || 'Error de conexión al separar la mesa.';
                    this.abrirAlert('Error', msg, 'danger');
                    this.cdr.detectChanges();
                });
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
            case 'libre': return 'bg-emerald-100 text-emerald-700 border border-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-300 dark:border-emerald-700/50';
            case 'ocupada': return 'bg-orange-100 text-orange-700 border border-orange-200 dark:bg-orange-900/50 dark:text-orange-300 dark:border-orange-700/50';
            case 'reservada': return 'bg-blue-100 text-blue-700 border border-blue-200 dark:bg-blue-900/50 dark:text-blue-300 dark:border-blue-700/50';
            case 'mantenimiento': return 'bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-700/50 dark:text-slate-400 dark:border-slate-600/50';
            default: return 'bg-slate-100 text-slate-500 dark:bg-slate-700/50 dark:text-slate-400';
        }
    }

    getEstadoOrdenClase(estado: string): string {
        switch (estado?.toLowerCase()) {
            case 'pendiente': return 'text-amber-700 bg-amber-100 dark:text-amber-400 dark:bg-amber-900/30';
            case 'preparacion':
            case 'preparando': return 'text-blue-700 bg-blue-100 dark:text-blue-400 dark:bg-blue-900/30';
            case 'listo': return 'text-green-700 bg-green-100 dark:text-green-400 dark:bg-green-900/30';
            case 'entregado': return 'text-emerald-700 bg-emerald-100 dark:text-emerald-400 dark:bg-emerald-900/30';
            default: return 'text-slate-600 bg-slate-100 dark:text-slate-400 dark:bg-slate-800/30';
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

    esSubmesa(mesa: string): boolean {
        // Si contiene letras (ej. 2A, 5B) es una submesa
        return mesa ? !/^\d+$/.test(mesa) : false;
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
            icon: type === 'danger' ? 'warning' : (type === 'success' ? 'check_circle' : 'info'),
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

    // =========================================================================
    // DIVIDIR CUENTA LOGIC
    // =========================================================================

    abrirModalDividirCuenta(orden: any) {
        if (!orden) return;
        // Guardamos el ID ANTES de cerrar el detalle, para no perderlo
        this.ordenIdParaDividir = orden.id;
        this.showDetalleModal = false; // Solo ocultamos el modal, no limpiamos detalleOrden

        // Preparamos items base
        this.itemsPorAsignar = orden.items.map((i: any) => ({
            ...i,
            cantidadRestante: i.cantidad
        }));

        this.subcuentasObj = [];
        this.agregarSubcuenta();
        this.agregarSubcuenta();

        this.showDividirModal = true;
    }

    cerrarDividirCuenta() {
        this.showDividirModal = false;
        this.itemsPorAsignar = [];
        this.subcuentasObj = [];
    }

    agregarSubcuenta() {
        const nextSuffix = String.fromCharCode(65 + this.subcuentasObj.length); // A, B, C...
        this.subcuentasObj.push({
            sufijo: nextSuffix,
            items: []
        });
    }

    eliminarSubcuenta(index: number) {
        const subc = this.subcuentasObj[index];
        // Retornar los items a por asignar
        if (subc && subc.items) {
            subc.items.forEach((si: any) => {
                this.devolverItem(si, subc, si.cantidadAsignada);
            });
        }
        this.subcuentasObj.splice(index, 1);
        this.recalcularSufijos();
    }

    recalcularSufijos() {
        this.subcuentasObj.forEach((sc, idx) => {
            sc.sufijo = String.fromCharCode(65 + idx);
        });
    }

    obtenerRefNoAsignado(item_id: number): any {
        return this.itemsPorAsignar.find(i => i.item_id === item_id);
    }

    moverItemASubcuenta(itemGlobal: any, subcuenta: any, cant: number) {
        if (!itemGlobal || itemGlobal.cantidadRestante < cant) return;

        // Descontar del global
        itemGlobal.cantidadRestante -= cant;

        // Buscar si ya existe el item en la subcuenta
        let itemEnSub = subcuenta.items.find((i: any) => i.item_id === itemGlobal.item_id);
        if (!itemEnSub) {
            itemEnSub = {
                ...itemGlobal,
                cantidadAsignada: 0
            };
            delete itemEnSub.cantidadRestante;
            subcuenta.items.push(itemEnSub);
        }
        itemEnSub.cantidadAsignada += cant;
    }

    devolverItem(itemEnSub: any, subcuenta: any, cant: number) {
        if (!itemEnSub || itemEnSub.cantidadAsignada < cant) return;

        itemEnSub.cantidadAsignada -= cant;
        if (itemEnSub.cantidadAsignada === 0) {
            subcuenta.items = subcuenta.items.filter((i: any) => i.item_id !== itemEnSub.item_id);
        }

        // Devolvemos al global
        const globalRef = this.itemsPorAsignar.find(i => i.item_id === itemEnSub.item_id);
        if (globalRef) {
            globalRef.cantidadRestante += cant;
        }
    }

    conteoItemsNoAsignados(): number {
        return this.itemsPorAsignar.reduce((acc, curr) => acc + curr.cantidadRestante, 0);
    }

    calcularTotalSubcuenta(sc: any): number {
        return sc.items.reduce((acc: number, curr: any) => acc + (curr.precio * curr.cantidadAsignada), 0);
    }

    confirmarDivision() {
        if (this.conteoItemsNoAsignados() > 0) return;

        this.dividiendoCuenta = true;
        
        // Formatear payload para backend
        const payload = this.subcuentasObj.map((sc: any) => {
            return {
                mesa_sufijo: sc.sufijo,
                items: sc.items.map((i: any) => ({
                    item_id: i.item_id, // el ID *real* de la tabla `orden_items` original
                    cantidad: i.cantidadAsignada
                }))
            };
        });

        const ordenId = this.ordenIdParaDividir;

        this.meseroService.dividirCuenta(ordenId, payload).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    this.dividiendoCuenta = false;
                    if (!res.error) {
                        this.cerrarDividirCuenta();
                        this.loadMesas(true);
                        this.abrirAlert('Cuentas Divididas', 'Las nuevas cuentas han sido generadas y pasadas a caja.', 'success');
                    } else {
                        this.abrirAlert('Error al Dividir', res.message, 'danger');
                    }
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    this.dividiendoCuenta = false;
                    this.abrirAlert('Error de Red', 'No se pudo comunicar con el servidor', 'danger');
                    this.cdr.detectChanges();
                });
            }
        });
    }

    // =========================================================================
    // QR CODE LOGIC
    // =========================================================================

    verQr(mesaId: number): void {
        this.cargandoQr = true;
        this.showQrModal = true;
        this.qrData = null;

        const mesa = this.mesas.find(m => m.id === mesaId);
        this._qrMesa = mesa ?? null;
        
        if (mesa && !mesa.qr_token) {
            // Si no tiene token, lo generamos primero
            this.meseroService.generarMesaQr(mesaId).subscribe({
                next: (res) => {
                    if (!res.error) {
                        mesa.qr_token = res.qr_token;
                        this.cargarImagenQr(mesaId);
                    } else {
                        this.manejarErrorQr('No se pudo generar el token QR.');
                    }
                },
                error: () => this.manejarErrorQr('Error al conectar con el servidor para generar QR.')
            });
        } else {
            // Si ya tiene token, solo cargamos la imagen
            this.cargarImagenQr(mesaId);
        }
    }

    private cargarImagenQr(mesaId: number): void {
        this.meseroService.getMesaQr(mesaId).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    this.qrData = res;
                    this.cargandoQr = false;
                    this.cdr.detectChanges();
                });
            },
            error: (err) => {
                this.ngZone.run(() => {
                    this.cargandoQr = false;
                    this.showQrModal = false;
                    const msg = err.error?.message || 'No se pudo cargar el QR de esta mesa.';
                    this.abrirAlert('Error de QR', msg, 'danger');
                    this.cdr.detectChanges();
                });
            }
        });
    }

    private manejarErrorQr(mensaje: string): void {
        this.ngZone.run(() => {
            this.cargandoQr = false;
            this.showQrModal = false;
            this.abrirAlert('Error de QR', mensaje, 'danger');
            this.cdr.detectChanges();
        });
    }

    cerrarQr(): void {
        this.showQrModal = false;
        this.qrData = null;
    }

    descargarQr(): void {
        if (!this.qrData) return;
        const link = document.createElement('a');
        link.href = this.qrData.image;
        link.download = `QR_Mesa_${this.qrData.mesa}.png`;
        link.click();
    }

    imprimirQr(): void {
        if (!this.qrData) return;

        const anchoPapel = (localStorage.getItem('ticket_papel') || '80mm') as '58mm' | '80mm' | 'A4';
        const is58 = anchoPapel === '58mm';
        const isA4 = anchoPapel === 'A4';
        const pageWidth  = isA4 ? '210mm' : anchoPapel;
        const marginSize = isA4 ? '1cm' : '2mm';
        const qrSize     = is58 ? '45mm' : isA4 ? '70mm' : '55mm';
        const headSz     = is58 ? 22 : isA4 ? 28 : 24;
        const subSz      = is58 ? 14 : isA4 ? 16 : 15;
        const ftSz       = is58 ? 11 : isA4 ? 12 : 12;

        const neg = this.appConfig.negocio();
        const negNombre = neg?.nombre || localStorage.getItem('negocio_nombre') || 'TOM POS';
        let logo: string | null = neg?.logo ?? null;
        if (logo && logo.startsWith('/')) {
            logo = environment.apiUrl.replace(/\/$/, '') + logo;
        }
        const logoHtml = logo
            ? `<img src="${logo}" style="display:block;margin:0 auto 4px;max-width:70%;max-height:25mm;object-fit:contain;" alt="logo">`
            : '';

        const mesero = (this._qrMesa as any)?.mesero_nombre_completo
            || (this._qrMesa as any)?.mesero_nombre
            || '';
        const meseroHtml = mesero ? `<div class="sub">Mesero: ${mesero}</div>` : '';

        const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>QR Mesa ${this.qrData.mesa}</title>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:Arial,Helvetica,sans-serif;width:${pageWidth};color:#000;padding:3mm;text-align:center}
  @page{size:${pageWidth} auto;margin:${marginSize}}
  h1{font-size:${headSz}px;font-weight:900;letter-spacing:2px;margin:3mm 0 1mm}
  .sub{font-size:${subSz}px;font-weight:600;margin-bottom:2mm}
  .qr{display:block;margin:3mm auto;width:${qrSize};height:${qrSize}}
  .ft{font-size:${ftSz}px;font-weight:600;margin-top:3mm}
  .hint{font-size:${ftSz}px;margin-top:1mm;font-style:italic}
  .sep{border-top:2px solid #000;margin:3mm 0}
</style>
</head>
<body>
  ${logoHtml}
  <div class="sub">${negNombre}</div>
  <div class="sep"></div>
  <h1>MESA ${this.qrData.mesa}</h1>
  ${meseroHtml}
  <img class="qr" src="${this.qrData.image}" alt="QR">
  <div class="sep"></div>
  <div class="hint">Escanea para solicitar atención</div>
  <div class="ft">TOM POS</div>
</body>
</html>`;

        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const iframe = document.createElement('iframe');
        iframe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;border:none;';
        iframe.src = url;
        iframe.onload = () => {
            iframe.contentWindow!.focus();
            iframe.contentWindow!.print();
            iframe.contentWindow!.onafterprint = () => {
                document.body.removeChild(iframe);
                URL.revokeObjectURL(url);
            };
        };
        document.body.appendChild(iframe);
    }
}

import { Component, OnInit, ChangeDetectorRef, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { Subscription } from 'rxjs';
import { MesasService, Mesa, MesasStats } from './mesas.service';
import { ReservacionesService, Reservacion } from './reservaciones.service';
import { EmpleadosService, Empleado } from '../empleados/empleados.service';
import { Auth } from '../../auth/auth';
import { Router } from '@angular/router';
import { WsService } from '../../shared/services/ws.service';
import { AppConfigService } from '../../app-config.service';
import { MeseroService } from '../../mesero/mesero.service';

@Component({
    selector: 'app-mesas',
    templateUrl: './mesas.html',
    standalone: false
})
export class Mesas implements OnInit, OnDestroy {
    mesas: Mesa[] = [];
    stats: MesasStats = { libre: 0, ocupada: 0, reservada: 0, mantenimiento: 0, total: 0 };
    filteredMesas: Mesa[] = [];

    isLoading = true;
    error = '';
    searchQuery = '';
    activeFilter = 'todos';

    showAddModal = false;
    isSaving = false;
    isAdmin = false;

    // Meseros para asignación
    meseros: Empleado[] = [];
    showAssignModal = false;
    mesaToAssign: Mesa | null = null;
    selectedMeseroId: number | null = null;
    isAssigning = false;

    autoRefreshEnabled = true;
    readonly autoRefreshSeconds = 0;
    private wsSub: Subscription | null = null;
    
    // QR Management
    showQrModal = false;
    currentQrToken: string | null = null;
    qrLoading = false;
    selectedMesaForQr: Mesa | null = null;

    // Ver Orden State
    showOrderModal = false;
    selectedOrder: any = null;
    isFetchingOrder = false;

    // Descuento por item
    itemDescuentoId: number | null = null;
    itemDescuentoTipo: 'porcentaje' | 'monto' = 'porcentaje';
    itemDescuentoValor: number | null = null;
    aplicandoDescuento = false;

    nuevaMesa = {
        numero: null as any,
        capacidad: 4
    };

    // Reservaciones state
    reservaciones: Reservacion[] = [];
    currentReservationDate: string = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD local
    showReservationsPanel = false;
    showAddReservationModal = false;
    isSavingReservation = false;

    nuevaReservacion = {
        mesa_id: null as any,
        nombre_cliente: '',
        fecha: this.currentReservationDate,
        hora: '20:00',
        personas: 2
    };
    isEditingReservation = false;
    editingReservationId: number | null = null;

    // Confirmation Modal State
    showConfirmModal = false;
    confirmModalTitle = '';
    confirmModalMessage = '';
    confirmModalAction: () => void = () => { };

    requestConfirmation(title: string, message: string, action: () => void) {
        this.confirmModalTitle = title;
        this.confirmModalMessage = message;
        this.confirmModalAction = action;
        this.showConfirmModal = true;
    }

    executeConfirmation() {
        if (this.confirmModalAction) {
            this.confirmModalAction();
        }
        this.showConfirmModal = false;
    }

    closeConfirmation() {
        this.showConfirmModal = false;
    }

    constructor(
        private mesasService: MesasService,
        private reservacionesService: ReservacionesService,
        private empleadosService: EmpleadosService,
        private cdr: ChangeDetectorRef,
        private authService: Auth,
        private router: Router,
        private wsService: WsService,
        private http: HttpClient,
        private appConfig: AppConfigService,
        private meseroService: MeseroService
    ) { }

    ngOnInit() {
        const role = localStorage.getItem('user_role');
        if (role === 'admin' || role === '1') {
            this.isAdmin = true;
        }

        this.loadMesas();
        this.loadReservaciones();
        this.loadMeseros();
        this.wsService.connect();
        this.wsSub = this.wsService.on('mesa_update').subscribe(() => {
            if (this.autoRefreshEnabled) {
                this.loadMesas(true);
            }
        });
    }

    ngOnDestroy() {
        this.wsSub?.unsubscribe();
    }

    toggleAutoRefresh() {
        this.autoRefreshEnabled = !this.autoRefreshEnabled;
    }

    loadMesas(silent = false) {
        if (!silent) this.isLoading = true;

        this.mesasService.getMesas(this.activeFilter).subscribe({
            next: (res) => {
                if (!res.error) {
                    this.mesas = res.mesas;
                    this.stats = res.stats;
                    this.filterMesas();
                } else {
                    this.error = res.message || 'Error al cargar mesas';
                }
                this.isLoading = false;
                this.cdr.detectChanges();
            },
            error: (err) => {
                this.error = 'Error de conexión';
                this.isLoading = false;
                this.cdr.detectChanges();
                console.error(err);
            }
        });
    }

    loadReservaciones() {
        this.reservacionesService.getReservaciones(this.currentReservationDate).subscribe({
            next: (res) => {
                if (!res.error) {
                    this.reservaciones = res.reservaciones;
                }
                this.cdr.detectChanges();
            },
            error: (err) => console.error(err)
        });
    }

    onReservationDateChange() {
        this.loadReservaciones();
    }

    openReservationsPanel() {
        this.showReservationsPanel = true;
        this.loadReservaciones();
    }

    closeReservationsPanel() {
        this.showReservationsPanel = false;
    }

    openAddReservationModal() {
        this.isEditingReservation = false;
        this.editingReservationId = null;
        this.nuevaReservacion = {
            mesa_id: null as any,
            nombre_cliente: '',
            fecha: this.currentReservationDate,
            hora: '20:00',
            personas: 2
        };
        this.showAddReservationModal = true;
    }

    openEditReservationModal(res: Reservacion) {
        this.isEditingReservation = true;
        this.editingReservationId = res.id;
        this.nuevaReservacion = {
            mesa_id: res.mesa_id,
            nombre_cliente: res.nombre_cliente,
            fecha: res.fecha,
            hora: res.hora.slice(0, 5), // Quitar los segundos si vienen del backend
            personas: res.personas
        };
        this.showAddReservationModal = true;
    }

    closeAddReservationModal() {
        this.showAddReservationModal = false;
        this.isEditingReservation = false;
        this.editingReservationId = null;
    }

    saveReservation() {
        if (!this.nuevaReservacion.mesa_id || !this.nuevaReservacion.nombre_cliente || !this.nuevaReservacion.fecha || !this.nuevaReservacion.hora || !this.nuevaReservacion.personas) {
            alert('Por favor complete todos los campos de la reservación.');
            return;
        }

        this.isSavingReservation = true;

        if (this.isEditingReservation && this.editingReservationId) {
            this.reservacionesService.updateReservacion({ id: this.editingReservationId, ...this.nuevaReservacion }).subscribe({
                next: (res) => {
                    if (res.error) {
                        alert(res.message);
                    } else {
                        this.closeAddReservationModal();
                        this.loadReservaciones();
                        this.loadMesas(true);
                    }
                    this.isSavingReservation = false;
                },
                error: () => {
                    alert('Error al actualizar la reservación.');
                    this.isSavingReservation = false;
                }
            });
        } else {
            this.reservacionesService.createReservacion(this.nuevaReservacion).subscribe({
                next: (res) => {
                    if (res.error) {
                        alert(res.message);
                    } else {
                        this.closeAddReservationModal();
                        this.loadReservaciones();
                        this.loadMesas(true); // Actualiza de Libre a Reservada 
                    }
                    this.isSavingReservation = false;
                },
                error: () => {
                    alert('Error al guardar la reservación.');
                    this.isSavingReservation = false;
                }
            });
        }
    }

    updateReservationStatus(res: Reservacion, newStatus: string) {
        this.requestConfirmation('Actualizar Estado', `¿Marcar esta reservación como ${newStatus}?`, () => {
            this.reservacionesService.updateEstado(res.id, newStatus).subscribe({
                next: (response) => {
                    if (response.error) {
                        alert(response.message);
                    } else {
                        this.loadReservaciones();
                        this.loadMesas(true); // Actualiza colores de mesa en el dashboard
                    }
                },
                error: () => alert('Error al actualizar')
            });
        });
    }

    deleteReservation(res: Reservacion) {
        this.requestConfirmation('Eliminar Reservación', `¿Eliminar reservación de ${res.nombre_cliente}?`, () => {
            this.reservacionesService.deleteReservacion(res.id).subscribe({
                next: (response) => {
                    if (response.error) {
                        alert(response.message);
                    } else {
                        this.loadReservaciones();
                        this.loadMesas(true);
                    }
                },
                error: () => alert('Error al eliminar')
            });
        });
    }

    liberarMesa(res: Reservacion) {
        this.requestConfirmation(
            'Liberar Mesa',
            `¿Confirmas que el cliente "${res.nombre_cliente}" ya se fue? La Mesa ${res.numero_mesa} quedará disponible.`,
            () => {
                // Marcar la reservación como finalizada
                this.reservacionesService.updateEstado(res.id, 'no_show').subscribe({
                    next: (response) => {
                        if (response.error) {
                            alert(response.message);
                        } else {
                            this.loadReservaciones();
                            this.loadMesas(true);
                        }
                    },
                    error: () => alert('Error al liberar la mesa')
                });
            }
        );
    }

    // Helper logic to check if a mesa is reserved for TODAY
    getTodayReservationForMesa(mesaId: number): Reservacion | undefined {
        const today = new Date().toLocaleDateString('en-CA');
        if (this.currentReservationDate !== today) { return undefined; }

        return this.reservaciones.find(r => r.mesa_id === mesaId && r.estado === 'pendiente');
    }

    // Helper logic to check if a mesa is within 1 hour of a reservation
    isMesaPreReserved(mesaId: number): boolean {
        const res = this.getTodayReservationForMesa(mesaId);
        if (!res) return false;

        const now = new Date();
        const resTime = new Date(`${res.fecha}T${res.hora}`);
        const diffMs = resTime.getTime() - now.getTime();
        const diffHours = diffMs / (1000 * 60 * 60);

        // Si falta 1 hora o menos para la reservación (y no ha pasado más de 1 hora de atraso)
        return diffHours <= 1 && diffHours >= -1;
    }

    getMesaDisplayState(mesa: Mesa): string {
        // If it's already 'ocupada' or 'mantenimiento', respect that. 
        // If it's 'libre' but within 2 hours of a reservation, visually show it as 'reservada'.
        if (mesa.estado === 'libre' && this.isMesaPreReserved(mesa.id)) {
            return 'reservada';
        }
        return mesa.estado;
    }

    filterMesas() {
        let filtered = this.mesas;

        // Búsqueda por numero de mesa
        if (this.searchQuery.trim()) {
            const q = this.searchQuery.toLowerCase();
            filtered = filtered.filter(m => String(m.numero).includes(q));
        }

        this.filteredMesas = filtered;
    }

    setActiveFilter(filter: string) {
        this.activeFilter = filter;
        this.loadMesas();
    }

    onSearchChange() {
        this.filterMesas();
    }

    updateEstado(mesa: Mesa, nuevoEstado: string) {
        // Validación: No permitir ocupar una mesa pre-reservada (a menos que sea el cliente de la reservación, que se hace desde el panel de reservaciones marcándola como 'completada')
        if (nuevoEstado === 'ocupada' && mesa.estado !== 'ocupada' && this.isMesaPreReserved(mesa.id)) {
            this.requestConfirmation('Mesa Reservada', `La Mesa ${mesa.numero} tiene una reservación para las ${this.getTodayReservationForMesa(mesa.id)?.hora}. Si deseas ocuparla con los clientes de dicha reservación, por favor ve al panel de Reservaciones y selecciona 'Llegó'.`, () => { });
            // Revert dropdown manually
            setTimeout(() => {
                this.cdr.detectChanges();
            }, 50);
            return;
        }

        const estadoBackup = mesa.estado;
        mesa.estado = nuevoEstado as any;

        this.mesasService.updateMesaEstado(mesa.id, nuevoEstado).subscribe({
            next: (res) => {
                if (res.error) {
                    mesa.estado = estadoBackup;
                    alert(res.message);
                } else {
                    this.loadMesas(true); // reload stats
                }
            },
            error: () => {
                mesa.estado = estadoBackup;
                alert('Error al actualizar el estado');
            }
        });
    }

    deleteMesa(mesa: Mesa) {
        this.requestConfirmation('Eliminar Mesa', `¿Estás seguro de que deseas eliminar permanentemente la Mesa ${mesa.numero}?`, () => {
            this.mesasService.deleteMesa(mesa.id).subscribe({
                next: (res) => {
                    if (res.error) {
                        alert(res.message);
                    } else {
                        this.mesas = this.mesas.filter(m => m.id !== mesa.id);
                        this.filterMesas();
                        this.loadMesas(true); // update stats
                    }
                },
                error: () => alert('Error de red al intentar eliminar la mesa.')
            });
        });
    }

    openAddModal() {
        this.nuevaMesa = {
            numero: null as any,
            capacidad: 4
        };
        this.showAddModal = true;
    }

    closeAddModal() {
        this.showAddModal = false;
    }

    saveMesa() {
        if (!this.nuevaMesa.numero || this.nuevaMesa.numero <= 0) {
            alert('Por favor ingrese un número de mesa válido.');
            return;
        }

        this.isSaving = true;
        this.mesasService.createMesa(this.nuevaMesa.numero, this.nuevaMesa.capacidad).subscribe({
            next: (res) => {
                if (res.error) {
                    alert(res.message);
                } else {
                    this.closeAddModal();
                    this.loadMesas();
                }
                this.isSaving = false;
            },
            error: () => {
                alert('Error del servidor al intentar crear la mesa.');
                this.isSaving = false;
            }
        });
    }

    loadMeseros() {
        this.empleadosService.getEmpleadosData().subscribe({
            next: (res) => {
                if (!res.error && res.empleados) {
                    this.meseros = res.empleados.filter(e => e.categoria_id === 2);
                }
            }
        });
    }

    openAssignModal(mesa: Mesa) {
        this.mesaToAssign = mesa;
        this.selectedMeseroId = mesa.mesero_id || null;
        this.showAssignModal = true;
    }

    closeAssignModal() {
        this.showAssignModal = false;
        this.mesaToAssign = null;
        this.selectedMeseroId = null;
    }

    saveAssignment() {
        if (!this.mesaToAssign) return;

        this.isAssigning = true;
        this.mesasService.asignarMesero(this.mesaToAssign.id, this.selectedMeseroId).subscribe({
            next: (res) => {
                this.isAssigning = false;
                if (!res.error) {
                    this.loadMesas(true);
                    this.closeAssignModal();
                } else {
                    this.error = res.message || 'Error al asignar mesero';
                }
            },
            error: () => {
                this.isAssigning = false;
                this.error = 'Error de conexión al asignar mesero';
            }
        });
    }


    // --- QR Token Management ---
    openQrModal(mesa: Mesa) {
        this.selectedMesaForQr = mesa;
        this.currentQrToken = mesa.qr_token || null;
        this.showQrModal = true;
        this.cdr.detectChanges();
    }

    closeQrModal() {
        this.showQrModal = false;
        this.selectedMesaForQr = null;
        this.currentQrToken = null;
        this.cdr.detectChanges();
    }
    generateQr() {
        if (!this.selectedMesaForQr) return;
        
        this.qrLoading = true;
        this.mesasService.generateQrToken(this.selectedMesaForQr.id).subscribe({
            next: (res) => {
                this.currentQrToken = res.qr_token;
                if (this.selectedMesaForQr) {
                    this.selectedMesaForQr.qr_token = res.qr_token;
                }
                this.qrLoading = false;
                this.cdr.detectChanges();
            },
            error: (err) => {
                alert(err.error?.message || 'Error al generar token QR');
                this.qrLoading = false;
                this.cdr.detectChanges();
            }
        });
    }

    getQrUrl(): string {
        if (!this.currentQrToken) return '';
        const origin = window.location.origin;
        return `${origin}/w/${this.currentQrToken}`;
    }

    printQr() {
        if (!this.currentQrToken || !this.selectedMesaForQr) return;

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

        const num = this.selectedMesaForQr.numero;
        const mesero = this.selectedMesaForQr.mesero_nombre_completo || '';
        const meseroHtml = mesero ? `<div class="sub">Mesero: ${mesero}</div>` : '';
        const qrUrl = this.getQrUrl();
        const qrImage = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${encodeURIComponent(qrUrl)}`;

        const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>QR Mesa ${num}</title>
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
  <h1>MESA ${num}</h1>
  ${meseroHtml}
  <img class="qr" src="${qrImage}" alt="QR">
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

    getEstadoColor(estado: string): string {
        switch (estado) {
            case 'libre': return 'bg-green-500 text-white';
            case 'ocupada': return 'bg-red-500 text-white';
            case 'reservada': return 'bg-yellow-500 text-white';
            case 'mantenimiento': return 'bg-slate-500 text-white';
            default: return 'bg-slate-400 text-white';
        }
    }

    verOrdenes(mesa: Mesa) {
        if (mesa.num_ordenes === 0) return;

        this.isFetchingOrder = true;
        this.http.get<any>(`${environment.apiUrl}/api/ordenes`, {
            params: { mesa: mesa.numero.toString(), limit: '1' },
            withCredentials: true
        }).subscribe({
            next: (res) => {
                if (!res.error && res.ordenes && res.ordenes.length > 0) {
                    const ordenId = res.ordenes[0].id;
                    this.http.get<any>(`${environment.apiUrl}/api/ordenes/${ordenId}`, {
                        withCredentials: true
                    }).subscribe({
                        next: (resDetalle) => {
                            if (!resDetalle.error) {
                                this.selectedOrder = resDetalle.orden;
                                this.showOrderModal = true;
                            }
                            this.isFetchingOrder = false;
                            this.cdr.detectChanges();
                        },
                        error: () => {
                            this.isFetchingOrder = false;
                            this.cdr.detectChanges();
                        }
                    });
                } else {
                    this.isFetchingOrder = false;
                    this.cdr.detectChanges();
                }
            },
            error: () => {
                this.isFetchingOrder = false;
                this.cdr.detectChanges();
            }
        });
    }

    cerrarModalOrden() {
        this.showOrderModal = false;
        this.selectedOrder = null;
        this.itemDescuentoId = null;
        this.itemDescuentoValor = null;
    }

    toggleDescuentoItem(itemId: number): void {
        if (this.itemDescuentoId === itemId) {
            this.itemDescuentoId = null;
            this.itemDescuentoValor = null;
        } else {
            this.itemDescuentoId = itemId;
            this.itemDescuentoTipo = 'porcentaje';
            this.itemDescuentoValor = null;
        }
    }

    aplicarDescuentoItem(item: any): void {
        if (!this.selectedOrder || !item.id || !this.itemDescuentoValor || this.itemDescuentoValor <= 0 || this.aplicandoDescuento) return;
        this.aplicandoDescuento = true;
        this.meseroService.aplicarDescuentoItem(this.selectedOrder.id, item.id, this.itemDescuentoTipo, this.itemDescuentoValor).subscribe({
            next: (res) => {
                this.aplicandoDescuento = false;
                if (!res.error) {
                    item.descuento_tipo = this.itemDescuentoTipo;
                    item.descuento_valor = this.itemDescuentoValor;
                    item.descuento_monto = res.descuento_monto;
                    if (this.selectedOrder && res.total !== undefined) this.selectedOrder.total = res.total;
                    this.itemDescuentoId = null;
                    this.itemDescuentoValor = null;
                }
                this.cdr.detectChanges();
            },
            error: () => { this.aplicandoDescuento = false; this.cdr.detectChanges(); }
        });
    }

    quitarDescuentoItem(item: any): void {
        if (!this.selectedOrder || !item.id || this.aplicandoDescuento) return;
        this.aplicandoDescuento = true;
        this.meseroService.quitarDescuentoItem(this.selectedOrder.id, item.id).subscribe({
            next: (res) => {
                this.aplicandoDescuento = false;
                if (!res.error) {
                    item.descuento_tipo = null;
                    item.descuento_valor = null;
                    item.descuento_monto = 0;
                    if (this.selectedOrder && res.total !== undefined) this.selectedOrder.total = res.total;
                }
                this.cdr.detectChanges();
            },
            error: () => { this.aplicandoDescuento = false; this.cdr.detectChanges(); }
        });
    }

    formatMonto(monto: any): string {
        const value = parseFloat(monto || 0);
        return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
    }
}

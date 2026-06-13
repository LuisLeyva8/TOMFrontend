import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { MesasService, Mesa, MesasStats } from '../../admin/mesas/mesas.service';
import { ReservacionesService, Reservacion } from '../../admin/mesas/reservaciones.service';
import { EmpleadosService, Empleado } from '../../admin/empleados/empleados.service';


@Component({
    selector: 'app-cajero-mesas',
    templateUrl: './cajero-mesas.html',
    standalone: false
})
export class CajeroMesas implements OnInit, OnDestroy {

    // ── Mesas ────────────────────────────────────────────────────
    mesas: Mesa[] = [];
    stats: MesasStats = { libre: 0, ocupada: 0, reservada: 0, mantenimiento: 0, total: 0 };

    // ── Reservaciones ────────────────────────────────────────────
    reservaciones: Reservacion[] = [];
    currentDate: string = new Date().toLocaleDateString('en-CA');
    today: string = new Date().toLocaleDateString('en-CA');

    // ── UI State ─────────────────────────────────────────────────
    isLoading = true;
    isLoadingRes = false;
    error = '';
    successMsg = '';
    activeFilter = 'todos';
    private msgTimer: any;
    private refreshInterval: any;
    autoRefreshSeconds = 30;
    autoRefreshEnabled = true;

    // ── Modal Reservación ────────────────────────────────────────
    showReservationModal = false;
    isSaving = false;
    form = {
        nombre_cliente: '',
        fecha: this.today,
        hora: '20:00',
        mesa_id: null as number | null,
        personas: 2
    };

    // ── Horarios ─────────────────────────────────────────────────
    horasDisponibles: string[] = [];

    // ── Confirm ──────────────────────────────────────────────────
    showConfirm = false;
    confirmTitle = '';
    confirmMsg = '';
    confirmAction: () => void = () => { };

    // ── Meseros (Empleados) ──────────────────────────────────────
    meseros: Empleado[] = [];
    showAsignarModal = false;
    mesaParaAsignar: Mesa | null = null;
    meseroSeleccionadoId: number | null = null;
    isAsignando = false;

    // ── Floor plan interaction ────────────────────────────────────
    showMesaDetailPanel = false;
    selectedMesaForDetail: Mesa | null = null;

    // ── View mode ─────────────────────────────────────────────────
    viewMode: 'floorplan' | 'grid' = 'floorplan';

    constructor(
        private mesasService: MesasService,
        private reservacionesService: ReservacionesService,
        private empleadosService: EmpleadosService,
        private cdr: ChangeDetectorRef,
        private ngZone: NgZone
    ) { }

    ngOnInit() {
        this.buildHoras();
        this.loadAll();
        this.loadMeseros();
        this.startAutoRefresh();
    }

    ngOnDestroy() {
        this.stopAutoRefresh();
        if (this.msgTimer) clearTimeout(this.msgTimer);
    }

    buildHoras() {
        for (let h = 12; h <= 23; h++) {
            this.horasDisponibles.push(`${String(h).padStart(2, '0')}:00`);
            this.horasDisponibles.push(`${String(h).padStart(2, '0')}:30`);
        }
    }

    // ── Refresh ──────────────────────────────────────────────────
    startAutoRefresh() {
        this.autoRefreshSeconds = 30;
        if (this.refreshInterval) clearInterval(this.refreshInterval);
        this.refreshInterval = setInterval(() => {
            this.autoRefreshSeconds--;
            if (this.autoRefreshSeconds <= 0) {
                this.loadAll(true);
            }
            this.cdr.detectChanges();
        }, 1000);
    }

    stopAutoRefresh() {
        if (this.refreshInterval) clearInterval(this.refreshInterval);
    }

    toggleAutoRefresh() {
        this.autoRefreshEnabled = !this.autoRefreshEnabled;
        if (this.autoRefreshEnabled) {
            this.startAutoRefresh();
        } else {
            this.stopAutoRefresh();
        }
    }

    // ── Carga ────────────────────────────────────────────────────
    loadAll(silent = false) {
        this.loadMesas(silent);
        this.loadReservaciones();
    }

    loadMesas(silent = false) {
        if (!silent) this.isLoading = true;
        this.mesasService.getMesas(this.activeFilter).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    if (!res.error) {
                        this.mesas = res.mesas;
                        this.stats = res.stats;
                    }
                    this.isLoading = false;
                    if (this.autoRefreshEnabled) this.autoRefreshSeconds = 30;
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

    loadReservaciones() {
        this.isLoadingRes = true;
        this.reservacionesService.getReservaciones(this.currentDate).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    if (!res.error) this.reservaciones = res.reservaciones;
                    this.isLoadingRes = false;
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    this.isLoadingRes = false;
                    this.cdr.detectChanges();
                });
            }
        });
    }

    onDateChange() {
        this.loadReservaciones();
    }

    setFilter(f: string) {
        this.activeFilter = f;
        this.loadMesas();
    }

    // ── Reservaciones helpers ────────────────────────────────────
    getTodayReservation(mesaId: number): Reservacion | undefined {
        // Solo mostrar el botón "Cliente Llegó" para reservaciones PENDIENTES
        // (estado 'completada' significa que el cliente ya llegó y la mesa está ocupada)
        return this.reservaciones.find(r =>
            r.mesa_id === mesaId &&
            r.estado === 'pendiente' &&
            r.fecha === this.today &&
            r.hora_salida === null
        );
    }

    getCompletedReservation(mesaId: number): Reservacion | undefined {
        return this.reservaciones.find(r =>
            r.mesa_id === mesaId &&
            r.estado === 'completada' &&
            r.fecha === this.today
        );
    }

    markLeft(resId: number) {
        this.requestConfirm(
            'Liberar Mesa',
            '¿Confirmas que el cliente ya se fue? La mesa quedará disponible nuevamente.',
            () => {
                this.reservacionesService.updateEstado(resId, 'no_show').subscribe({
                    next: (res) => {
                        this.ngZone.run(() => {
                            if (res.error) {
                                alert(res.message);
                            } else {
                                this.showToast('Mesa liberada correctamente.');
                                this.loadAll(true);
                            }
                            this.cdr.detectChanges();
                        });
                    },
                    error: () => {
                        this.ngZone.run(() => {
                            alert('Error de conexión al liberar la mesa.');
                            this.cdr.detectChanges();
                        });
                    }
                });
            }
        );
    }

    isNearReservation(mesaId: number): boolean {
        const res = this.getTodayReservation(mesaId);
        if (!res) return false;
        const now = new Date();
        const resTime = new Date(`${res.fecha}T${res.hora}`);
        const diff = (resTime.getTime() - now.getTime()) / (1000 * 60 * 60);
        return diff <= 1 && diff >= -1;
    }

    getDisplayState(mesa: Mesa): string {
        if (mesa.estado === 'libre' && this.isNearReservation(mesa.id)) return 'reservada';
        return mesa.estado;
    }

    addHours(time: string, hours: number): string {
        if (!time) return '';
        const [h, m] = time.split(':').map(Number);
        const date = new Date(2000, 0, 1, h + hours, m, 0);
        return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    }

    // ── Color helpers ─────────────────────────────────────────────
    getEstadoBg(estado: string): string {
        switch (estado) {
            case 'libre': return 'bg-green-500/10 border-green-300 dark:border-green-700';
            case 'ocupada': return 'bg-red-500/10 border-red-300 dark:border-red-700';
            case 'reservada': return 'bg-amber-500/10 border-amber-300 dark:border-amber-700';
            case 'mantenimiento': return 'bg-slate-500/10 border-slate-300 dark:border-slate-600';
            default: return 'bg-slate-100 border-slate-200';
        }
    }

    getEstadoBadge(estado: string): string {
        switch (estado) {
            case 'libre': return 'bg-green-500 text-white';
            case 'ocupada': return 'bg-red-500 text-white';
            case 'reservada': return 'bg-amber-500 text-white';
            case 'mantenimiento': return 'bg-slate-500 text-white';
            default: return 'bg-slate-400 text-white';
        }
    }

    // ── Modal Reservación ────────────────────────────────────────
    openReservationModal(mesa?: Mesa) {
        this.form = {
            nombre_cliente: '',
            fecha: this.today,
            hora: '20:00',
            mesa_id: mesa ? mesa.id : null,
            personas: 2
        };
        this.showReservationModal = true;
        this.stopAutoRefresh();
    }

    closeReservationModal() {
        this.showReservationModal = false;
        if (this.autoRefreshEnabled) this.startAutoRefresh();
    }

    saveReservation() {
        if (!this.form.nombre_cliente || !this.form.fecha || !this.form.hora || !this.form.mesa_id || !this.form.personas) {
            alert('Por favor complete todos los campos.');
            return;
        }

        // Regla: No se puede reservar días antes
        if (this.form.fecha < this.today) {
            alert('No se puede crear una reservación para una fecha pasada.');
            return;
        }

        this.isSaving = true;

        // Regla: 2 horas por defecto
        const payload = {
            ...this.form,
            hora_fin: this.addHours(this.form.hora, 2)
        };

        this.reservacionesService.createReservacion(payload as any).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    if (res.error) {
                        alert(res.message);
                    } else {
                        this.showToast('Reservación creada correctamente.');
                        this.closeReservationModal();
                        this.loadAll(true);
                    }
                    this.isSaving = false;
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    alert('Error de conexión al crear la reservación.');
                    this.isSaving = false;
                    this.cdr.detectChanges();
                });
            }
        });
    }

    // ── Acciones de Reservaciones ────────────────────────────────
    markArrived(resId: number) {
        this.requestConfirm(
            'Llegada del Cliente',
            '¿Confirmas que el cliente de esta reservación ya llegó? La mesa pasará a estar ocupada.',
            () => {
                this.reservacionesService.updateEstado(resId, 'completada').subscribe({
                    next: (res) => {
                        this.ngZone.run(() => {
                            if (res.error) {
                                alert(res.message);
                            } else {
                                this.showToast('Llegada confirmada con éxito.');
                                this.loadAll(true);
                            }
                            this.cdr.detectChanges();
                        });
                    },
                    error: () => {
                        this.ngZone.run(() => {
                            alert('Error de conexión al confirmar llegada.');
                            this.cdr.detectChanges();
                        });
                    }
                });
            }
        );
    }

    // ── Confirm ──────────────────────────────────────────────────
    requestConfirm(title: string, msg: string, action: () => void) {
        this.confirmTitle = title;
        this.confirmMsg = msg;
        this.confirmAction = action;
        this.showConfirm = true;
    }

    executeConfirm() {
        if (this.confirmAction) this.confirmAction();
        this.showConfirm = false;
    }

    closeConfirm() { this.showConfirm = false; }

    // ── Toast ─────────────────────────────────────────────────────
    showToast(msg: string) {
        this.successMsg = msg;
        if (this.msgTimer) clearTimeout(this.msgTimer);
        this.msgTimer = setTimeout(() => {
            this.successMsg = '';
            this.cdr.detectChanges();
        }, 3500);
    }

    // ── Asignación de Mesas a Meseros ────────────────────────────
    loadMeseros() {
        this.empleadosService.getEmpleadosData().subscribe({
            next: (res) => {
                if (!res.error && res.empleados) {
                    // Filtrar solo los que tienen categoria_id = 2 (Mesero) y están activos
                    this.meseros = res.empleados.filter((e: Empleado) => e.categoria_id === 2 && e.estado === 'activo');
                }
            },
            error: (err) => {
                console.error("Error cargando meseros", err);
            }
        });
    }

    openAsignarModal(mesa: Mesa) {
        this.mesaParaAsignar = mesa;
        this.meseroSeleccionadoId = mesa.mesero_id || null;
        this.showAsignarModal = true;
    }

    closeAsignarModal() {
        this.showAsignarModal = false;
        this.mesaParaAsignar = null;
        this.meseroSeleccionadoId = null;
    }

    // ── Floor plan click handlers ─────────────────────────────────
    onMesaClickedFromViewer(mesa: Mesa) {
        this.selectedMesaForDetail = mesa;
        this.showMesaDetailPanel = true;
    }

    closeMesaDetailPanel() {
        this.showMesaDetailPanel = false;
        this.selectedMesaForDetail = null;
    }

    openReservationFromDetail() {
        if (!this.selectedMesaForDetail) return;
        const mesa = this.selectedMesaForDetail;
        this.closeMesaDetailPanel();
        this.openReservationModal(mesa);
    }

    markArrivedFromDetail() {
        const res = this.selectedMesaForDetail ? this.getTodayReservation(this.selectedMesaForDetail.id) : undefined;
        if (!res) return;
        this.closeMesaDetailPanel();
        this.markArrived(res.id);
    }

    markLeftFromDetail() {
        const res = this.selectedMesaForDetail ? this.getCompletedReservation(this.selectedMesaForDetail.id) : undefined;
        if (!res) return;
        this.closeMesaDetailPanel();
        this.markLeft(res.id);
    }

    saveAsignacion() {
        if (!this.mesaParaAsignar || (!this.meseroSeleccionadoId && this.meseroSeleccionadoId !== null)) return;

        this.isAsignando = true;
        this.error = '';

        // Si la mesa ya tenía un mesero (y es distinto), es reasignación
        // O si simplemente la mesa está ocupada/tiene órdenes y permitimos transferir
        if (this.mesaParaAsignar.mesero_id && this.mesaParaAsignar.mesero_id !== this.meseroSeleccionadoId) {
            this.mesasService.reasignarMesero(this.mesaParaAsignar.id, this.meseroSeleccionadoId as number).subscribe({
                next: (res) => {
                    this.isAsignando = false;
                    if (!res.error) {
                        this.showToast('Mesa reasignada y órdenes transferidas correctamente.');
                        this.closeAsignarModal();
                        this.loadAll(true);
                    } else {
                        this.error = res.message || 'Error al reasignar mesa';
                        this.closeAsignarModal();
                    }
                },
                error: (err) => {
                    this.isAsignando = false;
                    this.error = err.error?.message || 'Error de conexión';
                    this.closeAsignarModal();
                }
            });
        } else {
            // Asignación simple (mesa libre o antes sin mesero)
            this.mesasService.asignarMesero(this.mesaParaAsignar.id, this.meseroSeleccionadoId).subscribe({
                next: (res) => {
                    this.isAsignando = false;
                    if (!res.error) {
                        this.showToast('Mesa asignada correctamente.');
                        this.closeAsignarModal();
                        this.loadAll(true);
                    } else {
                        this.error = res.message || 'Error al asignar mesa';
                        this.closeAsignarModal();
                    }
                },
                error: (err) => {
                    this.isAsignando = false;
                    this.error = err.error?.message || 'Error de conexión';
                    this.closeAsignarModal();
                }
            });
        }
    }
}

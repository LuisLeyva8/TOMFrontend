import { Component, OnInit, ChangeDetectorRef, OnDestroy, NgZone } from '@angular/core';
import { ReservacionesService, Reservacion } from '../mesas/reservaciones.service';
import { MesasService, Mesa } from '../mesas/mesas.service';

@Component({
    selector: 'app-calendario',
    templateUrl: './calendario.html',
    standalone: false
})
export class Calendario implements OnInit, OnDestroy {

    // ── Fecha ────────────────────────────────────────────────────
    selectedDate: string = new Date().toLocaleDateString('en-CA');
    today: string = new Date().toLocaleDateString('en-CA');

    // ── Datos ────────────────────────────────────────────────────
    mesas: Mesa[] = [];
    reservaciones: Reservacion[] = [];

    // ── UI State ─────────────────────────────────────────────────
    isLoading = true;
    isLoadingReservaciones = false;
    error = '';
    successMsg = '';
    private msgTimer: any;

    // ── Horarios (12:00 – 23:30) ─────────────────────────────────
    horasDisponibles: string[] = [];

    // ── Disponibilidad [mesaId][hora] ─────────────────────────────
    disponibilidad: Record<number, Record<string, boolean>> = {};

    // ── Mapa reserva por celda [mesaId][hora] ─────────────────────
    reservaPorCelda: Record<number, Record<string, Reservacion>> = {};

    // ── Modal Nueva Reservación ──────────────────────────────────
    showModal = false;
    isEditing = false;
    isSaving = false;
    editingId: number | null = null;

    // ── Filtros ──────────────────────────────────────────────────
    searchQuery: string = '';

    form = {
        nombre_cliente: '',
        fecha: this.selectedDate,
        hora: '20:00',
        mesa_id: null as number | null,
        personas: 2,
        duration_hours: 2
    };

    // ── Confirm modal ─────────────────────────────────────────────
    showConfirm = false;
    confirmTitle = '';
    confirmMsg = '';
    confirmAction: () => void = () => { };

    constructor(
        private reservacionesService: ReservacionesService,
        private mesasService: MesasService,
        private cdr: ChangeDetectorRef,
        private ngZone: NgZone
    ) { }

    ngOnInit() {
        this.buildHoras();
        this.loadMesas();
    }

    ngOnDestroy() {
        if (this.msgTimer) clearTimeout(this.msgTimer);
    }

    // ── Helpers ──────────────────────────────────────────────────
    buildHoras() {
        this.horasDisponibles = [];
        for (let h = 12; h <= 23; h++) {
            this.horasDisponibles.push(`${String(h).padStart(2, '0')}:00`);
            this.horasDisponibles.push(`${String(h).padStart(2, '0')}:30`);
        }
    }

    get dateDisplay(): string {
        const d = new Date(this.selectedDate + 'T00:00:00');
        return d.toLocaleDateString('es-MX', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    }

    get isPastDate(): boolean {
        return this.selectedDate < this.today;
    }

    prevDay() {
        const d = new Date(this.selectedDate + 'T00:00:00');
        d.setDate(d.getDate() - 1);
        this.selectedDate = d.toLocaleDateString('en-CA');
        this.loadReservaciones();
    }

    nextDay() {
        const d = new Date(this.selectedDate + 'T00:00:00');
        d.setDate(d.getDate() + 1);
        this.selectedDate = d.toLocaleDateString('en-CA');
        this.loadReservaciones();
    }

    onDateChange() {
        this.loadReservaciones();
    }

    // ── Cargar datos ─────────────────────────────────────────────
    loadMesas() {
        this.isLoading = true;
        this.mesasService.getMesas().subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    if (!res.error) {
                        this.mesas = res.mesas;
                        this.loadReservaciones();
                    } else {
                        this.error = res.message || 'Error al cargar mesas';
                        this.isLoading = false;
                    }
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    this.error = 'Error de conexión al cargar mesas';
                    this.isLoading = false;
                    this.cdr.detectChanges();
                });
            }
        });
    }

    loadReservaciones() {
        this.isLoadingReservaciones = true;
        this.reservacionesService.getReservaciones(this.selectedDate).subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    if (!res.error) {
                        this.reservaciones = res.reservaciones;
                        this.buildDisponibilidad();
                    }
                    this.isLoading = false;
                    this.isLoadingReservaciones = false;
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.ngZone.run(() => {
                    this.isLoading = false;
                    this.isLoadingReservaciones = false;
                    this.cdr.detectChanges();
                });
            }
        });
    }

    buildDisponibilidad() {
        this.disponibilidad = {};
        this.reservaPorCelda = {};

        for (const mesa of this.mesas) {
            this.disponibilidad[mesa.id] = {};
            this.reservaPorCelda[mesa.id] = {};
            for (const hora of this.horasDisponibles) {
                this.disponibilidad[mesa.id][hora] = true;
            }
        }

        for (const r of this.reservaciones) {
            // No bloqueamos si está cancelada o es no-show.
            if (r.estado === 'cancelada' || r.estado === 'no_show') continue;

            const startHora = r.hora ? r.hora.slice(0, 5) : '';
            if (!startHora) continue;

            // Determinar el fin del bloqueo para esta reserva
            let bloqueaHasta = '23:59';
            if (r.hora_fin) {
                bloqueaHasta = r.hora_fin.slice(0, 5);
            } else if (r.hora_salida) {
                // Si ya se fue, solo bloqueamos hasta su hora de salida real
                const parts = r.hora_salida.split(' ');
                bloqueaHasta = (parts.length > 1) ? parts[1].slice(0, 5) : parts[0].slice(0, 5);
            } else {
                // Si no se ha ido y no tiene hora_fin, bloqueamos por 2 horas por defecto
                bloqueaHasta = this.addHours(startHora, 2);
            }

            if (this.disponibilidad[r.mesa_id]) {
                // Ahora marcamos cada celda que se solape con el intervalo [startHora, bloqueaHasta]
                for (const horaSlot of this.horasDisponibles) {
                    const slotEnd = this.add30Mins(horaSlot);

                    // Condición de solape: r.inicio < slot.fin Y r.fin > slot.inicio
                    if (startHora < slotEnd && bloqueaHasta > horaSlot) {
                        this.disponibilidad[r.mesa_id][horaSlot] = false;
                        this.reservaPorCelda[r.mesa_id][horaSlot] = r;
                    }
                }
            }
        }
    }

    add30Mins(time: string): string {
        if (!time) return '';
        const [h, m] = time.split(':').map(Number);
        const date = new Date(2000, 0, 1, h, m + 30, 0);
        return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    }

    addHours(time: string, hours: number): string {
        if (!time) return '';
        const [h, m] = time.split(':').map(Number);
        const date = new Date(2000, 0, 1, h + hours, m, 0);
        return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    }

    isCellAvailable(mesaId: number, hora: string): boolean {
        return this.disponibilidad[mesaId]?.[hora] ?? true;
    }

    getReserva(mesaId: number, hora: string): Reservacion | null {
        return this.reservaPorCelda[mesaId]?.[hora] ?? null;
    }

    getMesaEstadoClass(mesa: Mesa): string {
        switch (mesa.estado) {
            case 'libre': return 'bg-green-100 text-green-700 border-green-300';
            case 'ocupada': return 'bg-red-100 text-red-700 border-red-300';
            case 'reservada': return 'bg-amber-100 text-amber-700 border-amber-300';
            default: return 'bg-slate-100 text-slate-600 border-slate-300';
        }
    }

    // ── Selección desde la cuadrícula ────────────────────────────
    onCellClick(mesa: Mesa, hora: string) {
        if (this.isPastDate) return;
        if (!this.isCellAvailable(mesa.id, hora)) return;
        this.openModal(mesa.id, hora);
    }

    // ── Modal ────────────────────────────────────────────────────
    openModal(mesaId?: number, hora?: string) {
        this.isEditing = false;
        this.editingId = null;
        this.form = {
            nombre_cliente: '',
            fecha: this.selectedDate,
            hora: hora || '20:00',
            mesa_id: mesaId || null,
            personas: 2,
            duration_hours: 2
        };
        this.showModal = true;
    }

    openEditModal(res: Reservacion) {
        this.isEditing = true;
        this.editingId = res.id;
        this.form = {
            nombre_cliente: res.nombre_cliente,
            fecha: res.fecha,
            hora: res.hora.slice(0, 5),
            mesa_id: res.mesa_id,
            personas: res.personas,
            duration_hours: this.getDurationHours(res)
        };
        this.showModal = true;
    }

    closeModal() {
        this.showModal = false;
        this.isEditing = false;
        this.editingId = null;
    }

    saveReservation() {
        if (!this.form.nombre_cliente || !this.form.fecha || !this.form.hora || !this.form.mesa_id || !this.form.personas) {
            alert('Por favor complete todos los campos requeridos.');
            return;
        }

        // Regla: No se puede reservar días antes
        if (this.form.fecha < this.today) {
            alert('No se puede crear una reservación para una fecha pasada.');
            return;
        }

        this.isSaving = true;

        // Regla: Bloquear por la duración seleccionada
        const payload = {
            ...this.form,
            hora_fin: this.addHours(this.form.hora, this.form.duration_hours)
        };

        if (this.isEditing && this.editingId) {
            this.reservacionesService.updateReservacion({ id: this.editingId, ...payload as any }).subscribe({
                next: (res) => {
                    if (res.error) {
                        alert(res.message);
                    } else {
                        this.showSuccess('Reservación actualizada correctamente.');
                        this.closeModal();
                        this.loadReservaciones();
                    }
                    this.isSaving = false;
                    this.cdr.detectChanges();
                },
                error: () => {
                    alert('Error de conexión al actualizar la reservación.');
                    this.isSaving = false;
                }
            });
        } else {
            this.reservacionesService.createReservacion(payload as any).subscribe({
                next: (res) => {
                    if (res.error) {
                        alert(res.message);
                    } else {
                        this.showSuccess('Reservación creada correctamente.');
                        this.closeModal();
                        this.loadReservaciones();
                        this.loadMesas();
                    }
                    this.isSaving = false;
                    this.cdr.detectChanges();
                },
                error: () => {
                    alert('Error de conexión al crear la reservación.');
                    this.isSaving = false;
                }
            });
        }
    }

    // ── Acciones sobre reservaciones ─────────────────────────────
    cancelReservation(res: Reservacion) {
        this.requestConfirm(
            'Cancelar Reservación',
            `¿Confirmas cancelar la reservación de ${res.nombre_cliente}?`,
            () => {
                this.reservacionesService.updateEstado(res.id, 'cancelada').subscribe({
                    next: (r) => {
                        if (r.error) { alert(r.message); return; }
                        this.showSuccess('Reservación cancelada.');
                        this.loadReservaciones();
                        this.loadMesas();
                    },
                    error: () => alert('Error de conexión.')
                });
            }
        );
    }

    deleteReservation(res: Reservacion) {
        this.requestConfirm(
            'Eliminar Reservación',
            `¿Eliminar permanentemente la reservación de ${res.nombre_cliente}?`,
            () => {
                this.reservacionesService.deleteReservacion(res.id).subscribe({
                    next: (r) => {
                        if (r.error) { alert(r.message); return; }
                        this.showSuccess('Reservación eliminada.');
                        this.loadReservaciones();
                        this.loadMesas();
                    },
                    error: () => alert('Error de conexión.')
                });
            }
        );
    }

    markArrived(res: Reservacion) {
        this.requestConfirm(
            'Confirmar Llegada',
            `¿Marcar que ${res.nombre_cliente} ya llegó?`,
            () => {
                this.reservacionesService.updateEstado(res.id, 'completada').subscribe({
                    next: (r) => {
                        if (r.error) { alert(r.message); return; }
                        this.showSuccess('Mesa marcada como ocupada.');
                        this.loadReservaciones();
                        this.loadMesas();
                    },
                    error: () => alert('Error de conexión.')
                });
            }
        );
    }

    liberarMesa(res: Reservacion) {
        this.requestConfirm(
            'Liberar Mesa',
            `¿Confirmas que el cliente "${res.nombre_cliente}" ya se fue? La Mesa ${res.numero_mesa} quedará disponible.`,
            () => {
                this.reservacionesService.updateEstado(res.id, 'no_show').subscribe({
                    next: (r) => {
                        if (r.error) { alert(r.message); return; }
                        this.showSuccess('Mesa liberada correctamente.');
                        this.loadReservaciones();
                        this.loadMesas();
                    },
                    error: () => alert('Error de conexión al liberar la mesa.')
                });
            }
        );
    }

    // ── Stats del día ─────────────────────────────────────────────
    get reservacionesHoy(): Reservacion[] {
        let list = this.reservaciones.filter(r => r.estado !== 'cancelada' && r.estado !== 'no_show');
        if (this.searchQuery) {
            const q = this.searchQuery.toLowerCase();
            list = list.filter(r => 
                r.nombre_cliente.toLowerCase().includes(q) || 
                r.numero_mesa.toString().includes(q)
            );
        }
        return list;
    }

    getSlotType(mesaId: number, hora: string): string {
        const r = this.getReserva(mesaId, hora);
        if (!r) return '';

        const start = r.hora.slice(0, 5);
        
        // Determinar fin (mismo que en buildDisponibilidad)
        let end = '23:59';
        if (r.hora_fin) end = r.hora_fin.slice(0, 5);
        else if (r.hora_salida) {
            const parts = r.hora_salida.split(' ');
            end = (parts.length > 1) ? parts[1].slice(0, 5) : parts[0].slice(0, 5);
        } else end = this.addHours(start, 2);

        const slotEnd = this.add30Mins(hora);

        const isStart = (start === hora);
        const isEnd = (end === slotEnd) || (end > hora && end < slotEnd);

        if (isStart && isEnd) return 'single';
        if (isStart) return 'start';
        if (isEnd) return 'end';
        return 'middle';
    }

    get pendientes(): number {
        return this.reservaciones.filter(r => r.estado === 'pendiente').length;
    }

    get completadas(): number {
        return this.reservaciones.filter(r => r.estado === 'completada').length;
    }

    // ── Confirm helper ────────────────────────────────────────────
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

    closeConfirm() {
        this.showConfirm = false;
    }

    // ── Toast ─────────────────────────────────────────────────────
    showSuccess(msg: string) {
        this.successMsg = msg;
        if (this.msgTimer) clearTimeout(this.msgTimer);
        this.msgTimer = setTimeout(() => {
            this.successMsg = '';
            this.cdr.detectChanges();
        }, 3500);
    }

    getDurationHours(res: Reservacion): number {
        if (!res.hora_fin) return 2;
        const [h1, m1] = res.hora.split(':').map(Number);
        const [h2, m2] = res.hora_fin.split(':').map(Number);
        const diff = (h2 * 60 + m2) - (h1 * 60 + m1);
        return Math.max(1, Math.round(diff / 60 * 2) / 2); // Redondear a .5
    }
}

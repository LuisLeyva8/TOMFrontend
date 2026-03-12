import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { Router } from '@angular/router';
import {
    CajeroService,
    OrdenCajero,
    OrdenCancelada,
    CorteCajero,
    CorteResponse,
    CorteDetalleResponse
} from '../cajero.service';
import { Auth } from '../../auth/auth';
import { MeseroService } from '../../mesero/mesero.service';
import { environment } from '../../../environments/environment';

/** Estado de la caja persistido en localStorage */
interface EstadoCaja {
    abierta: boolean;
    monto_inicial: number;
    apertura: string;        // ISO datetime
    orden_inicio: number;    // MAX(id) cuando se abrió
}

@Component({
    selector: 'app-caja',
    standalone: false,
    templateUrl: './caja.html',
    styleUrls: ['./caja.scss']
})
export class Caja implements OnInit, OnDestroy {

    // ── Estado de caja ──────────────────────────────────────
    cajaAbierta = false;
    montoInicial = 0;
    cajaApertura = '';
    cajaOrdenInicio = 0;
    montoInicialInput = 0;
    abriendo = false;

    // ── Datos ────────────────────────────────────────────────
    ordenes: OrdenCajero[] = [];
    ordenesCanceladas: OrdenCancelada[] = [];
    cortes: CorteCajero[] = [];
    fechas: string[] = [];
    meseros: { id: string; usuario: string }[] = [];
    totalesBackend: any = null;
    esAdmin = false;

    // ── Filtros ──────────────────────────────────────────────
    filtroFecha = new Date().toLocaleDateString('en-CA'); // Usa formato YYYY-MM-DD local
    filtroMesero = '';

    // ── UI ───────────────────────────────────────────────────
    isLoading = false;
    error = '';

    // ── Modal ticket de corte ────────────────────────────────
    showTicketModal = false;
    ticketData: CorteResponse | null = null;
    ticketDetalle: CorteDetalleResponse | null = null;

    // ── Procesando corte ─────────────────────────────────────
    procesandoCorte = false;

    // ── Pagination ───────────────────────────────────────────
    currentPage = 1;
    itemsPerPage = 10;
    totalOrdenes = 0;

    currentPageCancel = 1;
    totalCanceladas = 0;

    currentPageCortes = 1;
    totalCortesCount = 0;

    // ── Órdenes pendientes de cobro ──────────────────────────
    ordenesPendientes: any[] = [];
    showCobrarModal = false;
    ordenACobrar: any = null;
    metodoPago = 'efectivo';
    cobrandoOrden = false;
    private refreshInterval: any;

    // ── Custom Modals (Premium Design) ───────────────────────
    showInfoModal = false;
    modalTitle = '';
    modalMessage = '';
    modalType: 'info' | 'success' | 'warning' | 'error' = 'info';
    modalIsConfirm = false;
    onConfirm: (() => void) | null = null;

    constructor(
        private cajeroService: CajeroService,
        private authService: Auth,
        private router: Router,
        private cdr: ChangeDetectorRef,
        private meseroService: MeseroService,
        private zone: NgZone
    ) { }

    ngOnInit(): void {
        this.restoreEstadoCaja();
        if (this.cajaAbierta) {
            this.loadData();
            this.loadOrdenesPendientes();
            this.refreshInterval = setInterval(() => {
                if (!this.showCobrarModal && !this.showTicketModal) {
                    this.loadOrdenesPendientes();
                }
            }, 10000); // M-04: Reducido a 10s para sincronizar mejor con el mesero (que usa 5s)
        }
    }

    ngOnDestroy(): void {
        if (this.refreshInterval) clearInterval(this.refreshInterval);
    }

    // ── Persistencia de estado de caja ──────────────────────
    private get estadoKey(): string {
        return 'cajero_estado_' + (localStorage.getItem('user_name') || 'default');
    }

    private restoreEstadoCaja(): void {
        const raw = localStorage.getItem(this.estadoKey);
        if (raw) {
            try {
                const estado: EstadoCaja = JSON.parse(raw);
                this.cajaAbierta = estado.abierta;
                this.montoInicial = estado.monto_inicial;
                this.cajaApertura = estado.apertura;
                this.cajaOrdenInicio = estado.orden_inicio;
            } catch { }
        }
    }

    private saveEstadoCaja(): void {
        const estado: EstadoCaja = {
            abierta: this.cajaAbierta,
            monto_inicial: this.montoInicial,
            apertura: this.cajaApertura,
            orden_inicio: this.cajaOrdenInicio
        };
        localStorage.setItem(this.estadoKey, JSON.stringify(estado));
    }

    private clearEstadoCaja(): void {
        localStorage.removeItem(this.estadoKey);
        this.cajaAbierta = false;
        this.montoInicial = 0;
        this.cajaApertura = '';
        this.cajaOrdenInicio = 0;
    }

    // ── Abrir caja ───────────────────────────────────────────
    abrirCaja(): void {
        if (this.montoInicialInput < 0) return;
        this.abriendo = true;
        this.cajeroService.abrirCaja(this.montoInicialInput).subscribe({
            next: (res) => {
                if (!res.error) {
                    this.cajaAbierta = true;
                    this.montoInicial = res.monto_inicial;
                    this.cajaApertura = res.caja_apertura;
                    this.cajaOrdenInicio = res.caja_orden_inicio;
                    this.saveEstadoCaja();
                    this.filtroFecha = new Date().toLocaleDateString('en-CA');
                    this.loadData();
                } else {
                    this.error = res.error ? 'Error al abrir la caja' : '';
                }
                this.zone.run(() => {
                    this.abriendo = false;
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.error = 'Error de conexión al abrir caja.';
                this.zone.run(() => {
                    this.abriendo = false;
                    this.cdr.detectChanges();
                });
            }
        });
    }

    // ── Cargar datos principales ─────────────────────────────
    loadData(): void {
        this.isLoading = true;
        this.error = '';
        this.cajeroService.getData({
            fecha: this.filtroFecha,
            mesero_id: this.filtroMesero,
            limit: this.itemsPerPage,
            page: this.currentPage,
            limit_cancel: this.itemsPerPage,
            page_cancel: this.currentPageCancel,
            limit_cortes: this.itemsPerPage,
            page_cortes: this.currentPageCortes
        }).subscribe({
            next: (res) => {
                if (!res.error) {
                    this.ordenes = res.ordenes;
                    this.ordenesCanceladas = res.ordenes_canceladas;
                    this.cortes = res.cortes;
                    this.fechas = res.fechas;
                    this.meseros = res.meseros;
                    this.totalOrdenes = res.total_ordenes;
                    this.totalCanceladas = res.total_canceladas;
                    this.totalCortesCount = res.total_cortes;
                    this.esAdmin = res.es_admin;
                    this.totalesBackend = res.totales;
                } else {
                    this.error = res.message || 'Error cargando datos de caja.';
                }
                this.zone.run(() => {
                    this.isLoading = false;
                    this.cdr.detectChanges();
                });
            },
            error: () => {
                this.error = 'Error de conexión con el servidor.';
                this.zone.run(() => {
                    this.isLoading = false;
                    this.cdr.detectChanges();
                });
            }
        });
    }

    loadOrdenesPendientes(): void {
        this.meseroService.getOrdenesActivas().subscribe({
            next: (res) => {
                if (!res.error) {
                    // Filtrar solo las que ya fueron cerradas por el mesero
                    this.ordenesPendientes = (res.ordenes || []).filter((o: any) => o.estado === 'por_pagar');
                }
                this.zone.run(() => this.cdr.detectChanges());
            }
        });
    }

    abrirCobrar(orden: any): void {
        this.ordenACobrar = orden;
        this.metodoPago = 'efectivo';
        this.showCobrarModal = true;
    }

    cerrarCobrar(): void {
        this.showCobrarModal = false;
        this.ordenACobrar = null;
    }

    // ── Precuenta (Cajero) ───────────────────────────────────
    generandoPrecuentaId: number | null = null;
    showPrecuentaModal = false;
    precuentaData: any = null;

    generarPrecuenta(orden: any): void {
        if (window.confirm(`¿Seguro que desea generar la precuenta para la mesa ${orden.mesa}?`)) {
            this.generandoPrecuentaId = orden.id;
            this.cajeroService.generarPrecuenta(orden.id).subscribe({
                next: (res) => {
                    this.generandoPrecuentaId = null;
                    if (!res.error) {
                        this.precuentaData = res.orden;
                        this.showPrecuentaModal = true;
                        this.loadOrdenesPendientes();
                    } else {
                        this.showModal('Error', res.message || 'Error al generar la precuenta', 'error');
                    }
                },
                error: () => {
                    this.generandoPrecuentaId = null;
                    this.showModal('Error', 'Error de conexión al generar la precuenta', 'error');
                }
            });
        }
    }

    cerrarPrecuenta(): void {
        this.showPrecuentaModal = false;
        this.precuentaData = null;
    }

    imprimirPrecuenta(): void {
        if (this.precuentaData) {
            const url = `${environment.apiUrl}/api/reporte_directo.php?id=${this.precuentaData.id}&tipo=ticket`;
            window.open(url, '_blank');
            this.cerrarPrecuenta();
        }
    }

    getPaymentDetails(orden: any): { method: string, label: string, amount: number }[] {
        if (!orden || !orden.metodos_pago_detalle) return [];
        try {
            const detalle = typeof orden.metodos_pago_detalle === 'string'
                ? JSON.parse(orden.metodos_pago_detalle)
                : orden.metodos_pago_detalle;
            
            return Object.keys(detalle).map(key => ({
                method: key,
                label: this.getMetodoPagoLabel(key),
                amount: Number(detalle[key])
            }));
        } catch (e) {
            return [];
        }
    }

    confirmarCobro(): void {
        if (!this.ordenACobrar) return;
        this.cobrandoOrden = true;
        
        // Si el mesero capturó metodos, usamos 'mixto' o el primero si es uno solo, 
        // pero la DB idealmente guarda el JSON detallado si el backend lo soporta.
        // Por compatibilidad con el API actual, pasamos el principal o 'mixto'.
        let mpFinal = this.metodoPago;
        const detalles = this.getPaymentDetails(this.ordenACobrar);
        
        if (detalles.length === 1) {
            mpFinal = detalles[0].method;
        } else if (detalles.length > 1) {
            mpFinal = 'mixto'; // El backend debe saber manejar 'mixto' leyendo los detalles
        }

        this.meseroService.cobrarOrden(this.ordenACobrar.id, mpFinal).subscribe({
            next: (res) => {
                this.cobrandoOrden = false;
                if (!res.error) {
                    this.cerrarCobrar();
                    this.loadOrdenesPendientes();
                    this.loadData();
                    // Automáticamente generar ticket para impresión
                    setTimeout(() => {
                        this.imprimirUltimoTicket(this.ordenACobrar.id);
                    }, 500);
                    this.showModal('Cobro Exitoso', 'La orden ha sido liquidada.', 'success');
                } else {
                    this.showModal('Error al Cobrar', res.message || 'Hubo un problema procesando el pago.', 'error');
                }
            },
            error: () => {
                this.cobrandoOrden = false;
                this.showModal('Error de Conexión', 'No se pudo comunicar con el servidor.', 'error');
            }
        });
    }

    // Helper para generar e imprimir el ticket final después de cobrar
    imprimirUltimoTicket(ordenId: number): void {
        const url = `${environment.apiUrl}/api/reporte_directo.php?id=${ordenId}&tipo=ticket`;
        window.open(url, '_blank');
    }

    aplicarFiltros(): void {
        this.currentPage = 1;
        this.currentPageCancel = 1;
        this.currentPageCortes = 1;
        this.loadData();
    }

    cambiarPagina(p: number, target: 'ordenes' | 'canceladas' | 'cortes' = 'ordenes'): void {
        if (target === 'ordenes') this.currentPage = p;
        if (target === 'canceladas') this.currentPageCancel = p;
        if (target === 'cortes') this.currentPageCortes = p;
        this.loadData();
    }

    get totalPages(): number {
        return Math.ceil(this.totalOrdenes / this.itemsPerPage);
    }

    get totalPagesCancel(): number {
        return Math.ceil(this.totalCanceladas / this.itemsPerPage);
    }

    get totalPagesCortes(): number {
        return Math.ceil(this.totalCortesCount / this.itemsPerPage);
    }

    getPagesArray(total: number): number[] {
        const pages = Math.ceil(total / this.itemsPerPage);
        return Array.from({ length: pages }, (_, i) => i + 1);
    }


    // ── Cortes ───────────────────────────────────────────────
    confirmarCorte(tipo: 'x' | 'z' | 'total'): void {
        const mensajes: Record<string, string> = {
            x: '¿Deseas ejecutar el Corte X? (Reporte parcial, la caja sigue abierta)',
            z: '¿Deseas ejecutar el Corte Z? (Cierre total de turno. Se cerrará la sesión)',
            total: '¿Deseas generar el Corte Total del día seleccionado?'
        };

        this.showModal(
            'Confirmar Corte',
            mensajes[tipo],
            'warning',
            true,
            () => this.ejecutarCorte(tipo)
        );
    }

    private ejecutarCorte(tipo: 'x' | 'z' | 'total'): void {
        this.procesandoCorte = true;
        this.cajeroService.generarCorte(tipo, this.filtroFecha, this.cajaOrdenInicio).subscribe({
            next: (res) => {
                this.ticketData = res;
                this.ticketDetalle = null; // Evitar duplicidad
                this.showTicketModal = true;
                this.procesandoCorte = false;

                if (tipo === 'z') {
                    this.clearEstadoCaja();
                }

                this.loadData();
                this.cdr.detectChanges();
            },
            error: () => {
                this.showModal('Error', 'No se pudo generar el corte.', 'error');
                this.procesandoCorte = false;
                this.cdr.detectChanges();
            }
        });
    }

    verDetalleCorte(id: number): void {
        this.cajeroService.getCorteDetalle(id).subscribe({
            next: (res) => {
                this.ticketDetalle = res;
                this.showTicketModal = true;
                this.ticketData = null;
                this.cdr.detectChanges();
            },
            error: () => this.showModal('Error', 'No se pudo cargar el detalle del corte.', 'error')
        });
    }

    cerrarTicket(): void {
        const debeLogout = this.ticketData?.cerrar_sesion ?? false;
        this.showTicketModal = false;
        this.ticketData = null;
        this.ticketDetalle = null;
        if (debeLogout) {
            this.authService.logout().subscribe({
                next: () => this.router.navigate(['/login']),
                error: () => this.router.navigate(['/login'])
            });
        }
    }

    cerrarTicketYSalir(): void {
        this.showTicketModal = false;
        this.authService.logout().subscribe({
            next: () => this.router.navigate(['/login']),
            error: () => this.router.navigate(['/login'])
        });
    }

    imprimirTicket(): void {
        window.print();
    }

    // ── Custom Modal Helpers ─────────────────────────────────
    showModal(title: string, msg: string, type: 'info' | 'success' | 'warning' | 'error' = 'info', isConfirm = false, onConfirm?: () => void): void {
        this.modalTitle = title;
        this.modalMessage = msg;
        this.modalType = type;
        this.modalIsConfirm = isConfirm;
        this.onConfirm = onConfirm || null;
        this.showInfoModal = true;
        this.zone.run(() => this.cdr.detectChanges());
    }

    closeModal(): void {
        this.showInfoModal = false;
        this.onConfirm = null;
        this.zone.run(() => this.cdr.detectChanges());
    }

    handleConfirm(): void {
        if (this.onConfirm) {
            const action = this.onConfirm;
            this.closeModal();
            action();
        }
    }

    // ── Helpers ──────────────────────────────────────────────
    formatFecha(fecha: string): string {
        if (!fecha) return '-';
        try {
            return new Date(fecha).toLocaleString('es-MX', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit'
            });
        } catch {
            return fecha;
        }
    }

    formatFechaCorta(fecha: string): string {
        if (!fecha) return '-';
        try {
            return new Date(fecha + 'T00:00:00').toLocaleDateString('es-MX', {
                day: '2-digit', month: '2-digit', year: 'numeric'
            });
        } catch {
            return fecha;
        }
    }

    formatHora(dt: string): string {
        if (!dt) return '-';
        try {
            return new Date(dt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
        } catch {
            return dt;
        }
    }

    formatMonto(n: any): string {
        const val = Number(n);
        if (isNaN(val)) return '$0.00';
        return '$' + val.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }

    getMetodoPagoIcon(metodo: string): string {
        if (!metodo) return 'help_outline';
        const m = metodo.toLowerCase();
        if (m === 'efectivo' || m === '01') return 'payments';
        if (m === 'tarjeta' || m === '04') return 'credit_card';
        if (m.includes('transf') || m === '03') return 'qr_code_scanner';
        return 'attach_money';
    }

    getMetodoPagoLabel(metodo: string): string {
        if (!metodo) return '-';
        const m = metodo.toUpperCase();
        if (m === '01' || m === 'EFECTIVO') return 'EFECTIVO';
        if (m === '04' || m === 'TARJETA') return 'TARJETA';
        if (m === '03' || m.includes('TRANSF')) return 'TRANSFERENCIA';
        return m;
    }

    get cajaAperturaFormatted(): string {
        return this.cajaApertura ? this.formatFecha(this.cajaApertura) : '-';
    }

    get ordenesCount(): number {
        return this.totalOrdenes;
    }

    get canceladasCount(): number {
        return this.totalCanceladas;
    }

    get ticketEsDeHistorial(): boolean {
        return !!this.ticketDetalle;
    }

    get ticketTitulo(): string {
        if (this.ticketData) return `Corte ${this.ticketData.tipo}`;
        if (this.ticketDetalle) return `Corte ${this.ticketDetalle.tipo} – Detalle`;
        return 'Ticket';
    }

    get totalVentasActuales(): number {
        if (this.totalesBackend) return this.totalesBackend.ventas;
        return this.ordenes
            .filter(o => o.estado === 'completada')
            .reduce((acc, o) => acc + Number(o.total || 0), 0);
    }

    get totalVentasEfectivo(): number {
        if (this.totalesBackend) return this.totalesBackend.efectivo;
        return this.ordenes
            .filter(o => o.estado === 'completada' && (o.metodo_pago || '').toLowerCase() === 'efectivo')
            .reduce((acc, o) => acc + Number(o.total || 0), 0);
    }

    get totalVentasTarjeta(): number {
        if (this.totalesBackend) return this.totalesBackend.tarjeta;
        return this.ordenes
            .filter(o => o.estado === 'completada' && (o.metodo_pago || '').toLowerCase() === 'tarjeta')
            .reduce((acc, o) => acc + Number(o.total || 0), 0);
    }

    get dineroEnCaja(): number {
        return Number(this.montoInicial) + this.totalVentasEfectivo;
    }
}


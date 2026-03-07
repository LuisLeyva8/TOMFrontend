import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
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

    // ── Órdenes pendientes de cobro ──────────────────────────
    ordenesPendientes: any[] = [];
    showCobrarModal = false;
    ordenACobrar: any = null;
    metodoPago = 'efectivo';
    cobrandoOrden = false;
    private refreshInterval: any;

    constructor(
        private cajeroService: CajeroService,
        private authService: Auth,
        private router: Router,
        private cdr: ChangeDetectorRef,
        private meseroService: MeseroService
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
            }, 20000);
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
                this.abriendo = false;
                this.cdr.detectChanges();
            },
            error: () => {
                this.error = 'Error de conexión al abrir caja.';
                this.abriendo = false;
                this.cdr.detectChanges();
            }
        });
    }

    // ── Cargar datos principales ─────────────────────────────
    loadData(): void {
        this.isLoading = true;
        this.error = '';
        this.cajeroService.getData({
            fecha: this.filtroFecha,
            mesero_id: this.filtroMesero
        }).subscribe({
            next: (res) => {
                if (!res.error) {
                    this.ordenes = res.ordenes;
                    this.ordenesCanceladas = res.ordenes_canceladas;
                    this.cortes = res.cortes;
                    this.fechas = res.fechas;
                    this.meseros = res.meseros;
                    this.esAdmin = res.es_admin;
                } else {
                    this.error = res.message || 'Error cargando datos de caja.';
                }
                this.isLoading = false;
                this.cdr.detectChanges();
            },
            error: () => {
                this.error = 'Error de conexión con el servidor.';
                this.isLoading = false;
                this.cdr.detectChanges();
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
                this.cdr.detectChanges();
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

    confirmarCobro(): void {
        if (!this.ordenACobrar) return;
        this.cobrandoOrden = true;
        this.meseroService.cobrarOrden(this.ordenACobrar.id, this.metodoPago).subscribe({
            next: (res) => {
                this.cobrandoOrden = false;
                if (!res.error) {
                    this.cerrarCobrar();
                    this.loadOrdenesPendientes();
                    this.loadData(); // Refrescar historial
                } else {
                    alert(res.message || 'Error al cobrar orden');
                }
            },
            error: () => {
                this.cobrandoOrden = false;
                alert('Error de conexión');
            }
        });
    }

    aplicarFiltros(): void {
        this.loadData();
    }


    // ── Cortes ───────────────────────────────────────────────
    confirmarCorte(tipo: 'x' | 'z' | 'total'): void {
        const mensajes: Record<string, string> = {
            x: '¿Deseas ejecutar el Corte X? (Reporte parcial, la caja sigue abierta)',
            z: '¿Deseas ejecutar el Corte Z? (Cierre total de turno. Se cerrará la sesión)',
            total: '¿Deseas generar el Corte Total del día seleccionado?'
        };
        if (!confirm(mensajes[tipo])) return;

        this.procesandoCorte = true;
        this.cajeroService.generarCorte(tipo, this.filtroFecha, this.cajaOrdenInicio).subscribe({
            next: (res) => {
                this.ticketData = res;
                this.showTicketModal = true;
                this.procesandoCorte = false;

                if (tipo === 'z') {
                    this.clearEstadoCaja();
                }

                this.loadData();
                this.cdr.detectChanges();
            },
            error: () => {
                alert('Error al generar el corte. Intenta de nuevo.');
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
            error: () => alert('No se pudo cargar el detalle del corte.')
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

    formatMonto(n: number): string {
        return '$' + (n ?? 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }

    getMetodoPagoIcon(metodo: string): string {
        if (!metodo) return 'help_outline';
        const m = metodo.toLowerCase();
        if (m === 'efectivo') return 'payments';
        if (m === 'tarjeta') return 'credit_card';
        if (m.includes('transf')) return 'qr_code_scanner';
        return 'attach_money';
    }

    get cajaAperturaFormatted(): string {
        return this.cajaApertura ? this.formatFecha(this.cajaApertura) : '-';
    }

    get ordenesCount(): number {
        return this.ordenes.length;
    }

    get canceladasCount(): number {
        return this.ordenesCanceladas.length;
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
        return this.ordenes
            .filter(o => o.estado === 'completada')
            .reduce((acc, o) => acc + (o.total || 0), 0);
    }

    get totalVentasEfectivo(): number {
        return this.ordenes
            .filter(o => o.estado === 'completada' && (o.metodo_pago || '').toLowerCase() === 'efectivo')
            .reduce((acc, o) => acc + (o.total || 0), 0);
    }

    get totalVentasTarjeta(): number {
        return this.ordenes
            .filter(o => o.estado === 'completada' && (o.metodo_pago || '').toLowerCase() === 'tarjeta')
            .reduce((acc, o) => acc + (o.total || 0), 0);
    }

    get dineroEnCaja(): number {
        // Solo fondo inicial + ventas en efectivo
        return Number(this.montoInicial) + this.totalVentasEfectivo;
    }
}


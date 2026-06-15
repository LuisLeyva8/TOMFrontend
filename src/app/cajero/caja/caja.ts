import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { Subscription } from 'rxjs';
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
import { NotificationSoundService } from '../../shared/services/notification-sound.service';
import { WsService } from '../../shared/services/ws.service';
import { AppConfigService } from '../../app-config.service';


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

    // ── Conciliación Corte Z ──────────────────────────────────
    montoContado: number | null = null;         // efectivo físico contado por cajero
    pendienteLogout = false;                    // true tras Corte Z, espera confirmación
    mesasAbiertasDetalle: { orden_id: number; mesa: string; estado: string }[] = [];

    // ── Config impresora ──────────────────────────────────────
    mostrarConfigImpresora = false;
    anchoPapel: '58mm' | '80mm' | 'A4' = '80mm';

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
    private wsSub: Subscription | null = null;
    cobrandoOrden = false;
    private knownPendingOrderIds: Set<number> = new Set();


    // ── Payment Capture (Cajero) ─────────────────────────────
    private _propinaOpcion: string = 'sin';
    get propinaOpcion(): string { return this._propinaOpcion; }
    set propinaOpcion(val: string) {
        this._propinaOpcion = val;
        this.sincronizarPagosConTotal();
    }

    private _propinaCustom: number | null = null;
    get propinaCustom(): number | null { return this._propinaCustom; }
    set propinaCustom(val: number | null) {
        this._propinaCustom = val;
        this.sincronizarPagosConTotal();
    }

    pagosSeleccionados: { metodo: string, monto: number | null }[] = [];
    metodosPago: any[] = [];

    // ── Descuentos (Cajero) ──────────────────────────────────
    descuentoTipo: 'porcentaje' | 'monto' = 'porcentaje';
    descuentoValor: number | null = null;
    descuentoMotivo = '';
    aplicandoDescuento = false;
    readonly descuentoSugerenciasPct = [10, 15, 20];
    readonly descuentoSugerenciasMonto = [50, 100, 250];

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
        public cdr: ChangeDetectorRef,
        private meseroService: MeseroService,
        private zone: NgZone,
        private soundService: NotificationSoundService,
        private wsService: WsService,
        private appConfig: AppConfigService
    ) {
        const saved = localStorage.getItem('ticket_papel') as '58mm' | '80mm' | 'A4' | null;
        if (saved) this.anchoPapel = saved;
    }


    ngOnInit(): void {
        this.restoreEstadoCaja();
        if (this.cajaAbierta) {
            this.loadData();
            this.loadOrdenesPendientes();
        }
        this.wsService.connect();
        this.wsSub = this.wsService.on('mesa_update').subscribe(() => {
            if (this.cajaAbierta && !this.showCobrarModal && !this.showTicketModal) {
                this.loadOrdenesPendientes();
            }
        });
    }

    ngOnDestroy(): void {
        this.wsSub?.unsubscribe();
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
                    // Incluir: cerradas por mesero, en precuenta, con pago ya capturado
                    const nuevasOrdenes = (res.ordenes || []).filter((o: any) =>
                        ['por_pagar', 'precuenta', 'pago_capturado'].includes(o.estado)
                    );
                    
                    this.checkForNewPaymentRequests(nuevasOrdenes);
                    
                    this.ordenesPendientes = (res.ordenes || []).filter((o: any) =>
                        ['por_pagar', 'precuenta', 'pago_capturado', 'listo', 'entregado'].includes(o.estado)
                    );
                }
                this.zone.run(() => this.cdr.detectChanges());
            }
        });
    }

    private checkForNewPaymentRequests(nuevas: any[]): void {
        const isFirstLoad = this.knownPendingOrderIds.size === 0 && this.ordenesPendientes.length === 0;
        let hasNew = false;
        
        nuevas.forEach(o => {
            if (!this.knownPendingOrderIds.has(o.id)) {
                this.knownPendingOrderIds.add(o.id);
                if (!isFirstLoad) hasNew = true;
            }
        });
        
        if (hasNew) {
            this.soundService.playSound('orden-cobrar');
        }
    }


    abrirCobrar(orden: any): void {
        this.ordenACobrar = orden;
        this._propinaOpcion = 'sin';
        this._propinaCustom = null;
        this.descuentoTipo = 'porcentaje';
        this.descuentoValor = null;
        this.descuentoMotivo = '';
        this.pagosSeleccionados = [{ metodo: '', monto: null }];
        // Sincronizar campos de descuento/subtotal con el estado real de la orden
        this.meseroService.getDetalleOrden(orden.id).subscribe({
            next: (res: any) => {
                if (!res.error && this.ordenACobrar && this.ordenACobrar.id === orden.id) {
                    this.ordenACobrar.subtotal = res.orden.subtotal;
                    this.ordenACobrar.total = res.orden.total;
                    this.ordenACobrar.descuento_tipo = res.orden.descuento_tipo;
                    this.ordenACobrar.descuento_valor = res.orden.descuento_valor;
                    this.ordenACobrar.descuento_monto = res.orden.descuento_monto;
                    this.sincronizarPagosConTotal();
                    this.zone.run(() => this.cdr.detectChanges());
                }
            }
        });
        if (this.metodosPago.length === 0) {
            this.meseroService.getMetodosPago().subscribe({
                next: (res) => {
                    this.metodosPago = res.metodos || [{ nombre: 'efectivo', id: 1 }];
                    this.pagosSeleccionados[0].metodo = this.metodosPago[0].nombre;
                    this.pagosSeleccionados[0].monto = this.subtotalPago;
                    this.cdr.markForCheck();
                },
                error: () => {
                    this.metodosPago = [{ nombre: 'efectivo', id: 1 }];
                    this.pagosSeleccionados[0].metodo = 'efectivo';
                    this.pagosSeleccionados[0].monto = this.subtotalPago;
                    this.cdr.markForCheck();
                }
            });
        } else {
            this.pagosSeleccionados[0].metodo = this.metodosPago[0].nombre;
            this.pagosSeleccionados[0].monto = this.subtotalPago;
        }
        this.showCobrarModal = true;
    }

    /** Base a cobrar: si hay descuento aplicado, el total ya lo refleja. */
    get subtotalPago(): number {
        if (this.montoDescuento > 0) return Number(this.ordenACobrar?.total || 0);
        const val = this.ordenACobrar?.subtotal || this.ordenACobrar?.total || 0;
        return Number(val);
    }

    /** Subtotal previo al descuento (para desglose en pantalla y ticket). */
    get subtotalSinDescuento(): number {
        return Number(this.ordenACobrar?.subtotal || this.ordenACobrar?.total || 0);
    }

    get montoDescuento(): number {
        return Number(this.ordenACobrar?.descuento_monto || 0);
    }

    get descuentoEditable(): boolean {
        return !!this.ordenACobrar && this.ordenACobrar.estado !== 'pago_capturado';
    }

    aplicarDescuento(): void {
        if (!this.ordenACobrar || !this.descuentoValor || this.descuentoValor <= 0 || this.aplicandoDescuento) return;
        this.aplicandoDescuento = true;
        this.cajeroService.aplicarDescuento(
            this.ordenACobrar.id, this.descuentoTipo, this.descuentoValor, this.descuentoMotivo || undefined
        ).subscribe({
            next: (res) => {
                this.zone.run(() => {
                    this.aplicandoDescuento = false;
                    if (!res.error) {
                        this.ordenACobrar.subtotal = res.subtotal;
                        this.ordenACobrar.total = res.total;
                        this.ordenACobrar.descuento_tipo = this.descuentoTipo;
                        this.ordenACobrar.descuento_valor = this.descuentoValor;
                        this.ordenACobrar.descuento_monto = res.descuento;
                        this.descuentoValor = null;
                        this.descuentoMotivo = '';
                        this.sincronizarPagosConTotal();
                    } else {
                        this.showModal('Error', res.message || 'No se pudo aplicar el descuento.', 'error');
                    }
                    this.cdr.detectChanges();
                });
            },
            error: (err) => {
                this.zone.run(() => {
                    this.aplicandoDescuento = false;
                    this.showModal('Error', err?.error?.message || 'No se pudo aplicar el descuento.', 'error');
                    this.cdr.detectChanges();
                });
            }
        });
    }

    quitarDescuento(): void {
        if (!this.ordenACobrar || this.aplicandoDescuento) return;
        this.aplicandoDescuento = true;
        this.cajeroService.quitarDescuento(this.ordenACobrar.id).subscribe({
            next: (res) => {
                this.zone.run(() => {
                    this.aplicandoDescuento = false;
                    if (!res.error) {
                        this.ordenACobrar.total = res.total;
                        this.ordenACobrar.descuento_tipo = null;
                        this.ordenACobrar.descuento_valor = null;
                        this.ordenACobrar.descuento_monto = 0;
                        this.sincronizarPagosConTotal();
                    } else {
                        this.showModal('Error', res.message || 'No se pudo retirar el descuento.', 'error');
                    }
                    this.cdr.detectChanges();
                });
            },
            error: (err) => {
                this.zone.run(() => {
                    this.aplicandoDescuento = false;
                    this.showModal('Error', err?.error?.message || 'No se pudo retirar el descuento.', 'error');
                    this.cdr.detectChanges();
                });
            }
        });
    }

    get propinaCalculada(): number {
        const sub = this.subtotalPago;
        if (this.propinaOpcion === 'sin') return 0;
        if (this.propinaOpcion === 'otro') return this.propinaCustom || 0;
        const val = Number(this.propinaOpcion);
        return isNaN(val) ? 0 : sub * (val / 100);
    }

    get totalConPropina(): number {
        const total = Number(this.subtotalPago) + Number(this.propinaCalculada);
        return Number(total.toFixed(2));
    }

    sincronizarPagosConTotal(): void {
        if (this.pagosSeleccionados.length === 1) {
            this.pagosSeleccionados[0].monto = this.totalConPropina;
        }
    }

    get tipLabel(): string {
        if (this.propinaOpcion === 'sin') return '';
        if (this.propinaOpcion === 'otro') return '(Monto)';
        return `(${this.propinaOpcion}%)`;
    }

    distribuirEquitativamente(): void {
        const count = this.pagosSeleccionados.length;
        if (count === 0) return;
        const total = this.totalConPropina;
        const base = Math.floor((total / count) * 100) / 100;
        this.pagosSeleccionados.forEach(p => p.monto = base);
        const diff = total - (base * count);
        if (diff > 0 && this.pagosSeleccionados.length > 0) {
            this.pagosSeleccionados[0].monto = Number((this.pagosSeleccionados[0].monto! + diff).toFixed(2));
        }
    }

    agregarMetodoPago(): void {
        this.pagosSeleccionados.push({ metodo: this.metodosPago.length > 0 ? this.metodosPago[0].nombre : '', monto: null });
    }

    removerMetodoPago(index: number): void {
        if (this.pagosSeleccionados.length > 1) {
            this.pagosSeleccionados.splice(index, 1);
        }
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
        this.showModal(
            'Confirmar Precuenta',
            `¿Seguro que desea generar la precuenta para la mesa ${orden.mesa}?`,
            'warning',
            true,
            () => {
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
        );
    }

    cerrarPrecuenta(): void {
        this.showPrecuentaModal = false;
        this.precuentaData = null;
    }

    imprimirPrecuenta(): void {
        const d = this.precuentaData;
        if (!d) return;

        const pageWidth  = this.anchoPapel === 'A4' ? '210mm' : this.anchoPapel;
        const marginSize = this.anchoPapel === 'A4' ? '1cm' : '2mm';
        const is58 = this.anchoPapel === '58mm';
        const isA4 = this.anchoPapel === 'A4';
        const base   = is58 ? 13 : isA4 ? 12 : 12;
        const negSz  = is58 ? 22 : isA4 ? 20 : 20;
        const headSz = is58 ? 15 : isA4 ? 14 : 14;
        const subSz  = is58 ? 13 : isA4 ? 12 : 12;
        const metaSz = is58 ? 12 : isA4 ? 11 : 11;
        const bigSz  = is58 ? 16 : isA4 ? 15 : 15;
        const ftSz   = is58 ? 10 : isA4 ? 9 : 9;

        const fmt = (n: number) => '$' + Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        const { logoHtml, nombre } = this.ticketNegocioHeader();

        const descuento = d.descuento ?? d.descuento_monto ?? 0;
        const subtotal  = d.subtotal ?? d.total;

        const itemsHtml = (d.items as any[]).map(it => {
            const nombreProd = it.nombre_producto || it.nombre || 'Producto';
            const precio = Number(it.precio != null ? it.precio : (it.subtotal != null ? it.subtotal / (it.cantidad || 1) : 0));
            const mods = (it.modificadores as any[] || []).map((m: any) => {
                const extra = Number(m.precio ?? m.precio_extra ?? 0);
                return `<tr><td class="mod" colspan="2">&nbsp;&nbsp;+ ${m.nombre}${extra > 0 ? ' (' + fmt(extra) + ')' : ''}</td></tr>`;
            }).join('');
            const nota = it.notas ? `<tr><td class="mod" colspan="2">&nbsp;&nbsp;* ${it.notas}</td></tr>` : '';
            return `
<tr class="item">
  <td>${it.cantidad}x ${nombreProd}</td>
  <td class="r">${fmt(precio)}</td>
</tr>${mods}${nota}`;
        }).join('');

        const descuentoHtml = descuento > 0 ? `
<tr><td>Subtotal</td><td class="r">${fmt(subtotal)}</td></tr>
<tr><td>Descuento${d.descuento_tipo === 'porcentaje' ? ` (${d.descuento_valor}%)` : ''}</td><td class="r">-${fmt(descuento)}</td></tr>` : '';

        const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Precuenta ${d.mesa}</title>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:Arial,Helvetica,sans-serif;font-size:${base}px;width:${pageWidth};color:#000;padding:2mm}
  @page{size:${pageWidth} auto;margin:${marginSize}}
  .c{text-align:center}.r{text-align:right}
  .neg{font-size:${negSz}px;font-weight:900;letter-spacing:1px;margin-bottom:1px}
  h2{font-size:${headSz}px;font-weight:700;margin-top:1px}
  .meta{font-size:${metaSz}px;font-weight:600;margin-top:2px}
  .sep{border-top:1px dashed #000;margin:4px 0}
  .sep2{border-top:2px solid #000;margin:4px 0}
  table{width:100%;border-collapse:collapse}
  td{padding:2px 1px;font-size:${base}px}
  td.r{text-align:right}
  .item td{border-bottom:1px dotted #ccc;padding:3px 1px}
  .mod{font-size:${base - 1}px}
  .big td{font-size:${bigSz}px;font-weight:900;padding-top:3px}
  .ft{font-size:${ftSz}px;text-align:center;margin-top:4px;font-weight:600}
  .nota{font-size:${ftSz}px;text-align:center;margin-top:4px;font-style:italic}
  .app-ft{font-size:${ftSz}px;text-align:center;margin-top:2px}
</style>
</head>
<body>
<div class="c">
  ${logoHtml}
  <div class="neg">${nombre}</div>
  <h2>PRECUENTA</h2>
  <div class="meta">Mesa: ${d.mesa}</div>
  <div class="meta">Mesero: ${d.mesero ?? d.mesero_nombre ?? ''}</div>
  <div class="meta">${d.created_at ?? d.fecha ?? ''}</div>
</div>
<div class="sep2"></div>
<table>${itemsHtml}</table>
<div class="sep"></div>
<table>
  ${descuentoHtml}
  <tr class="big"><td>TOTAL</td><td class="r">${fmt(d.total)}</td></tr>
</table>
<div class="sep2"></div>
<div class="nota">Este documento no es un comprobante fiscal.</div>
<div class="ft">*** GRACIAS POR SU PREFERENCIA ***</div>
<div class="app-ft">TOM POS</div>
</body>
</html>`;

        this.printHtml(html);
    }

    /** Ver detalle de una precuenta existente */
    verPrecuentaDetalle(orden: any): void {
        this.isLoading = true;
        this.meseroService.getDetalleOrden(orden.id).subscribe({
            next: (res: any) => {
                this.isLoading = false;
                if (!res.error) {
                    this.precuentaData = res.orden;
                    this.showPrecuentaModal = true;
                } else {
                    this.showModal('Error', 'No se pudo obtener el detalle de la precuenta.', 'error');
                }
            },
            error: () => {
                this.isLoading = false;
                this.showModal('Error', 'Error de conexión al cargar la precuenta.', 'error');
            }
        });
    }

    /** Alias used in updated HTML template */
    confirmarGenerarPrecuenta(orden: any): void {
        this.generarPrecuenta(orden);
    }

    /** Imprimir ticket directamente por id y tipo */
    imprimirTicketDirecto(ordenId: number, tipo: string = 'ticket'): void {
        const token = localStorage.getItem('jwt_token') || '';
        const url = `${environment.apiUrl}/api/reporte_directo.php?id=${ordenId}&tipo=${tipo}&token=${token}`;
        this.printUrl(url);
    }

    getPaymentDetails(orden: any): { method: string, label: string, amount: number }[] {
        const raw = orden?.pagos_detalle || orden?.metodos_pago_detalle;
        if (!raw) return [];
        try {
            const detail = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (Array.isArray(detail)) {
                return detail.map(p => ({
                    method: p.metodo || p.nombre || 'Otro',
                    label: this.getMetodoPagoLabel(p.metodo || p.nombre || 'Otro'),
                    amount: Number(p.monto || 0)
                }));
            } else if (typeof detail === 'object' && detail !== null) {
                return Object.keys(detail).map(key => ({
                    method: key,
                    label: this.getMetodoPagoLabel(key),
                    amount: Number(detail[key] || 0)
                }));
            }
        } catch (e) { }
        return [];
    }

    getMetodoPagoLabel(method: string): string {
        if (!method) return 'N/A';
        const m = method.toLowerCase();
        if (m === '01' || m.includes('efectivo')) return 'Efectivo';
        if (m === '04' || m.includes('tarjeta')) return 'Tarjeta';
        if (m === '03' || m.includes('transf')) return 'Transferencia';
        if (m.includes('vales') || m.includes('vale')) return 'Vales / Cupones';
        return method.charAt(0).toUpperCase() + method.slice(1);
    }

    getMetodoPagoIcon(method: string): string {
        if (!method) return 'help_outline';
        const m = method.toLowerCase();
        if (m === '01' || m.includes('efectivo')) return 'payments';
        if (m === '04' || m.includes('tarjeta')) return 'credit_card';
        if (m === '03' || m.includes('transf')) return 'qr_code_scanner';
        if (m.includes('vales') || m.includes('vale')) return 'confirmation_number';
        return 'receipt';
    }

    confirmarCobro(): void {
        if (!this.ordenACobrar) return;
        this.cobrandoOrden = true;
        
        // M-15: Si estamos cobrando desde precuenta, SIEMPRE capturamos los montos nuevos del formulario local.
        // Solo saltamos a finalizar si ya es un pago capturado previo por otro medio (opcional según flujo)
        const yaFueCapturadoPreviamente = this.ordenACobrar.estado === 'pago_capturado' || (this.ordenACobrar.pagos_detalle && this.ordenACobrar.estado !== 'precuenta');

        if (yaFueCapturadoPreviamente) {
            const detalles = this.getPaymentDetails(this.ordenACobrar);
            this.finalizarCobroPeticion(detalles);
        } else {
            // Validar montos locales
            const sumaPagos = this.pagosSeleccionados.reduce((sum, p) => sum + (p.monto || 0), 0);
            const totalEsperado = this.totalConPropina;

            if (Math.abs(sumaPagos - totalEsperado) > 0.1) {
                this.cobrandoOrden = false;
                const diferencia = totalEsperado - sumaPagos;
                this.showModal('Monto Incorrecto', `La suma de los pagos (${this.formatMonto(sumaPagos)}) no coincide con el total esperado (${this.formatMonto(totalEsperado)}). Diferencia: ${this.formatMonto(diferencia)}`, 'warning');
                return;
            }

            if (this.pagosSeleccionados.some(p => !p.metodo || !p.monto)) {
                this.cobrandoOrden = false;
                this.showModal('Error', 'Debe completar todos los métodos de pago.', 'error');
                return;
            }

            const payload = {
                propina_monto: this.propinaCalculada,
                propina_porcentaje: this.propinaOpcion === 'sin' ? null : (this.propinaOpcion === 'otro' ? 'Custom' : `${this.propinaOpcion}%`),
                pagos_detalle: this.pagosSeleccionados.map(p => ({
                    metodo: p.metodo,
                    monto: +(p.monto || 0)
                }))
            };

            this.meseroService.capturarPago(this.ordenACobrar.id, payload).subscribe({
                next: (res) => {
                    if (!res.error) {
                        this.finalizarCobroPeticion(payload.pagos_detalle.map(p => ({method: p.metodo})));
                    } else {
                        this.cobrandoOrden = false;
                        this.showModal('Error', res.message || 'Error al capturar los detalles del pago.', 'error');
                    }
                },
                error: () => {
                    this.cobrandoOrden = false;
                    this.showModal('Error', 'Error al comunicarse con el servidor.', 'error');
                }
            });
        }
    }

    private finalizarCobroPeticion(detalles: any[]): void {
        let mpFinal = 'efectivo';
        if (detalles.length === 1) {
            mpFinal = detalles[0].method || 'efectivo';
        } else if (detalles.length > 1) {
            mpFinal = 'mixto';
        }

        this.meseroService.cobrarOrden(this.ordenACobrar.id, mpFinal).subscribe({
            next: (res) => {
                this.cobrandoOrden = false;
                if (!res.error) {
                    const id = this.ordenACobrar.id;
                    this.cerrarCobrar();
                    this.loadOrdenesPendientes();
                    this.loadData();
                    setTimeout(() => {
                        this.imprimirUltimoTicket(id);
                    }, 500);
                    this.showModal('Cobro Exitoso', 'La orden ha sido liquidada.', 'success');
                } else {
                    this.showModal('Error al Cobrar', res.message || 'Hubo un problema procesando el pago.', 'error');
                }
            },
            error: () => {
                this.cobrandoOrden = false;
                this.showModal('Error de Conexión', 'No se pudo comunicar con el servidor al cobrar la orden.', 'error');
            }
        });
    }

    // Helper para generar e imprimir el ticket final después de cobrar
    imprimirUltimoTicket(ordenId: number): void {
        const token = localStorage.getItem('jwt_token') || '';
        const url = `${environment.apiUrl}/api/reporte_directo.php?id=${ordenId}&tipo=ticket&token=${token}`;
        this.printUrl(url);
    }

    private ticketNegocioHeader(): { logoHtml: string; nombre: string } {
        const neg = this.appConfig.negocio();
        const nombre = neg?.nombre || localStorage.getItem('negocio_nombre') || 'TOM POS';
        let logo: string | null = neg?.logo ?? null;

        // Logo viene como /storage/... (path relativo al backend, no al frontend)
        // Blob URL context no puede resolver URLs relativas — necesita URL absoluta
        if (logo && logo.startsWith('/')) {
            logo = environment.apiUrl.replace(/\/$/, '') + logo;
        }

        const logoHtml = logo
            ? `<img src="${logo}" style="display:block;margin:0 auto 4px;max-width:70%;max-height:35mm;object-fit:contain;" alt="logo">`
            : '';
        return { logoHtml, nombre };
    }

    printHtml(html: string): void {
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

    private printUrl(url: string): void {
        const frame = document.getElementById('silentPrintFrame') as HTMLIFrameElement;
        if (frame) {
            frame.src = url;
        } else {
            window.open(url, '_blank');
        }
    }

    confirmarPagoCapturado(orden: any): void {
        this.showModal(
            'Confirmar Pago',
            `¿Confirmar el pago capturado por el mesero para la Mesa ${orden.mesa}?\nTotal: ${this.formatMonto(orden.total)}`,
            'warning',
            true,
            () => {
                this.cobrandoOrden = true;
                this.meseroService.cobrarOrden(orden.id, 'mixto').subscribe({
                    next: (res) => {
                        this.cobrandoOrden = false;
                        if (!res.error) {
                            this.loadOrdenesPendientes();
                            this.loadData();
                            setTimeout(() => this.imprimirUltimoTicket(orden.id), 500);
                            this.showModal('Cobro Exitoso', 'La orden ha sido liquidada y el ticket se está imprimiendo.', 'success');
                        } else {
                            this.showModal('Error', res.message || 'Error al confirmar el pago', 'error');
                        }
                    },
                    error: () => {
                        this.cobrandoOrden = false;
                        this.showModal('Error de Conexión', 'No se pudo comunicar con el servidor.', 'error');
                    }
                });
            }
        );
    }

    getMetodosPagoStr(orden: any): string {
        try {
            const pagos = typeof orden.pagos_detalle === 'string'
                ? JSON.parse(orden.pagos_detalle)
                : orden.pagos_detalle;
            if (!pagos || !Array.isArray(pagos) || pagos.length === 0) return orden.metodo_pago || '-';
            return pagos.map((p: any) => `${p.metodo}: ${this.formatMonto(p.monto)}`).join(' + ');
        } catch { return orden.metodo_pago || '-'; }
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
            z: '¿Deseas ejecutar el Corte Z? (Cierre definitivo de turno)',
            total: '¿Deseas generar el Corte Total del día seleccionado?'
        };

        this.showModal(
            'Confirmar Corte',
            mensajes[tipo],
            'warning',
            true,
            () => this.ejecutarCorte(tipo, false)
        );
    }

    private ejecutarCorte(tipo: 'x' | 'z' | 'total', forzarCierre: boolean): void {
        this.procesandoCorte = true;
        this.cajeroService.generarCorte(tipo, this.filtroFecha, this.cajaOrdenInicio, forzarCierre).subscribe({
            next: (res) => {
                this.procesandoCorte = false;

                // Mesas abiertas – requiere confirmación explícita para Corte Z
                if (res.error && res.code === 'MESAS_ABIERTAS') {
                    this.mesasAbiertasDetalle = res.mesas_abiertas || [];
                    const detalle = this.mesasAbiertasDetalle
                        .map(m => `• Orden #${m.orden_id} – Mesa ${m.mesa} (${m.estado})`)
                        .join('\n');
                    this.showModal(
                        'Mesas Activas',
                        `${res.message}\n\n${detalle}\n\n¿Continuar de todas formas?`,
                        'warning',
                        true,
                        () => this.ejecutarCorte(tipo, true)
                    );
                    this.cdr.detectChanges();
                    return;
                }

                if (res.error) {
                    this.showModal('Error', res.message || 'No se pudo generar el corte.', 'error');
                    this.cdr.detectChanges();
                    return;
                }

                this.montoContado = null;
                this.ticketData = res;
                this.ticketDetalle = null;
                this.showTicketModal = true;

                // Para Corte Z: marcar pendiente de logout pero NO cerrar sesión todavía
                if (tipo === 'z') {
                    this.pendienteLogout = true;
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

    get efectivoEsperadoEnCaja(): number {
        const inicial = this.ticketData?.monto_inicial ?? 0;
        const efectivo = this.ticketData?.totales_pago?.efectivo ?? 0;
        return Number(inicial) + Number(efectivo);
    }

    get diferenciaCaja(): number {
        if (this.montoContado === null) return 0;
        return Number(this.montoContado) - this.efectivoEsperadoEnCaja;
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
        // Corte Z: cierra el modal pero NO hace logout automático.
        // El usuario debe hacer clic en "Cerrar Sesión" explícitamente.
        this.showTicketModal = false;
        this.ticketData = null;
        this.ticketDetalle = null;
        this.pendienteLogout = false;
        this.montoContado = null;
    }

    cerrarTicketYSalir(): void {
        this.showTicketModal = false;
        this.ticketData = null;
        this.ticketDetalle = null;
        this.pendienteLogout = false;
        this.montoContado = null;
        this.authService.logout().subscribe({
            next: () => this.router.navigate(['/login']),
            error: () => this.router.navigate(['/login'])
        });
    }

    guardarAnchoPapel(ancho: string): void {
        this.anchoPapel = ancho as '58mm' | '80mm' | 'A4';
        localStorage.setItem('ticket_papel', ancho);
        this.mostrarConfigImpresora = false;
    }

    imprimirTicket(): void {
        const fuente = this.ticketData ?? this.ticketDetalle;
        if (!fuente) return;

        const tp = (fuente as any).totales_pago ?? {};
        const tipo = (fuente as any).tipo ?? 'X';
        const usuario = (fuente as any).usuario ?? (fuente as any).mesero_usuario ?? 'Sistema';
        const fechaHora = (fuente as any).fecha_hora_corte ?? (fuente as any).hora_corte ?? '';
        const totalOrdenes = (fuente as any).total_ordenes ?? (fuente as any).ordenes ?? 0;
        const monto = (fuente as any).monto_total ?? 0;
        const ventas_brutas = (fuente as any).ventas_brutas ?? 0;
        const total_descuentos = (fuente as any).total_descuentos ?? 0;
        const total_propinas = (fuente as any).total_propinas ?? 0;
        const monto_inicial = (fuente as any).monto_inicial ?? 0;
        const canceladas = (fuente as any).canceladas ?? 0;
        const total_canceladas = (fuente as any).total_canceladas ?? 0;
        const lineas: string[] = (fuente as any).lineas ?? (fuente as any).detalles ?? [];

        const fmtMonto = (n: number) =>
            '$' + Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

        const pageWidth   = this.anchoPapel === 'A4' ? '210mm' : this.anchoPapel;
        const marginSize  = this.anchoPapel === 'A4' ? '1cm' : '2mm';
        const is58        = this.anchoPapel === '58mm';
        const isA4        = this.anchoPapel === 'A4';
        const base        = is58 ? 14 : isA4 ? 13 : 13;
        const negSz       = is58 ? 22 : isA4 ? 20 : 20;
        const headSz      = is58 ? 16 : isA4 ? 15 : 15;
        const subSz       = is58 ? 15 : isA4 ? 14 : 14;
        const metaSz      = is58 ? 13 : isA4 ? 12 : 12;
        const bigSz       = is58 ? 17 : isA4 ? 15 : 15;
        const linSz       = is58 ? 13 : isA4 ? 12 : 12;
        const ftSz        = is58 ? 11 : isA4 ? 10 : 10;

        const { logoHtml, nombre: negNombre } = this.ticketNegocioHeader();
        const appLogoUrl = window.location.origin + '/assets/logo-v2.png';
        const appLogoSz  = is58 ? '18mm' : isA4 ? '28mm' : '22mm';

        const lineasHtml = lineas.length
            ? lineas.map(l => {
                const esCan = l.includes('CANCELADA');
                return `<tr class="${esCan ? 'can' : ''}"><td colspan="2" class="lin">${l}</td></tr>`;
              }).join('')
            : `<tr><td colspan="2" class="c lin">Sin registros en el periodo</td></tr>`;

        const desglose = [
            tp.efectivo     > 0 ? `<tr><td>Efectivo</td><td class="r">${fmtMonto(tp.efectivo)}</td></tr>` : '',
            tp.tarjeta      > 0 ? `<tr><td>Tarjeta</td><td class="r">${fmtMonto(tp.tarjeta)}</td></tr>` : '',
            tp.transferencia > 0 ? `<tr><td>Transferencia</td><td class="r">${fmtMonto(tp.transferencia)}</td></tr>` : '',
            tp.otro         > 0 ? `<tr><td>Otros</td><td class="r">${fmtMonto(tp.otro)}</td></tr>` : '',
        ].filter(Boolean).join('');

        const conciliacion = (fuente as any).cerrar_sesion ? `
<div class="sep"></div>
<table>
  <tr><td>Fondo inicial</td><td class="r">${fmtMonto(monto_inicial)}</td></tr>
  <tr><td>+ Efectivo cobrado</td><td class="r">${fmtMonto(tp.efectivo ?? 0)}</td></tr>
  <tr class="bold"><td>Efectivo esperado</td><td class="r">${fmtMonto(Number(monto_inicial) + Number(tp.efectivo ?? 0))}</td></tr>
</table>` : '';

        const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Corte ${tipo}</title>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:Arial,Helvetica,sans-serif;font-size:${base}px;width:${pageWidth};color:#000;padding:2mm}
  @page{size:${pageWidth} auto;margin:${marginSize}}
  .c{text-align:center}.r{text-align:right}
  .neg{font-size:${negSz}px;font-weight:900;letter-spacing:1px;margin-bottom:1px}
  h2{font-size:${headSz}px;font-weight:700;margin-top:1px}
  .meta{font-size:${metaSz}px;font-weight:600;margin-top:2px}
  .sep{border-top:1px dashed #000;margin:4px 0}
  .sep2{border-top:2px solid #000;margin:4px 0}
  table{width:100%;border-collapse:collapse}
  td{padding:2px 1px;font-size:${base}px}
  td.r{text-align:right}
  .lin{font-size:${linSz}px;padding:2px 0;border-bottom:1px dotted #bbb;word-break:break-word}
  .can td{font-size:${linSz + 2}px;font-weight:900;color:#000;border-bottom:1px solid #000}
  .bold{font-weight:700}
  .big td{font-size:${bigSz}px;font-weight:900;padding-top:3px}
  .ft{font-size:${ftSz}px;text-align:center;margin-top:4px;font-weight:600}
  .app-ft{font-size:${ftSz}px;text-align:center;margin-top:2px}
</style>
</head>
<body>
<div class="c">
  ${logoHtml}
  <div class="neg">${negNombre}</div>
  <h2>CORTE ${tipo}</h2>
  <div class="meta">${fechaHora}</div>
  <div class="meta">Cajero: ${usuario}</div>
</div>
<div class="sep2"></div>

<table>${lineasHtml}</table>

<div class="sep2"></div>
<table>
  <tr><td>Ordenes cobradas</td><td class="r">${totalOrdenes}</td></tr>
  ${canceladas > 0 ? `<tr><td style="font-size:${linSz + 2}px;font-weight:900">*** CANCELADAS: ${canceladas} ***</td><td class="r" style="font-size:${linSz + 2}px;font-weight:900">${fmtMonto(total_canceladas)}</td></tr>` : ''}
  ${ventas_brutas > 0 && ventas_brutas !== monto ? `<tr><td>Ventas brutas</td><td class="r">${fmtMonto(ventas_brutas)}</td></tr>` : ''}
  ${total_descuentos > 0 ? `<tr><td>(-) Descuentos</td><td class="r">${fmtMonto(total_descuentos)}</td></tr>` : ''}
  ${total_propinas > 0 ? `<tr><td>(+) Propinas</td><td class="r">${fmtMonto(total_propinas)}</td></tr>` : ''}
</table>
<div class="sep"></div>
<table><tr class="big"><td>TOTAL NETO</td><td class="r">${fmtMonto(monto)}</td></tr></table>
${desglose ? `<div class="sep"></div><table>${desglose}</table>` : ''}
${conciliacion}
<div class="sep2"></div>
<div class="ft">*** GRACIAS POR USAR TOM ***</div>
<div class="app-ft"><img src="${appLogoUrl}" style="display:block;margin:2mm auto 0;max-height:${appLogoSz};max-width:60%;object-fit:contain;" alt="TOM POS"></div>
</body>
</html>`;

        this.printHtml(html);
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


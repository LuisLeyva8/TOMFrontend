import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { CajeroService, OrdenCajero } from '../../cajero/cajero.service';
import { MeseroService, DetalleOrden } from '../../mesero/mesero.service';
import { environment } from '../../../environments/environment';

@Component({
    selector: 'app-facturacion',
    standalone: false,
    templateUrl: './facturacion.html',
    styleUrls: ['./facturacion.css']
})
export class Facturacion implements OnInit {
    ordenes: OrdenCajero[] = [];
    filtrosActuales = {
        fecha: new Date().toISOString().split('T')[0],
        orden_id: null as number | null
    };
    isLoading = false;
    busquedaRealizada = false;
    error = '';
    apiUrl = environment.apiUrl;

    // View States
    viewDetail = false;
    showInvoiceDocument = false;
    selectedOrdenId: number | null = null;
    detalleOrden: DetalleOrden | null = null;
    isCargandoDetalle = false;
    isEditable = true;
    savedToken: string | null = null;
    activeFacturaId: number | null = null;
    invoiceHistory: any[] = [];

    billingData = {
        nombre_cliente: 'Público en General',
        rfc: 'XAXX010101000',
        direccion: '',
        email: '',
        regimen_fiscal: '616',
        metodo_pago: '01',
        uso_cfdi: 'S01'
    };

    currentDate = new Date();
    invoiceNumber = '';

    // Security Modal State
    showSecurityModal = false;
    securityCredentials = {
        usuario: '',
        password: ''
    };
    isRevalidando = false;
    forceReGenerate = false;

    // View States
    showDialog = false;
    dialogData = {
        title: '',
        message: '',
        type: 'info' as 'success' | 'error' | 'info'
    };

    openDialog(title: string, message: string, type: 'success' | 'error' | 'info' = 'info') {
        this.dialogData = { title, message, type };
        this.showDialog = true;
        this.cdr.detectChanges();
    }

    closeDialog() {
        this.showDialog = false;
    }

    constructor(
        private cajeroService: CajeroService,
        private meseroService: MeseroService,
        private cdr: ChangeDetectorRef,
        private router: Router
    ) { }

    ngOnInit(): void {
        this.buscar();
    }

    buscar(): void {
        if (this.isLoading) return;
        this.isLoading = true;
        this.error = '';
        this.busquedaRealizada = true;

        this.cajeroService.getData({
            fecha: this.filtrosActuales.fecha,
            orden_id: this.filtrosActuales.orden_id || undefined
        }).subscribe({
            next: (response) => {
                if (response.error) {
                    this.error = response.message || 'Error al buscar órdenes';
                    this.ordenes = [];
                } else {
                    this.ordenes = response.ordenes;
                }
                this.isLoading = false;
                setTimeout(() => this.cdr.detectChanges());
            },
            error: () => {
                this.error = 'Error de conexión con el servidor.';
                this.isLoading = false;
                setTimeout(() => this.cdr.detectChanges());
            }
        });
    }

    limpiar(): void {
        this.filtrosActuales = {
            fecha: new Date().toISOString().split('T')[0],
            orden_id: null
        };
        this.buscar();
    }

    abrirFactura(ordenId: number): void {
        this.selectedOrdenId = ordenId;
        this.viewDetail = true;
        this.showInvoiceDocument = false;
        this.isCargandoDetalle = true;
        this.invoiceHistory = []; // Limpiar historial previo
        this.isEditable = true;
        this.activeFacturaId = null;
        this.savedToken = null;
        this.billingData = {
            nombre_cliente: 'Público en General',
            rfc: 'XAXX010101000',
            direccion: '',
            email: '',
            regimen_fiscal: '616',
            metodo_pago: '01',
            uso_cfdi: 'S01'
        };
        this.cdr.detectChanges(); // Trigger immediately to show loading

        this.meseroService.getDetalleOrden(ordenId).subscribe({
            next: (res) => {
                if (!res.error) {
                    this.detalleOrden = res.orden;
                    this.invoiceNumber = `FACT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${ordenId}`;

                    this.cajeroService.getFacturacion(ordenId, true).subscribe({
                        next: (billRes) => {
                            this.invoiceHistory = billRes.history || [];
                            if (billRes.success && billRes.datos && billRes.datos.id) {
                                this.activeFacturaId = billRes.datos.id;
                                this.savedToken = billRes.datos.token;
                                this.billingData = {
                                    nombre_cliente: billRes.datos.nombre_cliente || 'Público en General',
                                    rfc: billRes.datos.rfc || 'XAXX010101000',
                                    direccion: billRes.datos.direccion || '',
                                    email: billRes.datos.email || '',
                                    regimen_fiscal: billRes.datos.regimen_fiscal || '616',
                                    metodo_pago: billRes.datos.metodo_pago || '01',
                                    uso_cfdi: billRes.datos.uso_cfdi || 'S01'
                                };
                                this.isEditable = false; // Bloqueado si ya existe
                            } else {
                                this.isEditable = true;
                                this.savedToken = null;
                                this.activeFacturaId = null;
                                this.billingData = {
                                    nombre_cliente: 'Público en General',
                                    rfc: 'XAXX010101000',
                                    direccion: '',
                                    email: '',
                                    regimen_fiscal: '616',
                                    metodo_pago: '01',
                                    uso_cfdi: 'S01'
                                };
                            }
                            this.isCargandoDetalle = false;
                            setTimeout(() => this.cdr.detectChanges());
                        },
                        error: () => {
                            this.isCargandoDetalle = false;
                            setTimeout(() => this.cdr.detectChanges());
                        }
                    });
                } else {
                    this.error = 'No se pudo cargar el detalle de la orden.';
                    this.viewDetail = false;
                    this.isCargandoDetalle = false;
                    setTimeout(() => this.cdr.detectChanges());
                }
            },
            error: () => {
                this.error = 'Error al comunicar con el servidor.';
                this.viewDetail = false;
                this.isCargandoDetalle = false;
                setTimeout(() => this.cdr.detectChanges());
            }
        });
    }

    cerrarDetalle(): void {
        this.viewDetail = false;
        this.showInvoiceDocument = false;
        this.detalleOrden = null;
        this.selectedOrdenId = null;
    }

    solicitarModificacion(): void {
        this.showSecurityModal = true;
        this.securityCredentials = { usuario: '', password: '' };
        this.cdr.detectChanges();
    }

    cancelarSeguridad(): void {
        this.showSecurityModal = false;
    }

    confirmarRevalidar(): void {
        if (!this.securityCredentials.usuario || !this.securityCredentials.password) {
            this.openDialog('Campos Incompletos', 'Por favor ingrese usuario y contraseña', 'info');
            return;
        }

        this.isRevalidando = true;
        this.cajeroService.revalidarAdmin(this.securityCredentials).subscribe({
            next: (res) => {
                this.isRevalidando = false;
                if (res.success) {
                    this.showSecurityModal = false;
                    this.isEditable = true;
                    this.forceReGenerate = true; // Flag for the next save
                    this.openDialog('Acceso Concedido', 'Los campos se han habilitado para generar una nueva factura. La factura anterior quedará como descartada.', 'success');
                } else {
                    this.openDialog('Error de Validación', res.message, 'error');
                }
                this.cdr.detectChanges();
            },
            error: (err) => {
                this.isRevalidando = false;
                this.openDialog('Error de Seguridad', (err.error?.message || 'Credenciales incorrectas'), 'error');
                this.cdr.detectChanges();
            }
        });
    }

    generarDocumento(): void {
        if (!this.selectedOrdenId) return;

        this.isLoading = true;
        const body = new URLSearchParams();
        body.set('orden_id', this.selectedOrdenId.toString());
        body.set('nombre_cliente', this.billingData.nombre_cliente);
        body.set('rfc', this.billingData.rfc);
        body.set('direccion', this.billingData.direccion);
        body.set('email', this.billingData.email);
        body.set('regimen_fiscal', this.billingData.regimen_fiscal);
        body.set('metodo_pago', this.billingData.metodo_pago);
        body.set('uso_cfdi', this.billingData.uso_cfdi);

        if (this.forceReGenerate) {
            body.set('re_generar', 'true');
        }

        this.cajeroService.guardarFacturacion(body.toString()).subscribe({
            next: (res) => {
                this.isLoading = false;
                if (res.success) {
                    this.savedToken = res.token;
                    this.forceReGenerate = false;
                    // Navigate in the SAME window as requested, using token for security
                    this.router.navigate(['/admin/billing/invoice'], { queryParams: { token: res.token } });
                } else {
                    this.openDialog('Atención', (res.message || res.error || 'Respuesta fallida del servidor'), 'error');
                }
            },
            error: (err) => {
                this.isLoading = false;
                const msg = err.error?.message || err.error?.error || 'Error de conexión con la API.';
                this.openDialog('Error del Sistema', msg, 'error');
            }
        });
    }

    imprimir(): void {
        window.print();
    }

    formatMonto(monto: number): string {
        return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(monto);
    }

    get subtotal(): number {
        return (this.detalleOrden?.total || 0) / 1.16;
    }

    get iva(): number {
        return (this.detalleOrden?.total || 0) - this.subtotal;
    }

    verFactura(token: string): void {
        this.router.navigate(['/admin/billing/invoice'], { queryParams: { token: token } });
    }

    actualizarHistorial(): void {
        if (!this.selectedOrdenId) return;
        this.cajeroService.getFacturacion(this.selectedOrdenId, true).subscribe({
            next: (res) => {
                this.invoiceHistory = res.history || [];
                this.cdr.detectChanges();
            }
        });
    }

    toggleQRStatus(facturaId: number, currentStatus: boolean): void {
        const newStatus = !currentStatus;
        if (this.isLoading) return;

        this.isLoading = true;
        this.cajeroService.toggleQR(facturaId, newStatus).subscribe({
            next: (res) => {
                this.isLoading = false;
                if (res.success) {
                    this.actualizarHistorial();
                } else {
                    this.openDialog('Error', 'Error al actualizar estado del QR', 'error');
                }
            },
            error: () => {
                this.isLoading = false;
                this.openDialog('Conexión', 'Error de conexión con la API', 'error');
            }
        });
    }

    get qrUrl(): string {
        const baseUrl = window.location.origin;
        let url = `${baseUrl}/factura/consulta`;
        if (this.savedToken) {
            url += `?token=${this.savedToken}`;
        } else {
            url += `?id=${this.selectedOrdenId}`;
        }
        return `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(url)}`;
    }
}

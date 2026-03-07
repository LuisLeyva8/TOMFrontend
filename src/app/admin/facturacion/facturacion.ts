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
        this.cdr.detectChanges(); // Trigger immediately to show loading

        this.meseroService.getDetalleOrden(ordenId).subscribe({
            next: (res) => {
                if (!res.error) {
                    this.detalleOrden = res.orden;
                    this.invoiceNumber = `FACT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${ordenId}`;

                    this.cajeroService.getFacturacion(ordenId).subscribe({
                        next: (billRes) => {
                            if (billRes.success && billRes.datos) {
                                this.billingData = {
                                    nombre_cliente: billRes.datos.nombre_cliente || 'Público en General',
                                    rfc: billRes.datos.rfc || 'XAXX010101000',
                                    direccion: billRes.datos.direccion || '',
                                    email: billRes.datos.email || '',
                                    regimen_fiscal: billRes.datos.regimen_fiscal || '616',
                                    metodo_pago: billRes.datos.metodo_pago || '01',
                                    uso_cfdi: billRes.datos.uso_cfdi || 'S01'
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

        this.cajeroService.guardarFacturacion(body.toString()).subscribe({
            next: (res) => {
                this.isLoading = false;
                if (res.success) {
                    // Navigate in the SAME window as requested
                    this.router.navigate(['/admin/billing/invoice'], { queryParams: { id: this.selectedOrdenId } });
                } else {
                    alert('Error al guardar datos: ' + (res.message || res.error));
                }
            },
            error: () => {
                this.isLoading = false;
                alert('Error al enviar datos al servidor.');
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

    get qrUrl(): string {
        const baseUrl = window.location.origin;
        const data = `${baseUrl}/menu/generar_factura.php?id=${this.selectedOrdenId}`;
        return `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(data)}`;
    }
}

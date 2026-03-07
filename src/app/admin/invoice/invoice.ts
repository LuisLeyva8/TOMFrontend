import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CajeroService } from '../../cajero/cajero.service';
import { MeseroService, DetalleOrden } from '../../mesero/mesero.service';

@Component({
    selector: 'app-invoice',
    standalone: false,
    templateUrl: './invoice.html',
    styleUrls: ['./invoice.css']
})
export class Invoice implements OnInit {
    ordenId: number | null = null;
    detalleOrden: DetalleOrden | null = null;
    billingData = {
        nombre_cliente: 'Público en General',
        rfc: 'XAXX010101000',
        direccion: '',
        email: '',
        regimen_fiscal: '616',
        metodo_pago: '01',
        uso_cfdi: 'S01'
    };
    isLoading = true;
    currentDate = new Date();
    invoiceNumber = '';

    constructor(
        private route: ActivatedRoute,
        private router: Router,
        private cajeroService: CajeroService,
        private meseroService: MeseroService,
        private cdr: ChangeDetectorRef
    ) { }

    ngOnInit(): void {
        this.route.queryParams.subscribe(params => {
            const id = params['id'];
            if (id) {
                this.ordenId = +id;
                this.cargarDatos();
            } else {
                this.isLoading = false;
                alert('ID de orden no proporcionado');
            }
        });
    }

    cargarDatos(): void {
        if (!this.ordenId) return;

        this.meseroService.getDetalleOrden(this.ordenId).subscribe({
            next: (res) => {
                if (!res.error) {
                    this.detalleOrden = res.orden;
                    this.invoiceNumber = `FACT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${this.ordenId}`;

                    this.cajeroService.getFacturacion(this.ordenId!).subscribe({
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
                            this.isLoading = false;
                            setTimeout(() => this.cdr.detectChanges());
                        },
                        error: () => {
                            this.isLoading = false;
                            setTimeout(() => this.cdr.detectChanges());
                        }
                    });
                } else {
                    alert('Error al cargar la orden');
                    this.isLoading = false;
                }
            },
            error: () => {
                alert('Error de conexión');
                this.isLoading = false;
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
        const data = `${baseUrl}/menu/generar_factura.php?id=${this.ordenId}`;
        return `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(data)}`;
    }

    volver(): void {
        this.router.navigate(['/admin/billing']);
    }
}

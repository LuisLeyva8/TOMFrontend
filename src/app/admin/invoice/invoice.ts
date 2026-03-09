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

    token: string | null = null;
    isPublic = false;

    // Dialog Modal State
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
        private route: ActivatedRoute,
        private router: Router,
        private cajeroService: CajeroService,
        private meseroService: MeseroService,
        private cdr: ChangeDetectorRef
    ) { }

    ngOnInit(): void {
        this.route.queryParams.subscribe(params => {
            const id = params['id'];
            const token = params['token'];

            if (token) {
                this.token = token;
                this.isPublic = true;
                this.cargarDatosPorToken(token);
            } else if (id) {
                this.ordenId = +id;
                this.isPublic = false;
                this.cargarDatos();
            } else {
                this.isLoading = false;
                this.openDialog('Enlace Incompleto', 'Se requiere un token o ID de orden para visualizar la factura.', 'error');
            }
        });
    }

    cargarDatosPorToken(token: string): void {
        this.cajeroService.getFacturacionByToken(token).subscribe({
            next: (res) => {
                if (res.success && res.datos) {
                    this.ordenId = res.datos.orden_id;
                    this.billingData = {
                        nombre_cliente: res.datos.nombre_cliente,
                        rfc: res.datos.rfc,
                        direccion: res.datos.direccion,
                        email: res.datos.email,
                        regimen_fiscal: res.datos.regimen_fiscal,
                        metodo_pago: res.datos.metodo_pago,
                        uso_cfdi: res.datos.uso_cfdi
                    };

                    this.invoiceNumber = `FACT-${new Date(res.datos.fecha_creacion || res.datos.orden_fecha).toISOString().slice(0, 10).replace(/-/g, '')}-${this.ordenId}`;

                    // Unified data from the new PHP API
                    this.detalleOrden = {
                        id: res.datos.orden_id,
                        mesa: res.datos.mesa,
                        estado: res.datos.estado,
                        total: res.datos.orden_total,
                        fecha: res.datos.orden_fecha,
                        comentarios: '', // Not needed for invoice
                        mesero_nombre: res.datos.mesero_nombre,
                        items: (res.datos.items || []).map((item: any) => ({
                            producto_id: item.producto_id,
                            cantidad: item.cantidad,
                            nombre: item.producto_nombre || item.nombre,
                            precio: parseFloat(item.producto_precio || item.precio || 0),
                            subtotal: item.cantidad * parseFloat(item.producto_precio || item.precio || 0),
                            item_estado: item.estado || 'listo'
                        }))
                    };

                    this.isLoading = false;
                    setTimeout(() => this.cdr.detectChanges());
                } else {
                    this.openDialog('Vínculo Inválido', 'Factura no encontrada o token inválido', 'error');
                    this.isLoading = false;
                }
            },
            error: (err) => {
                this.openDialog('Error de Recuperación', (err.error?.message || 'Error de conexión'), 'error');
                this.isLoading = false;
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
                    this.openDialog('Error', 'Error al cargar la orden', 'error');
                    this.isLoading = false;
                }
            },
            error: () => {
                this.openDialog('Error de Red', 'Error de conexión con el servidor', 'error');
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
        let url = `${baseUrl}/factura/consulta`;
        if (this.token) {
            url += `?token=${this.token}`;
        } else {
            url += `?id=${this.ordenId}`;
        }
        return `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(url)}`;
    }

    volver(): void {
        this.router.navigate(['/admin/billing']);
    }
}

import { environment } from '../../../environments/environment';
import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import {
    ReportesService,
    ReporteData,
    TipoReporte,
    VentaDia,
    ProductoTop,
    VentaMesero,
    MesaUtilizacion,
} from './reportes.service';

type ActiveTab = 'tabla' | 'grafico';

@Component({
    selector: 'app-reportes',
    standalone: false,
    templateUrl: './reportes.html',
    styleUrl: './reportes.scss',
})
export class Reportes implements OnInit {

    // ── Formulario ─────────────────────────────────────────────────────────────
    tipoReporte: TipoReporte = 'ventas';
    fechaInicio: string = '';
    fechaFin: string = '';

    // ── Estado UI ──────────────────────────────────────────────────────────────
    isLoading = false;
    mostrarResultados = false;
    activeTab: ActiveTab = 'tabla';
    error = '';
    successMsg = '';

    // ── Datos reporte ──────────────────────────────────────────────────────────
    datosReporte: ReporteData | null = null;

    // ── Opciones de tipo de reporte ────────────────────────────────────────────
    readonly tiposReporte: { value: TipoReporte; label: string }[] = [
        { value: 'ventas', label: 'Ventas Diarias' },
        { value: 'productos', label: 'Productos Más Vendidos' },
        { value: 'meseros', label: 'Desempeño de Meseros' },
        { value: 'mesas', label: 'Utilización de Mesas' },
        { value: 'todos', label: 'Reporte Completo' },
    ];

    constructor(
        private reportesService: ReportesService,
        private cdr: ChangeDetectorRef
    ) { }

    ngOnInit(): void {
        // Valores por defecto: últimos 7 días (mismo comportamiento que el PHP)
        const hoy = new Date();
        const hace7 = new Date();
        hace7.setDate(hoy.getDate() - 7);

        this.fechaFin = this.formatDateInput(hoy);
        this.fechaInicio = this.formatDateInput(hace7);
    }

    // ── Acciones principales ────────────────────────────────────────────────────

    previsualizar(): void {
        if (!this.validarFormulario()) return;

        this.isLoading = true;
        this.error = '';
        this.successMsg = '';

        this.reportesService
            .generarReporte(this.tipoReporte, this.fechaInicio, this.fechaFin)
            .subscribe({
                next: (data) => {
                    this.isLoading = false;
                    if (data.success) {
                        this.datosReporte = data;
                        this.mostrarResultados = true;
                        this.activeTab = 'tabla';
                        this.successMsg = 'Mostrando datos reales de la base de datos.';
                        setTimeout(() => { this.successMsg = ''; this.cdr.detectChanges(); }, 5000);
                    } else {
                        // El backend respondió pero con error — mostramos el mensaje real, NO datos aleatorios
                        this.error = `Error del servidor: ${data.message || 'No se pudieron obtener los datos.'}${data.message?.includes('cancelado') ? ' (Error en consulta SQL, contacte al administrador)' : ''}`;
                        this.mostrarResultados = false;
                    }
                    this.cdr.detectChanges();
                },
                error: (err) => {
                    this.isLoading = false;
                    this.error = 'Sin conexión con el servidor. Verifique que el backend esté ejecutándose e inténtelo de nuevo.';
                    this.mostrarResultados = false;
                    this.cdr.detectChanges();
                },
            });
    }

    generarPDF(): void {
        if (!this.validarFormulario()) return;

        const token = localStorage.getItem('jwt_token') || '';
        // Abre reporte directo en nueva pestaña (mismo comportamiento que el PHP)
        const url = `${environment.apiUrl}/api/reporte_directo.php?tipo=${this.tipoReporte}&desde=${this.fechaInicio}&hasta=${this.fechaFin}&token=${token}`;
        window.open(url, '_blank');
    }

    exportarExcel(): void {
        if (!this.validarFormulario()) return;

        this.isLoading = true;
        this.reportesService
            .generarReporte(this.tipoReporte, this.fechaInicio, this.fechaFin)
            .subscribe({
                next: (data) => {
                    this.isLoading = false;
                    if (data.success) {
                        this.descargarExcel(data);
                    } else {
                        this.error = 'No se pudieron obtener datos para el Excel.';
                    }
                    this.cdr.detectChanges();
                },
                error: () => {
                    this.isLoading = false;
                    window.open(
                        `${environment.apiUrl}/api/exportar_excel.php?tipo=${this.tipoReporte}&desde=${this.fechaInicio}&hasta=${this.fechaFin}`,
                        '_blank'
                    );
                    this.cdr.detectChanges();
                },
            });
    }

    imprimir(): void {
        window.print();
    }

    // ── Helpers de UI ──────────────────────────────────────────────────────────

    setTab(tab: ActiveTab): void {
        this.activeTab = tab;
    }

    getNombreReporte(tipo: TipoReporte): string {
        return this.tiposReporte.find(t => t.value === tipo)?.label ?? tipo;
    }

    formatearFecha(fecha: string): string {
        if (!fecha) return '';
        const [y, m, d] = fecha.split('-');
        return `${d}/${m}/${y}`;
    }

    formatearNumero(valor: number | string | undefined | null): string {
        const n = Number(valor ?? 0);
        if (isNaN(n)) return '0.00';
        return n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    getIniciales(nombre: string): string {
        return nombre
            .split(' ')
            .slice(0, 2)
            .map(n => n[0])
            .join('')
            .toUpperCase();
    }

    // ── Cálculos de totales en tabla ───────────────────────────────────────────

    // Totales KPI: usa los campos del backend si vienen; si no, los calcula desde los arrays disponibles
    get kpiTotales(): { ventas: number; ordenes: number; promedio: number } {
        if (!this.datosReporte) return { ventas: 0, ordenes: 0, promedio: 0 };

        let ventas = +(this.datosReporte.total_ventas ?? 0);
        let ordenes = +(this.datosReporte.total_ordenes ?? 0);

        // Si el backend no incluyó los totales globales, los derivamos de los arrays
        if (!ventas && !ordenes) {
            if (this.datosReporte.ventas_por_dia?.length) {
                const t = this.totalVentasDia;
                ventas = t.total;
                ordenes = t.ordenes;
            } else if (this.datosReporte.productos_top?.length) {
                ventas = this.totalProductos.total;
                ordenes = this.totalProductos.cantidad;  // unidades vendidas
            } else if (this.datosReporte.ventas_por_mesero?.length) {
                ventas = this.totalMeseros.total;
                ordenes = this.totalMeseros.ordenes;
            } else if (this.datosReporte.mesas_utilizacion?.length) {
                ventas = this.totalMesas.total;
                ordenes = this.totalMesas.ordenes;
            }
        }

        const promedio = ordenes > 0 ? ventas / ordenes : 0;
        return { ventas, ordenes, promedio };
    }

    get totalVentasDia(): { ordenes: number; total: number } {
        if (!this.datosReporte?.ventas_por_dia) return { ordenes: 0, total: 0 };
        return this.datosReporte.ventas_por_dia.reduce(
            (acc, v) => ({ ordenes: acc.ordenes + +v.num_ordenes, total: acc.total + +v.total }),
            { ordenes: 0, total: 0 }
        );
    }

    get totalProductos(): { cantidad: number; total: number } {
        if (!this.datosReporte?.productos_top) return { cantidad: 0, total: 0 };
        return this.datosReporte.productos_top.reduce(
            (acc, p) => ({ cantidad: acc.cantidad + +p.cantidad, total: acc.total + +p.total }),
            { cantidad: 0, total: 0 }
        );
    }

    get totalMeseros(): { ordenes: number; total: number } {
        if (!this.datosReporte?.ventas_por_mesero) return { ordenes: 0, total: 0 };
        return this.datosReporte.ventas_por_mesero.reduce(
            (acc, m) => ({ ordenes: acc.ordenes + +m.num_ordenes, total: acc.total + +m.total }),
            { ordenes: 0, total: 0 }
        );
    }

    get totalMesas(): { ordenes: number; total: number } {
        if (!this.datosReporte?.mesas_utilizacion) return { ordenes: 0, total: 0 };
        return this.datosReporte.mesas_utilizacion.reduce(
            (acc, m) => ({
                ordenes: acc.ordenes + +(m.num_ordenes ?? m.usos ?? 0),
                total: acc.total + +(m.total ?? 0)
            }),
            { ordenes: 0, total: 0 }
        );
    }

    promedioMesero(mesero: VentaMesero): number {
        return mesero.num_ordenes > 0 ? +mesero.total / +mesero.num_ordenes : 0;
    }

    porcentajeMesero(mesero: VentaMesero): number {
        const total = this.totalMeseros.total;
        return total > 0 ? (+mesero.total / total) * 100 : 0;
    }

    maxProductoCantidad(): number {
        if (!this.datosReporte?.productos_top?.length) return 1;
        return Math.max(...this.datosReporte.productos_top.map(p => +p.cantidad));
    }

    getBarHeight(venta: VentaDia): string {
        if (!this.datosReporte?.ventas_por_dia?.length) return '0%';
        const max = Math.max(...this.datosReporte.ventas_por_dia.map(v => +v.total));
        return max > 0 ? `${(+venta.total / max) * 100}%` : '0%';
    }

    // ── Validación ─────────────────────────────────────────────────────────────

    private validarFormulario(): boolean {
        if (!this.fechaInicio || !this.fechaFin) {
            this.error = 'Por favor, seleccione un rango de fechas válido.';
            return false;
        }
        if (new Date(this.fechaInicio) > new Date(this.fechaFin)) {
            this.error = 'La fecha de inicio no puede ser posterior a la fecha de fin.';
            return false;
        }
        this.error = '';
        return true;
    }

    // (Datos de ejemplo eliminados — toda la data viene del backend)

    // ── Excel ──────────────────────────────────────────────────────────────────

    private descargarExcel(data: ReporteData): void {
        const fechaGen = new Date().toLocaleString('es-MX');

        let html = `
      <!DOCTYPE html><html><head>
      <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
      <title>Reporte ${this.getNombreReporte(this.tipoReporte)}</title>
      </head><body>
      <h1>${this.getNombreReporte(this.tipoReporte)}</h1>
      <p>Período: ${this.formatearFecha(data.fecha_desde)} al ${this.formatearFecha(data.fecha_hasta)}</p>
      <p>Total Ventas: $${this.formatearNumero(data.total_ventas)}</p>
      <p>Total Órdenes: ${data.total_ordenes}</p>
    `;

        if (this.tipoReporte === 'ventas' || this.tipoReporte === 'todos') {
            html += `<h2>Ventas por Día</h2><table border="1">
        <thead><tr><th>Fecha</th><th>Órdenes</th><th>Total</th></tr></thead><tbody>`;
            data.ventas_por_dia.forEach(v => {
                html += `<tr><td>${this.formatearFecha(v.fecha)}</td><td>${v.num_ordenes}</td><td>$${this.formatearNumero(v.total)}</td></tr>`;
            });
            html += `</tbody></table>`;
        }

        if (this.tipoReporte === 'productos' || this.tipoReporte === 'todos') {
            html += `<h2>Productos Más Vendidos</h2><table border="1">
        <thead><tr><th>Producto</th><th>Cantidad</th><th>Precio</th><th>Total</th></tr></thead><tbody>`;
            data.productos_top.forEach(p => {
                html += `<tr><td>${p.nombre}</td><td>${p.cantidad}</td><td>$${this.formatearNumero(p.precio)}</td><td>$${this.formatearNumero(p.total)}</td></tr>`;
            });
            html += `</tbody></table>`;
        }

        if (this.tipoReporte === 'meseros' || this.tipoReporte === 'todos') {
            html += `<h2>Desempeño de Meseros</h2><table border="1">
        <thead><tr><th>Mesero</th><th>Órdenes</th><th>Total</th><th>Promedio</th></tr></thead><tbody>`;
            data.ventas_por_mesero.forEach(m => {
                html += `<tr><td>${m.mesero || m.nombre}</td><td>${m.num_ordenes}</td><td>$${this.formatearNumero(m.total)}</td><td>$${this.formatearNumero(this.promedioMesero(m))}</td></tr>`;
            });
            html += `</tbody></table>`;
        }

        if (this.tipoReporte === 'mesas' || this.tipoReporte === 'todos') {
            html += `<h2>Utilización de Mesas</h2><table border="1">
        <thead><tr><th>Mesa</th><th>Órdenes</th><th>Tiempo Prom. (min)</th><th>Total</th></tr></thead><tbody>`;
            data.mesas_utilizacion.forEach(m => {
                html += `<tr><td>Mesa ${m.mesa ?? m.numero}</td><td>${m.num_ordenes ?? m.usos}</td><td>${m.tiempo_promedio}</td><td>$${this.formatearNumero(m.total ?? 0)}</td></tr>`;
            });
            html += `</tbody></table>`;
        }

        html += `<p>Generado el ${fechaGen}</p></body></html>`;

        const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
        const urlBlob = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = urlBlob;
        a.download = `Reporte_${this.tipoReporte}_${this.fechaInicio}_al_${this.fechaFin}.xls`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(urlBlob);
        this.isLoading = false;
    }

    // ── Utils ──────────────────────────────────────────────────────────────────

    private formatDateInput(date: Date): string {
        return date.toLocaleDateString('en-CA');
    }
}

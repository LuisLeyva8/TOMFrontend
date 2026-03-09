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

    // Expose Math to template
    readonly Math = Math;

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

    /** Non-null accessor for template expressions that follow an ngIf guard */
    get reporte(): ReporteData { return this.datosReporte!; }

    // ── Opciones de tipo de reporte ────────────────────────────────────────────
    readonly tiposReporte: { value: TipoReporte; label: string }[] = [
        { value: 'ventas', label: 'Ventas Diarias' },
        { value: 'productos', label: 'Productos Más Vendidos' },
        { value: 'meseros', label: 'Desempeño de Meseros' },
        { value: 'mesas', label: 'Utilización de Mesas' },
        { value: 'mermas', label: 'Mermas (Inventario)' },
        { value: 'cogs', label: 'Costo de Ventas (COGS)' },
        { value: 'stock_critico', label: 'Stock Crítico' },
        { value: 'cancelaciones', label: 'Cancelaciones y Cortesías' },
        { value: 'arqueo_caja', label: 'Arqueo de Caja' },
        { value: 'matriz_bc', label: 'Ingeniería de Menú (BC)' },
        { value: 'ticket_promedio', label: 'Ticket Promedio' },
        { value: 'mapa_calor', label: 'Mapa de Calor' },
        { value: 'consumo_interno', label: 'Consumo Interno' },
        { value: 'todos', label: 'Reporte Completo' },
    ];

    constructor(
        private reportesService: ReportesService,
        private cdr: ChangeDetectorRef
    ) { }

    ngOnInit(): void {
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
                        this.datosReporte = this.normalizarReporte(data);
                        this.mostrarResultados = true;
                        this.activeTab = 'tabla';
                        this.successMsg = 'Mostrando datos reales de la base de datos.';
                        setTimeout(() => { this.successMsg = ''; this.cdr.detectChanges(); }, 5000);
                    } else {
                        this.error = `Error del servidor: ${data.message || 'No se pudieron obtener los datos.'}`;
                        this.mostrarResultados = false;
                    }
                    this.cdr.detectChanges();
                },
                error: () => {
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
                    window.open(`${environment.apiUrl}/api/exportar_excel.php?tipo=${this.tipoReporte}&desde=${this.fechaInicio}&hasta=${this.fechaFin}`, '_blank');
                    this.cdr.detectChanges();
                },
            });
    }

    imprimir(): void { window.print(); }

    // ── Helpers de UI ──────────────────────────────────────────────────────────

    setTab(tab: ActiveTab): void { this.activeTab = tab; }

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
        return nombre.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase();
    }

    // ── Cálculos de totales ────────────────────────────────────────────────────

    get kpiTotales(): { ventas: number; ordenes: number; promedio: number } {
        if (!this.datosReporte) return { ventas: 0, ordenes: 0, promedio: 0 };
        let ventas = +(this.datosReporte.total_ventas ?? 0);
        let ordenes = +(this.datosReporte.total_ordenes ?? 0);
        if (!ventas && !ordenes) {
            if (this.datosReporte.ventas_por_dia?.length) { const t = this.totalVentasDia; ventas = t.total; ordenes = t.ordenes; }
            else if (this.datosReporte.productos_top?.length) { ventas = this.totalProductos.total; ordenes = this.totalProductos.cantidad; }
            else if (this.datosReporte.ventas_por_mesero?.length) { ventas = this.totalMeseros.total; ordenes = this.totalMeseros.ordenes; }
            else if (this.datosReporte.mesas_utilizacion?.length) { ventas = this.totalMesas.total; ordenes = this.totalMesas.ordenes; }
        }
        const promedio = ordenes > 0 ? ventas / ordenes : 0;
        return { ventas, ordenes, promedio };
    }

    get totalVentasDia(): { ordenes: number; total: number } {
        if (!this.datosReporte?.ventas_por_dia) return { ordenes: 0, total: 0 };
        return this.datosReporte.ventas_por_dia.reduce((acc, v) => ({ ordenes: acc.ordenes + +v.num_ordenes, total: acc.total + +v.total }), { ordenes: 0, total: 0 });
    }

    get totalProductos(): { cantidad: number; total: number } {
        if (!this.datosReporte?.productos_top) return { cantidad: 0, total: 0 };
        return this.datosReporte.productos_top.reduce((acc, p) => ({ cantidad: acc.cantidad + +p.cantidad, total: acc.total + +p.total }), { cantidad: 0, total: 0 });
    }

    get totalMeseros(): { ordenes: number; total: number } {
        if (!this.datosReporte?.ventas_por_mesero) return { ordenes: 0, total: 0 };
        return this.datosReporte.ventas_por_mesero.reduce((acc, m) => ({ ordenes: acc.ordenes + +m.num_ordenes, total: acc.total + +m.total }), { ordenes: 0, total: 0 });
    }

    get totalMesas(): { ordenes: number; total: number } {
        if (!this.datosReporte?.mesas_utilizacion) return { ordenes: 0, total: 0 };
        return this.datosReporte.mesas_utilizacion.reduce((acc, m) => ({ ordenes: acc.ordenes + +(m.num_ordenes ?? m.usos ?? 0), total: acc.total + +(m.total ?? 0) }), { ordenes: 0, total: 0 });
    }

    promedioMesero(mesero: VentaMesero): number { return mesero.num_ordenes > 0 ? +mesero.total / +mesero.num_ordenes : 0; }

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

    // ── HELPERS PARA GRÁFICOS SVG ──────────────────────────────────────────────

    /**
     * Normaliza la respuesta del backend rellenando campos faltantes con valores vacíos seguros.
     * Necesario porque cada tipo de reporte sólo devuelve sus propios campos.
     */
    private normalizarReporte(data: ReporteData): ReporteData {
        return {
            ...data,
            ventas_por_dia:      data.ventas_por_dia      ?? [],
            productos_top:       data.productos_top       ?? [],
            ventas_por_mesero:   data.ventas_por_mesero   ?? [],
            mesas_utilizacion:   data.mesas_utilizacion   ?? [],
            mermas_data:         data.mermas_data         ?? [],
            total_perdido_mermas: data.total_perdido_mermas ?? 0,
            stock_critico:       data.stock_critico       ?? [],
            cancelaciones:       data.cancelaciones       ?? [],
            cortesias:           data.cortesias           ?? [],
            arqueos_caja:        data.arqueos_caja        ?? [],
            matriz_bc:           data.matriz_bc           ?? [],
            mapa_calor:          data.mapa_calor          ?? [],
            total_ventas:        data.total_ventas        ?? 0,
            total_ordenes:       data.total_ordenes       ?? 0,
        };
    }

    /** Reducer para acumular porcentajes en donut charts (usado en stroke-dashoffset inline) */
    readonly reducePct = (acc: number, seg: any) => acc + (seg.pct ?? 0);

    /** Calcula el stroke-dashoffset para un segmento i de un donut SVG dado el array de segmentos */
    donutOffset(segments: { pct: number }[], index: number): number {
        const accumulated = segments.slice(0, index).reduce((a, s) => a + s.pct, 0);
        return -(accumulated * 4.398 - 110);
    }

    /** Retorna el máximo de un array de objetos para un campo dado */
    maxValor(arr: any[] | undefined, campo: string): number {
        if (!arr?.length) return 1;
        const mx = Math.max(...arr.map(i => +(i[campo] ?? 0)));
        return mx > 0 ? mx : 1;
    }

    /** Porcentaje 0-100 de value respecto a max */
    pct(value: number, max: number): number {
        return max > 0 ? Math.min(100, (value / max) * 100) : 0;
    }

    /** Color de intensidad para heatmap (blanco → naranja → rojo) */
    heatColor(value: number, max: number): string {
        const ratio = max > 0 ? value / max : 0;
        if (ratio === 0) return '#f1f5f9';
        if (ratio < 0.25) return '#fed7aa';
        if (ratio < 0.5) return '#fb923c';
        if (ratio < 0.75) return '#ea580c';
        return '#c2410c';
    }

    /** Colores para categorías BC */
    bcColor(cat: string): string {
        const map: Record<string, string> = { 'Estrella': '#f97316', 'Caballo': '#3b82f6', 'Puzzle': '#8b5cf6', 'Perro': '#94a3b8' };
        return map[cat] ?? '#94a3b8';
    }

    bcIcon(cat: string): string {
        const map: Record<string, string> = { 'Estrella': '⭐', 'Caballo': '🐴', 'Puzzle': '🧩', 'Perro': '🐕' };
        return map[cat] ?? '•';
    }

    /** Agrupa las mermas por motivo */
    get mermasPorMotivo(): { motivo: string; total: number; pct: number }[] {
        const m = this.datosReporte?.mermas_data;
        if (!m?.length) return [];
        const map: Record<string, number> = {};
        m.forEach(x => { const k = x.motivo || 'Sin motivo'; map[k] = (map[k] || 0) + +(x.costo_perdido ?? 0); });
        const total = Object.values(map).reduce((a, b) => a + b, 0);
        return Object.entries(map).map(([motivo, val]) => ({ motivo, total: val, pct: total > 0 ? (val / total) * 100 : 0 })).sort((a, b) => b.total - a.total);
    }

    /** Agrupa cortesías/cancelaciones por motivo */
    get cancelacionesPorMotivo(): { motivo: string; cantidad: number; pct: number }[] {
        const c = this.datosReporte?.cancelaciones;
        if (!c?.length) return [];
        const map: Record<string, number> = {};
        c.forEach((x: any) => { const k = x.motivo || 'Sin motivo'; map[k] = (map[k] || 0) + +(x.cantidad ?? 1); });
        const total = Object.values(map).reduce((a, b) => a + b, 0);
        return Object.entries(map).map(([motivo, cantidad]) => ({ motivo, cantidad, pct: total > 0 ? (cantidad / total) * 100 : 0 })).sort((a, b) => b.cantidad - a.cantidad);
    }

    /** Agrupa consumo interno por usuario */
    get consumoPorUsuario(): { usuario: string; total: number; pct: number }[] {
        const d = this.datosReporte?.consumo_interno?.detalle;
        if (!d?.length) return [];
        const map: Record<string, number> = {};
        d.forEach((x: any) => { const k = x.asignado_a || 'Desconocido'; map[k] = (map[k] || 0) + +(x.total ?? 0); });
        const total = Object.values(map).reduce((a, b) => a + b, 0);
        return Object.entries(map).map(([usuario, t]) => ({ usuario, total: t, pct: total > 0 ? (t / total) * 100 : 0 })).sort((a, b) => b.total - a.total);
    }

    /** SVG Area Chart path para ventas diarias: devuelve el path de área y el de línea */
    getAreaPath(data: VentaDia[], width: number, height: number): { area: string; line: string } {
        if (!data?.length) return { area: '', line: '' };
        const max = Math.max(...data.map(v => +v.total));
        if (max === 0) return { area: '', line: '' };
        const pad = 40;
        const w = width - pad * 2;
        const h = height - pad;
        const points = data.map((v, i) => ({
            x: pad + (i / (data.length - 1 || 1)) * w,
            y: pad / 2 + (1 - +v.total / max) * h
        }));
        const lineD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
        const areaD = lineD + ` L${points[points.length - 1].x},${pad / 2 + h} L${pad},${pad / 2 + h} Z`;
        return { area: areaD, line: lineD };
    }

    /** Width percentage for waterfall COGS segments */
    get cogsWaterfall(): { label: string; value: number; color: string; type: 'base' | 'add' | 'subtract' | 'result'; widthPct: number }[] {
        const cogs = this.datosReporte?.cogs;
        if (!cogs) return [];
        const max = Math.max(cogs.inventario_inicial + cogs.compras, cogs.inventario_final, cogs.costo_ventas);
        const safe = max > 0 ? max : 1;
        return [
            { label: 'Inv. Inicial', value: cogs.inventario_inicial, color: '#3b82f6', type: 'base', widthPct: (cogs.inventario_inicial / safe) * 100 },
            { label: '+ Compras', value: cogs.compras, color: '#22c55e', type: 'add', widthPct: (cogs.compras / safe) * 100 },
            { label: '- Inv. Final', value: cogs.inventario_final, color: '#f97316', type: 'subtract', widthPct: (cogs.inventario_final / safe) * 100 },
            { label: 'COGS', value: cogs.costo_ventas, color: '#ef4444', type: 'result', widthPct: (cogs.costo_ventas / safe) * 100 },
        ];
    }

    /** Colores rotativos para charts */
    chartColor(index: number): string {
        const colors = ['#f97316', '#3b82f6', '#22c55e', '#8b5cf6', '#ef4444', '#06b6d4', '#fbbf24', '#ec4899', '#14b8a6', '#6366f1'];
        return colors[index % colors.length];
    }

    // ── Scatter Plot BC: coordenadas 0-100 normalizadas ─────────────────────────
    bcScatterX(item: any, maxVentas: number): number {
        return maxVentas > 0 ? Math.min(95, (item.cantidad / maxVentas) * 90 + 5) : 5;
    }
    bcScatterY(item: any, maxMargen: number): number {
        // Y invertido (SVG): alto arriba = alto valor
        return maxMargen > 0 ? Math.max(5, 95 - (item.rentabilidad_total / maxMargen) * 90) : 95;
    }

    // ── Validación ─────────────────────────────────────────────────────────────

    private validarFormulario(): boolean {
        if (!this.fechaInicio || !this.fechaFin) { this.error = 'Por favor, seleccione un rango de fechas válido.'; return false; }
        if (new Date(this.fechaInicio) > new Date(this.fechaFin)) { this.error = 'La fecha de inicio no puede ser posterior a la fecha de fin.'; return false; }
        this.error = '';
        return true;
    }

    // ── Excel ──────────────────────────────────────────────────────────────────

    private descargarExcel(data: ReporteData): void {
        const fechaGen = new Date().toLocaleString('es-MX');
        let html = `<!DOCTYPE html><html><head><meta http-equiv="Content-Type" content="text/html; charset=UTF-8"><title>Reporte ${this.getNombreReporte(this.tipoReporte)}</title></head><body>
      <h1>${this.getNombreReporte(this.tipoReporte)}</h1>
      <p>Período: ${this.formatearFecha(data.fecha_desde)} al ${this.formatearFecha(data.fecha_hasta)}</p>
      <p>Total Ventas: $${this.formatearNumero(data.total_ventas)}</p>
      <p>Total Órdenes: ${data.total_ordenes}</p>`;

        if (this.tipoReporte === 'ventas' || this.tipoReporte === 'todos') {
            html += `<h2>Ventas por Día</h2><table border="1"><thead><tr><th>Fecha</th><th>Órdenes</th><th>Total</th></tr></thead><tbody>`;
            data.ventas_por_dia.forEach(v => { html += `<tr><td>${this.formatearFecha(v.fecha)}</td><td>${v.num_ordenes}</td><td>$${this.formatearNumero(v.total)}</td></tr>`; });
            html += `</tbody></table>`;
        }
        if (this.tipoReporte === 'productos' || this.tipoReporte === 'todos') {
            html += `<h2>Productos Más Vendidos</h2><table border="1"><thead><tr><th>Producto</th><th>Cantidad</th><th>Precio</th><th>Total</th></tr></thead><tbody>`;
            data.productos_top.forEach(p => { html += `<tr><td>${p.nombre}</td><td>${p.cantidad}</td><td>$${this.formatearNumero(p.precio)}</td><td>$${this.formatearNumero(p.total)}</td></tr>`; });
            html += `</tbody></table>`;
        }
        if (this.tipoReporte === 'meseros' || this.tipoReporte === 'todos') {
            html += `<h2>Desempeño de Meseros</h2><table border="1"><thead><tr><th>Mesero</th><th>Órdenes</th><th>Total</th><th>Promedio</th></tr></thead><tbody>`;
            data.ventas_por_mesero.forEach(m => { html += `<tr><td>${m.mesero || m.nombre}</td><td>${m.num_ordenes}</td><td>$${this.formatearNumero(m.total)}</td><td>$${this.formatearNumero(this.promedioMesero(m))}</td></tr>`; });
            html += `</tbody></table>`;
        }
        if (this.tipoReporte === 'mesas' || this.tipoReporte === 'todos') {
            html += `<h2>Utilización de Mesas</h2><table border="1"><thead><tr><th>Mesa</th><th>Órdenes</th><th>Tiempo Prom. (min)</th><th>Total</th></tr></thead><tbody>`;
            data.mesas_utilizacion.forEach(m => { html += `<tr><td>Mesa ${m.mesa ?? m.numero}</td><td>${m.num_ordenes ?? m.usos}</td><td>${m.tiempo_promedio}</td><td>$${this.formatearNumero(m.total ?? 0)}</td></tr>`; });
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

    private formatDateInput(date: Date): string { return date.toLocaleDateString('en-CA'); }
}

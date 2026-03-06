import { environment } from '../../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

// ─── Interfaces ──────────────────────────────────────────────────────────────

export interface VentaDia {
    fecha: string;
    num_ordenes: number;
    total: number;
}

export interface ProductoTop {
    id: number;
    nombre: string;
    cantidad: number;
    precio: number;
    total: number;
}

export interface VentaMesero {
    mesero_id: number;
    mesero: string;
    nombre?: string;
    num_ordenes: number;
    total: number;
}

export interface MesaUtilizacion {
    mesa?: number | string;
    numero?: number | string;
    num_ordenes?: number;
    usos?: number;
    tiempo_promedio: number;
    total?: number;
}

export interface ReporteData {
    success: boolean;
    message?: string;
    fecha_desde: string;
    fecha_hasta: string;
    total_ventas: number;
    total_ordenes: number;
    ventas_por_dia: VentaDia[];
    productos_top: ProductoTop[];
    ventas_por_mesero: VentaMesero[];
    mesas_utilizacion: MesaUtilizacion[];
}

export type TipoReporte = 'ventas' | 'productos' | 'meseros' | 'mesas' | 'todos';

// ─── Service ─────────────────────────────────────────────────────────────────

@Injectable({
    providedIn: 'root'
})
export class ReportesService {

    private readonly apiUrl = environment.apiUrl + '/api/generar_reporte.php';

    constructor(private http: HttpClient) { }

    /**
     * Genera y obtiene los datos del reporte desde el backend.
     * Equivale a la llamada fetch('../api/generar_reporte.php') del PHP original.
     */
    generarReporte(tipo: TipoReporte, desde: string, hasta: string): Observable<ReporteData> {
        const params = new HttpParams()
            .set('tipo', tipo)
            .set('desde', desde)
            .set('hasta', hasta);

        return this.http.get<ReporteData>(this.apiUrl, { params, withCredentials: true });
    }
}

import { environment } from '../../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface DashboardStats {
    error: boolean;
    message?: string;
    ordenes_pendientes: any[];
    ordenes_recientes: any[];
    mesas: {
        total_mesas: number;
        mesas_ocupadas: number;
        porcentaje_ocupacion: number;
        mesas: any[];
    };
    meseros: any[];
    ventas: {
        total_ventas: number;
        total_ordenes: number;
        ventas_ultima_hora: number;
        ventas_preservadas: number;
        num_eliminaciones: number;
        total_efectivo?: number;
        total_tarjeta?: number;
        total_transferencia?: number;
        total_vales?: number;
    };
    ventas_por_categoria: any[];
    productos_populares: any[];
    timestamp: string;
}

export interface RendimientoStats {
    error: boolean;
    data: {
        periodo: {
            inicio: string;
            fin: string;
        };
        ventas_meseros: any[];
        tiempo_cocina_promedio: number;
        actividad_cajeros: any[];
        tiempo_trabajado: {
            id: number;
            nombre: string;
            categoria_id: number;
            minutos_trabajados: number;
            horas_trabajadas: number;
            num_sesiones: number;
        }[];
        entrega_meseros: {
            id: number;
            nombre: string;
            promedio_entrega_minutos: number;
            items_entregados: number;
        }[];
        preparacion_cocina: {
            promedio_preparacion_minutos: number;
            items_preparados: number;
        };
    };
}

@Injectable({
    providedIn: 'root'
})
export class DashboardService {
    private apiUrl = environment.apiUrl + '/api/dashboard/stats';

    constructor(private http: HttpClient) { }

    getStats(filtro: string = 'today'): Observable<DashboardStats> {
        return this.http.get<DashboardStats>(`${this.apiUrl}?filtro=${filtro}`, { withCredentials: true });
    }

    getRendimiento(fechaInicio?: string, fechaFin?: string): Observable<RendimientoStats> {
        let params = new HttpParams();
        if (fechaInicio) params = params.set('fecha_inicio', fechaInicio);
        if (fechaFin) params = params.set('fecha_fin', fechaFin);

        return this.http.get<RendimientoStats>(`${environment.apiUrl}/api/rendimiento`, { params, withCredentials: true });
    }
}

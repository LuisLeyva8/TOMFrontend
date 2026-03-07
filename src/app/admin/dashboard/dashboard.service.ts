import { environment } from '../../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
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
    };
    ventas_por_categoria: any[];
    productos_populares: any[];
    timestamp: string;
}

@Injectable({
    providedIn: 'root'
})
export class DashboardService {
    private apiUrl = environment.apiUrl + '/api/get_dashboard_stats.php';

    constructor(private http: HttpClient) { }

    getStats(filtro: string = 'today'): Observable<DashboardStats> {
        return this.http.get<DashboardStats>(`${this.apiUrl}?filtro=${filtro}`, { withCredentials: true });
    }
}

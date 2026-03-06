import { environment } from '../../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Orden {
    id: number;
    mesa: string;
    fecha: string;
    fecha_formateada: string;
    estado: string;
    nombre_mesero: string;
    items_count: number;
    total: number;
}

export interface OrdenesResponse {
    error: boolean;
    message?: string;
    ordenes: Orden[];
    filtros: {
        mesas: string[];
        fechas: string[];
        meseros: { id: string, nombre: string }[];
    }
}

@Injectable({
    providedIn: 'root'
})
export class OrdersService {
    private apiUrl = environment.apiUrl + '/api/get_ordenes.php';

    constructor(private http: HttpClient) { }

    getOrders(filters?: { fecha?: string, mesa?: string, estado?: string, mesero_id?: string, limit?: number, offset?: number }): Observable<OrdenesResponse> {
        let params = new HttpParams();
        if (filters) {
            if (filters.fecha) params = params.set('fecha', filters.fecha);
            if (filters.mesa) params = params.set('mesa', filters.mesa);
            if (filters.estado) params = params.set('estado', filters.estado);
            if (filters.mesero_id) params = params.set('mesero_id', filters.mesero_id);
            if (filters.limit) params = params.set('limit', filters.limit.toString());
            if (filters.offset !== undefined) params = params.set('offset', filters.offset.toString());
        }

        return this.http.get<OrdenesResponse>(this.apiUrl, { params, withCredentials: true });
    }
}

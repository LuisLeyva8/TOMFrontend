import { environment } from '../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

// ─── Interfaces ───────────────────────────────────────────────
export interface OrdenCajero {
    orden_id: number;
    mesa: string;
    fecha: string;
    mesero_usuario: string;
    total: number;
    metodo_pago: string;
    estado: string;
}

export interface OrdenCancelada {
    orden_id: number;
    mesa: string;
    fecha: string;
    mesero_usuario: string;
    motivo_cancelacion: string;
    comentarios_cancelacion: string;
    total: number;
}

export interface CorteCajero {
    id: number;
    tipo: string;
    hora_corte: string;
    usuario: string;
    monto_total: number;
    ordenes: number;
    detalles: string[];
}

export interface CajeroDataResponse {
    error: boolean;
    message?: string;
    ordenes: OrdenCajero[];
    ordenes_canceladas: OrdenCancelada[];
    cortes: CorteCajero[];
    fechas: string[];
    meseros: { id: string; usuario: string }[];
    es_admin: boolean;
}

export interface AbrirCajaResponse {
    error: boolean;
    monto_inicial: number;
    caja_apertura: string;
    caja_orden_inicio: number;
}

export interface CorteResponse {
    error: boolean;
    tipo: string;
    corte_id: number;
    lineas: string[];
    total_ordenes: number;
    monto_total: number;
    totales_pago: { efectivo: number; tarjeta: number; otro: number };
    canceladas: number;
    total_canceladas: number;
    fecha_hora_corte: string;
    cerrar_sesion: boolean;
}

export interface CorteDetalleResponse {
    error: boolean;
    id: number;
    tipo: string;
    fecha_corte: string;
    hora_corte: string;
    usuario: string;
    monto_total: number;
    ordenes: number;
    detalles: string[];
}

// ─── Service ──────────────────────────────────────────────────
@Injectable({
    providedIn: 'root'
})
export class CajeroService {
    private apiUrl = environment.apiUrl + '/api/cajero.php';

    constructor(private http: HttpClient) { }

    getData(filters?: {
        fecha?: string;
        mesa?: string;
        mesero_id?: string;
        orden_id?: number;
    }): Observable<CajeroDataResponse> {
        let params = new HttpParams().set('action', 'get_data');
        if (filters) {
            if (filters.fecha) params = params.set('fecha', filters.fecha);
            if (filters.mesa) params = params.set('mesa', filters.mesa);
            if (filters.mesero_id) params = params.set('mesero_id', filters.mesero_id);
            if (filters.orden_id) params = params.set('orden_id', filters.orden_id.toString());
        }
        return this.http.get<CajeroDataResponse>(this.apiUrl, { params, withCredentials: true });
    }

    abrirCaja(monto_inicial: number): Observable<AbrirCajaResponse> {
        const params = new HttpParams().set('action', 'abrir_caja');
        return this.http.post<AbrirCajaResponse>(
            this.apiUrl,
            { monto_inicial },
            { params, withCredentials: true }
        );
    }

    generarCorte(tipo: 'x' | 'z' | 'total', fecha: string, orden_inicio: number): Observable<CorteResponse> {
        const params = new HttpParams().set('action', 'generar_corte');
        return this.http.post<CorteResponse>(
            this.apiUrl,
            { tipo, fecha, orden_inicio },
            { params, withCredentials: true }
        );
    }

    getCorteDetalle(id_corte: number): Observable<CorteDetalleResponse> {
        const params = new HttpParams()
            .set('action', 'get_corte_detalle')
            .set('id_corte', id_corte.toString());
        return this.http.get<CorteDetalleResponse>(this.apiUrl, { params, withCredentials: true });
    }

    getFacturacion(orden_id: number): Observable<any> {
        return this.http.get(`${environment.apiUrl}/api/obtener_facturacion.php?orden_id=${orden_id}`, { withCredentials: true });
    }

    guardarFacturacion(data: string): Observable<any> {
        const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
        return this.http.post(`${environment.apiUrl}/api/guardar_facturacion.php`, data, { headers, withCredentials: true });
    }
}

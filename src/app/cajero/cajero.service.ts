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
    totales_pago?: { efectivo: number; tarjeta: number; transferencia: number; otro: number };
    ventas_brutas?: number;
    total_descuentos?: number;
    total_propinas?: number;
}

export interface CajeroDataResponse {
    error: boolean;
    message?: string;
    ordenes: OrdenCajero[];
    ordenes_canceladas: OrdenCancelada[];
    cortes: CorteCajero[];
    fechas: string[];
    meseros: { id: string; usuario: string }[];
    total_ordenes: number;
    total_canceladas: number;
    total_cortes: number;
    es_admin: boolean;
    totales?: {
        ventas: number;
        efectivo: number;
        tarjeta: number;
        otros: number;
    };
}

export interface AbrirCajaResponse {
    error: boolean;
    monto_inicial: number;
    caja_apertura: string;
    caja_orden_inicio: number;
}

export interface CorteResponse {
    error: boolean;
    code?: string;             // 'MESAS_ABIERTAS' cuando hay tablas activas
    message?: string;
    tipo: string;
    corte_id: number;
    usuario: string;
    lineas: string[];
    total_ordenes: number;
    monto_total: number;
    ventas_brutas: number;
    total_descuentos: number;
    total_propinas: number;
    totales_pago: { efectivo: number; tarjeta: number; transferencia: number; otro: number };
    canceladas: number;
    total_canceladas: number;
    monto_inicial: number;
    fecha_hora_corte: string;
    cerrar_sesion: boolean;
    mesas_abiertas?: { orden_id: number; mesa: string; estado: string }[];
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
    totales_pago?: { efectivo: number; tarjeta: number; transferencia: number; otro: number };
    ventas_brutas?: number;
    total_descuentos?: number;
    total_propinas?: number;
    monto_inicial?: number;
}

// ─── Service ──────────────────────────────────────────────────
@Injectable({
    providedIn: 'root'
})
export class CajeroService {
    private apiBase = environment.apiUrl + '/api';
    private cajaUrl = this.apiBase + '/caja';

    constructor(private http: HttpClient) { }

    getData(filters?: {
        fecha?: string;
        mesa?: string;
        mesero_id?: string;
        orden_id?: number;
        limit?: number;
        page?: number;
        limit_cancel?: number;
        page_cancel?: number;
        limit_cortes?: number;
        page_cortes?: number;
    }): Observable<CajeroDataResponse> {
        let params = new HttpParams();
        if (filters) {
            if (filters.fecha) params = params.set('fecha', filters.fecha);
            if (filters.mesa) params = params.set('mesa', filters.mesa);
            if (filters.mesero_id) params = params.set('mesero_id', filters.mesero_id);
            if (filters.orden_id) params = params.set('orden_id', filters.orden_id.toString());
            if (filters.limit) params = params.set('limit', filters.limit.toString());
            if (filters.page) params = params.set('page', filters.page.toString());
            if (filters.limit_cancel) params = params.set('limit_cancel', filters.limit_cancel.toString());
            if (filters.page_cancel) params = params.set('page_cancel', filters.page_cancel.toString());
            if (filters.limit_cortes) params = params.set('limit_cortes', filters.limit_cortes.toString());
            if (filters.page_cortes) params = params.set('page_cortes', filters.page_cortes.toString());
        }
        return this.http.get<CajeroDataResponse>(this.cajaUrl, { params, withCredentials: true });
    }

    abrirCaja(monto_inicial: number): Observable<AbrirCajaResponse> {
        return this.http.post<AbrirCajaResponse>(
            `${this.cajaUrl}/abrir`,
            { monto_inicial },
            { withCredentials: true }
        );
    }

    generarCorte(
        tipo: 'x' | 'z' | 'total',
        fecha: string,
        orden_inicio: number,
        forzar_cierre: boolean = false
    ): Observable<CorteResponse> {
        return this.http.post<CorteResponse>(
            `${this.cajaUrl}/corte`,
            { tipo, fecha, orden_inicio, forzar_cierre },
            { withCredentials: true }
        );
    }

    getCorteDetalle(id_corte: number): Observable<CorteDetalleResponse> {
        return this.http.get<CorteDetalleResponse>(`${this.cajaUrl}/corte/${id_corte}`, { withCredentials: true });
    }

    // ── Precuenta (Cajero) ───────────────────────────────────
    generarPrecuenta(ordenId: number): Observable<any> {
        return this.http.post<any>(`${this.apiBase}/ordenes/${ordenId}/generar-precuenta`, {}, { withCredentials: true });
    }

    // ── Descuentos (Cajero) ──────────────────────────────────
    aplicarDescuento(ordenId: number, tipo: 'porcentaje' | 'monto', valor: number, motivo?: string): Observable<{
        error: boolean; message: string; subtotal?: number; descuento?: number; total?: number;
    }> {
        return this.http.post<any>(`${this.apiBase}/ordenes/${ordenId}/aplicar-descuento`,
            { tipo, valor, motivo }, { withCredentials: true });
    }

    quitarDescuento(ordenId: number): Observable<{ error: boolean; message: string; total?: number }> {
        return this.http.post<any>(`${this.apiBase}/ordenes/${ordenId}/quitar-descuento`, {}, { withCredentials: true });
    }

    getDescuentos(ordenId: number): Observable<{ error: boolean; descuentos: any[] }> {
        return this.http.get<any>(`${this.apiBase}/ordenes/${ordenId}/descuentos`, { withCredentials: true });
    }

    getFacturacion(orden_id: number, includeHistory: boolean = false): Observable<any> {
        return this.http.get<any>(`${this.cajaUrl}/facturacion`, {
            params: new HttpParams()
                .set('orden_id', orden_id.toString())
                .set('include_history', includeHistory ? 'true' : 'false'),
            withCredentials: true
        });
    }

    getFacturacionByToken(token: string): Observable<any> {
        return this.http.get<any>(`${this.cajaUrl}/facturacion`, {
            params: new HttpParams().set('token', token),
            withCredentials: true
        });
    }

    toggleQR(factura_id: number, enabled: boolean): Observable<any> {
        return this.http.post(`${this.cajaUrl}/toggle-qr`, { factura_id, enabled }, { withCredentials: true });
    }

    revalidarAdmin(credentials: any): Observable<any> {
        return this.http.post(`${this.cajaUrl}/revalidar-admin`, credentials, { withCredentials: true });
    }

    guardarFacturacion(data: string): Observable<any> {
        const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
        return this.http.post(`${this.cajaUrl}/facturacion`, data, { headers, withCredentials: true });
    }
}

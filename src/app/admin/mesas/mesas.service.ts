import { environment } from '../../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Mesa {
    id: number;
    numero: number;
    capacidad: number;
    estado: 'libre' | 'ocupada' | 'reservada' | 'mantenimiento';
    num_ordenes: number;
    ultima_actualizacion: string | null;
    mesero_id?: number | null;
    mesero_nombre_completo?: string | null;
    qr_token?: string | null;
}

export interface MesasStats {
    libre: number;
    ocupada: number;
    reservada: number;
    mantenimiento: number;
    total: number;
}

export interface MesasResponse {
    error: boolean;
    message?: string;
    mesas: Mesa[];
    stats: MesasStats;
}

@Injectable({
    providedIn: 'root'
})
export class MesasService {
    private apiUrl = environment.apiUrl + '/api/mesas';

    constructor(private http: HttpClient) { }

    getMesas(estado: string = ''): Observable<MesasResponse> {
        let params = new HttpParams();
        if (estado && estado !== 'todos') {
            params = params.set('estado', estado);
        }
        return this.http.get<MesasResponse>(this.apiUrl, { params, withCredentials: true });
    }

    createMesa(numero: number, capacidad: number): Observable<any> {
        return this.http.post<any>(this.apiUrl, { numero, capacidad }, { withCredentials: true });
    }

    deleteMesa(id: number): Observable<any> {
        return this.http.delete<any>(`${this.apiUrl}/${id}`, { withCredentials: true });
    }

    updateMesaEstado(id: number, estado: string): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/${id}/estado`, { estado }, { withCredentials: true });
    }

    asignarMesero(id: number, mesero_id: number | null): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/${id}/asignar`, { mesero_id }, { withCredentials: true });
    }

    reasignarMesero(id: number, mesero_id: number): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/${id}/reasignar`, { mesero_id }, { withCredentials: true });
    }

    generateQrToken(id: number): Observable<any> {
        return this.http.post<any>(`${environment.apiUrl}/api/admin/mesa/${id}/qr-token`, {}, { withCredentials: true });
    }

    clearQrToken(id: number): Observable<any> {
        return this.http.delete<any>(`${environment.apiUrl}/api/admin/mesa/${id}/qr-token`, { withCredentials: true });
    }
}

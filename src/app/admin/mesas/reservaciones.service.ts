import { environment } from '../../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Reservacion {
    id: number;
    mesa_id: number;
    numero_mesa: number;
    nombre_cliente: string;
    fecha: string;
    hora: string;
    hora_fin?: string;
    hora_llegada?: string;
    hora_salida?: string;
    tipo?: string;
    personas: number;
    estado: 'pendiente' | 'completada' | 'cancelada' | 'no_show';
    fecha_creacion: string;
}

export interface ReservacionesResponse {
    error: boolean;
    message?: string;
    reservaciones: Reservacion[];
}

@Injectable({
    providedIn: 'root'
})
export class ReservacionesService {
    private apiUrl = environment.apiUrl + '/api/reservaciones';

    constructor(private http: HttpClient) { }

    getReservaciones(fecha: string): Observable<ReservacionesResponse> {
        let params = new HttpParams().set('fecha', fecha);
        return this.http.get<ReservacionesResponse>(this.apiUrl, { params, withCredentials: true });
    }

    createReservacion(data: { mesa_id: number, nombre_cliente: string, fecha: string, hora: string, personas: number, hora_fin?: string }): Observable<any> {
        return this.http.post<any>(this.apiUrl, data, { withCredentials: true });
    }

    updateEstado(id: number, estado: string): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/${id}/estado`, { estado }, { withCredentials: true });
    }

    updateReservacion(data: { id: number, mesa_id: number, nombre_cliente: string, fecha: string, hora: string, personas: number, hora_fin?: string }): Observable<any> {
        return this.http.put<any>(`${this.apiUrl}/${data.id}`, data, { withCredentials: true });
    }

    deleteReservacion(id: number): Observable<any> {
        return this.http.delete<any>(`${this.apiUrl}/${id}`, { withCredentials: true });
    }
}

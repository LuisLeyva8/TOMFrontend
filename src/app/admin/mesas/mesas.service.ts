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
    private apiUrl = environment.apiUrl + '/api/mesas.php';

    constructor(private http: HttpClient) { }

    getMesas(estado: string = ''): Observable<MesasResponse> {
        let params = new HttpParams();
        if (estado && estado !== 'todos') {
            params = params.set('estado', estado);
        }
        return this.http.get<MesasResponse>(this.apiUrl, { params, withCredentials: true });
    }

    createMesa(numero: number, capacidad: number): Observable<any> {
        return this.http.post<any>(this.apiUrl, { action: 'create', numero, capacidad }, { withCredentials: true });
    }

    deleteMesa(id: number): Observable<any> {
        return this.http.post<any>(this.apiUrl, { action: 'delete', id }, { withCredentials: true });
    }

    updateMesaEstado(id: number, estado: string): Observable<any> {
        return this.http.post<any>(this.apiUrl, { action: 'update_estado', id, estado }, { withCredentials: true });
    }
}

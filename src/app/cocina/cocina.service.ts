import { environment } from '../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface ItemCocina {
    item_id: number;
    producto_id: number;
    cantidad: number;
    nombre: string;
    precio: number;
}

export interface OrdenCocina {
    id: number;
    mesa: string;
    fecha: string;
    hora_formateada: string;
    mesero: string;
    estado: string;
    minutos_pasados: number;
    comentarios: string;
    items: ItemCocina[];
}

export interface ContadoresCocina {
    pendientes: number;
    preparando: number;
    completadas: number;
}

export interface CocinaData {
    error: boolean;
    contadores: ContadoresCocina;
    ordenes_pendientes: OrdenCocina[];
    ordenes_preparando: OrdenCocina[];
    message?: string;
}

@Injectable({ providedIn: 'root' })
export class CocinaService {
    private api = environment.apiUrl + '/api/cocina.php';

    constructor(private http: HttpClient) { }

    getData(): Observable<CocinaData> {
        return this.http.get<any>(this.api, {
            params: new HttpParams().set('action', 'get_data'),
            withCredentials: true,
        });
    }

    actualizarEstado(orden_id: number, estado: string): Observable<{ error: boolean; message: string; nuevo_estado?: string }> {
        const params = new HttpParams().set('action', 'actualizar_estado');
        return this.http.post<any>(this.api, { orden_id, estado }, { params, withCredentials: true });
    }

    rechazarItem(orden_id: number, producto_id: number, motivo: string): Observable<{ error: boolean; message: string }> {
        const params = new HttpParams().set('action', 'rechazar_item');
        return this.http.post<any>(this.api, { orden_id, producto_id, motivo }, { params, withCredentials: true });
    }
}

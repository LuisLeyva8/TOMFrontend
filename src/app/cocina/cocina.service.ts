import { environment } from '../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface ModificadorItemCocina {
    modificador_id: number | null;
    nombre: string;
    precio_extra: number;
}

export interface ItemCocina {
    item_id: number;
    producto_id: number;
    cantidad: number;
    nombre: string;
    precio: number;
    notas?: string | null;
    modificadores?: ModificadorItemCocina[];
    item_estado?: string; // Estado real desde base de datos
    _checked?: boolean; // Propiedad local del frontend para el checkbox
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
    private api = environment.apiUrl + '/api/cocina';

    constructor(private http: HttpClient) { }

    getData(): Observable<CocinaData> {
        return this.http.get<CocinaData>(this.api, {
            withCredentials: true,
        });
    }

    actualizarEstado(orden_id: number, estado: string): Observable<{ error: boolean; message: string; nuevo_estado?: string }> {
        return this.http.post<any>(`${this.api}/estado`, { orden_id, estado }, { withCredentials: true });
    }

    rechazarItem(orden_id: number, producto_id: number, motivo: string): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(`${this.api}/rechazar-item`, { orden_id, producto_id, motivo }, { withCredentials: true });
    }

    marcarItems(orden_id: number, item_ids: number[]): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(`${this.api}/marcar-items`, { orden_id, item_ids }, { withCredentials: true });
    }

    revertirItem(orden_id: number, item_id: number): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(`${this.api}/revertir-item`, { orden_id, item_id }, { withCredentials: true });
    }
}

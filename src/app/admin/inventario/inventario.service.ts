import { environment } from '../../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

// ────────────────────────── Interfaces ──────────────────────────────────────

export interface ItemInventario {
    id: number;
    nombre: string;
    descripcion: string;
    cantidad: number;
    unidad_medida: string;
    precio_unitario: number;
    categoria: string;
    stock_minimo: number;
    fecha_actualizacion: string;
    proveedor: string;
    codigo: string;
    ubicacion: string;
    fecha_caducidad?: string;
    vincular_stock?: boolean;
}

export interface MovimientoInventario {
    id: number;
    inventario_id: number;
    tipo_movimiento: 'entrada' | 'salida' | 'ajuste';
    cantidad: number;
    fecha: string;
    usuario_id: number;
    usuario_nombre: string;
    motivo: string;
    documento_referencia: string;
}

export interface StatsInventario {
    total_items: number;
    total_valor: number;
    stock_critico: number;
    stock_bajo: number;
}

export interface ListaInventarioResp {
    success: boolean;
    items: ItemInventario[];
    stats: StatsInventario;
}

export interface ItemResp {
    success: boolean;
    item: ItemInventario;
    message?: string;
}

export interface HistorialResp {
    success: boolean;
    movimientos: MovimientoInventario[];
}

export interface CategoriasResp {
    success: boolean;
    categorias: string[];
}

export interface FiltrosInventario {
    buscar?: string;
    categoria?: string;
    stock_critico?: boolean;
}

// ────────────────────────── Service ─────────────────────────────────────────

@Injectable({ providedIn: 'root' })
export class InventarioService {

    private readonly url = environment.apiUrl + '/api/inventario';

    constructor(private http: HttpClient) { }

    /** Lista todos los ítems con filtros opcionales */
    getItems(filtros: FiltrosInventario = {}): Observable<ListaInventarioResp> {
        let params = new HttpParams();
        if (filtros.buscar) params = params.set('buscar', filtros.buscar);
        if (filtros.categoria) params = params.set('categoria', filtros.categoria);
        if (filtros.stock_critico) params = params.set('stock_critico', '1');
        return this.http.get<ListaInventarioResp>(this.url, { params, withCredentials: true });
    }

    /** Detalle de un ítem */
    getItem(id: number): Observable<ItemResp> {
        return this.http.get<ItemResp>(`${this.url}/${id}`, { withCredentials: true });
    }

    /** Categorías únicas */
    getCategorias(): Observable<CategoriasResp> {
        return this.http.get<CategoriasResp>(`${this.url}/categorias`, { withCredentials: true });
    }

    /** Historial de movimientos de un ítem */
    getHistorial(inventarioId: number): Observable<HistorialResp> {
        return this.http.get<HistorialResp>(`${this.url}/${inventarioId}/historial`, { withCredentials: true });
    }

    /** Crear nuevo ítem */
    crear(item: Partial<ItemInventario>): Observable<ItemResp> {
        return this.http.post<ItemResp>(this.url, item, { withCredentials: true });
    }

    /** Editar ítem */
    editar(item: Partial<ItemInventario> & { id: number }): Observable<ItemResp> {
        return this.http.put<ItemResp>(`${this.url}/${item.id}`, item, { withCredentials: true });
    }

    /** Eliminar ítem */
    eliminar(id: number): Observable<{ success: boolean; message: string }> {
        return this.http.delete<{ success: boolean; message: string }>(`${this.url}/${id}`, { withCredentials: true });
    }

    /** Registrar movimiento (entrada / salida / ajuste) */
    registrarMovimiento(payload: {
        inventario_id: number;
        tipo_movimiento: 'entrada' | 'salida' | 'ajuste';
        cantidad: number;
        motivo: string;
        documento_referencia?: string;
    }): Observable<ItemResp> {
        return this.http.patch<ItemResp>(`${this.url}/movimiento`, payload, { withCredentials: true });
    }
}

import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

// ─── Interfaces ──────────────────────────────────────────────────────────
export interface Mesa {
    id: number;
    numero: number;
    estado: string;   // libre | ocupada | reservada | mantenimiento
    capacidad: number;
    orden_activa?: {
        orden_id: number;
        estado: string;
        total: number;
        fecha: string;
    } | null;
}

export interface Producto {
    id: number;
    nombre: string;
    descripcion: string;
    precio: number;
    categoria: string;
    imagen_path: string | null;
    habilitado: number;
}

export interface OrdenMesero {
    id: number;
    mesa: string;
    estado: string;
    total: number;
    fecha: string;
    comentarios: string;
    mesero: string;
    items_count: number;
}

export interface ItemOrden {
    producto_id: number;
    cantidad: number;
    nombre: string;
    precio: number;
    subtotal: number;
    item_estado: string;
}

export interface DetalleOrden {
    id: number;
    mesa: string;
    estado: string;
    total: number;
    fecha: string;
    comentarios: string;
    mesero_nombre: string;
    items: ItemOrden[];
}

// ─── Service ─────────────────────────────────────────────────────────────
@Injectable({ providedIn: 'root' })
export class MeseroService {
    private api = '/api/mesero.php';

    constructor(private http: HttpClient) { }

    getMesas(): Observable<{ error: boolean; mesas: Mesa[] }> {
        return this.http.get<any>(this.api, {
            params: new HttpParams().set('action', 'get_mesas'),
            withCredentials: true,
        });
    }

    getProductos(): Observable<{ error: boolean; productos: Producto[]; categorias: string[] }> {
        return this.http.get<any>(this.api, {
            params: new HttpParams().set('action', 'get_productos'),
            withCredentials: true,
        });
    }

    getMisOrdenes(fecha?: string): Observable<{ error: boolean; ordenes: OrdenMesero[] }> {
        let params = new HttpParams().set('action', 'get_mis_ordenes');
        if (fecha) params = params.set('fecha', fecha);
        return this.http.get<any>(this.api, { params, withCredentials: true });
    }

    getDetalleOrden(orden_id: number): Observable<{ error: boolean; orden: DetalleOrden }> {
        const params = new HttpParams()
            .set('action', 'get_detalle_orden')
            .set('orden_id', orden_id.toString());
        return this.http.get<any>(this.api, { params, withCredentials: true });
    }

    crearOrden(data: {
        mesa: string;
        comentarios: string;
        items: { producto_id: number; cantidad: number }[];
    }): Observable<{ error: boolean; message: string; orden_id?: number; total?: number }> {
        return this.http.post<any>(
            this.api + '?action=crear_orden',
            data,
            { withCredentials: true }
        );
    }

    cancelarOrden(orden_id: number, motivo: string, comentarios: string = ''): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(
            this.api + '?action=cancelar_orden',
            { orden_id, motivo, comentarios },
            { withCredentials: true }
        );
    }

    completarOrden(orden_id: number): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(
            this.api + '?action=completar_orden',
            { orden_id },
            { withCredentials: true }
        );
    }
}

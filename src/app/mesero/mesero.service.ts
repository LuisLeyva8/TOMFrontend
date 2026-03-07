import { environment } from '../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

// ─── Interfaces ──────────────────────────────────────────────────────────
export interface Mesa {
    id: number;
    numero: number;
    estado: string;   // libre | ocupada | reservada | mantenimiento
    capacidad: number;
    proxima_reserva?: string;
    orden_activa?: {
        orden_id: number;
        estado: string;
        total: number;
        fecha: string;
        comentarios?: string;
        items_listos?: number;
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
    private api = environment.apiUrl + '/api/mesero.php';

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
        const params = new HttpParams().set('action', 'crear_orden');
        return this.http.post<any>(this.api, data, { params, withCredentials: true });
    }

    cancelarOrden(orden_id: number, motivo: string, comentarios: string = ''): Observable<{ error: boolean; message: string }> {
        const params = new HttpParams().set('action', 'cancelar_orden');
        return this.http.post<any>(this.api, { orden_id, motivo, comentarios }, { params, withCredentials: true });
    }

    completarOrden(orden_id: number): Observable<{ error: boolean; message: string }> {
        const params = new HttpParams().set('action', 'completar_orden');
        return this.http.post<any>(this.api, { orden_id }, { params, withCredentials: true });
    }

    agregarItems(orden_id: number, items: { producto_id: number; cantidad: number }[]): Observable<{ error: boolean; message: string; total?: number }> {
        const params = new HttpParams().set('action', 'agregar_items');
        return this.http.post<any>(this.api, { orden_id, items }, { params, withCredentials: true });
    }

    cobrarOrden(orden_id: number, metodo_pago: string): Observable<{ error: boolean; message: string }> {
        const params = new HttpParams().set('action', 'cobrar_orden');
        return this.http.post<any>(this.api, { orden_id, metodo_pago }, { params, withCredentials: true });
    }

    cancelarItem(orden_id: number, producto_id: number, cantidad: number, motivo: string, comentarios: string = ''): Observable<{ error: boolean; message: string; nuevo_total?: number }> {
        const params = new HttpParams().set('action', 'cancelar_item');
        return this.http.post<any>(this.api, { orden_id, producto_id, cantidad, motivo, comentarios }, { params, withCredentials: true });
    }

    cerrarCuenta(orden_id: number): Observable<{ error: boolean; message: string }> {
        const params = new HttpParams().set('action', 'cerrar_cuenta');
        return this.http.post<any>(this.api, { orden_id }, { params, withCredentials: true });
    }

    entregarItem(orden_id: number, producto_id: number): Observable<{ error: boolean; message: string; orden_entregada?: boolean }> {
        const params = new HttpParams().set('action', 'entregar_item');
        return this.http.post<any>(this.api, { orden_id, producto_id }, { params, withCredentials: true });
    }

    entregarTodo(orden_id: number): Observable<{ error: boolean; message: string }> {
        const params = new HttpParams().set('action', 'entregar_todo');
        return this.http.post<any>(this.api, { orden_id }, { params, withCredentials: true });
    }

    acusarNotificacion(orden_id: number): Observable<{ error: boolean; message: string }> {
        const params = new HttpParams().set('action', 'acusar_notificacion');
        return this.http.post<any>(this.api, { orden_id }, { params, withCredentials: true });
    }


    getOrdenesActivas(): Observable<{ error: boolean; ordenes: any[] }> {
        const params = new HttpParams().set('action', 'get_ordenes_activas');
        return this.http.get<any>(this.api, { params, withCredentials: true });
    }
}

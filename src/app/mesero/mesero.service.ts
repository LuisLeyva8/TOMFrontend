import { environment } from '../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

// ─── Interfaces ──────────────────────────────────────────────────────────
export interface Mesa {
    id: number;
    numero: number | string;
    numeroOriginal?: string;
    estado: string;   // libre | ocupada | reservada | mantenimiento
    capacidad: number;
    mesero_id?: number | null;
    proxima_reserva?: string;
    orden_activa?: {
        orden_id: number;
        estado: string;
        total: number;
        fecha: string;
        comentarios?: string;
        items_listos?: number;
    } | null;
    mesa_padre_id?: number | null;
    personas?: number | null;
    qr_token?: string | null;
}

export interface ModificadorMesero {
    id: number;
    nombre: string;
    precio_extra: number;
    por_defecto: boolean;
}

export interface GrupoModificadorMesero {
    id: number;
    nombre: string;
    seleccion_multiple: boolean;
    modificadores: ModificadorMesero[];
}

export interface Producto {
    id: number;
    nombre: string;
    descripcion: string;
    precio: number;
    categoria: string;
    imagen_path: string | null;
    habilitado: number;
    grupos_modificadores?: GrupoModificadorMesero[];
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

export interface ModificadorItemOrden {
    modificador_id: number | null;
    nombre: string;
    precio_extra: number;
}

export interface ItemOrden {
    id?: number;
    producto_id: number;
    cantidad: number;
    nombre: string;
    precio: number;
    subtotal: number;
    descuento_tipo?: string | null;
    descuento_valor?: number | null;
    descuento_monto?: number;
    item_estado: string;
    notas?: string | null;
    modificadores?: ModificadorItemOrden[];
}

export interface DetalleOrden {
    id: number;
    mesa: string;
    estado: string;
    total: number;
    subtotal?: number;
    descuento_tipo?: string | null;
    descuento_valor?: number | null;
    descuento_monto?: number;
    fecha: string;
    comentarios: string;
    mesero_nombre: string;
    items: ItemOrden[];
}

export interface PromocionMesero {
    id: number;
    titulo: string;
    descripcion: string;
    precio_especial: number | null;
    imagen_url: string | null;
    imagen_ai_url: string | null;
    grupos_modificadores?: GrupoModificadorMesero[];
}

// ─── Service ─────────────────────────────────────────────────────────────
@Injectable({ providedIn: 'root' })
export class MeseroService {
    private meseroApi = environment.apiUrl + '/api/mesero';
    private ordenesApi = environment.apiUrl + '/api/ordenes';

    constructor(private http: HttpClient) { }

    getMesas(): Observable<{ error: boolean; mesas: Mesa[]; tipo_asignacion?: string }> {
        return this.http.get<any>(`${this.meseroApi}/mesas`, {
            withCredentials: true,
        });
    }

    /** Listado físico de mesas (incluye hijas de agrupaciones, con mesa_padre_id). */
    getMesasFisicas(): Observable<{ error: boolean; mesas: { id: number; numero: number; estado: string; mesa_padre_id: number | null }[] }> {
        return this.http.get<any>(`${environment.apiUrl}/api/mesas`, { withCredentials: true });
    }

    getProductos(): Observable<{ error: boolean; productos: Producto[]; categorias: string[] }> {
        return this.http.get<any>(`${this.meseroApi}/productos`, {
            withCredentials: true,
        });
    }

    getPromociones(): Observable<{ error: boolean; promociones: PromocionMesero[] }> {
        return this.http.get<any>(`${this.meseroApi}/promociones`, {
            withCredentials: true,
        });
    }

    getMisOrdenes(fecha?: string): Observable<{ error: boolean; ordenes: OrdenMesero[] }> {
        let params = new HttpParams();
        if (fecha) params = params.set('fecha', fecha);
        return this.http.get<any>(`${this.meseroApi}/mis-ordenes`, { params, withCredentials: true });
    }

    capturarPago(orden_id: number, data: {
        propina_monto: number;
        propina_porcentaje: string | null;
        pagos_detalle: { metodo: string; monto: number }[];
    }): Observable<{ error: boolean; message: string; total?: number; propina?: number }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/capturar-pago`, data, { withCredentials: true });
    }

    getMetodosPago(): Observable<{ error: boolean; metodos: { id: number; nombre: string; icono: string }[] }> {
        return this.http.get<any>(`${environment.apiUrl}/api/payment-methods`, { withCredentials: true });
    }

    getTicket(orden_id: number): Observable<{ error: boolean; ticket: any }> {
        const token = localStorage.getItem('jwt_token') || '';
        return this.http.get<any>(`${environment.apiUrl}/api/reporte_directo.php?id=${orden_id}&tipo=ticket&token=${token}`, { withCredentials: true });
    }

    getDetalleOrden(orden_id: number): Observable<{ error: boolean; orden: DetalleOrden }> {
        return this.http.get<any>(`${this.ordenesApi}/${orden_id}`, { withCredentials: true });
    }

    aplicarDescuentoItem(orden_id: number, item_id: number, tipo: string, valor: number): Observable<{ error: boolean; message: string; descuento_monto?: number; total?: number }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/items/${item_id}/aplicar-descuento`, { tipo, valor }, { withCredentials: true });
    }

    quitarDescuentoItem(orden_id: number, item_id: number): Observable<{ error: boolean; message: string; total?: number }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/items/${item_id}/quitar-descuento`, {}, { withCredentials: true });
    }

    crearOrden(data: {
        mesa: string;
        comentarios: string;
        items: { producto_id?: number; promo_id?: number; cantidad: number; modificadores?: number[]; notas?: string }[];
    }): Observable<{ error: boolean; message: string; orden_id?: number; total?: number }> {
        return this.http.post<any>(this.ordenesApi, data, { withCredentials: true });
    }

    cancelarOrden(orden_id: number, motivo: string, comentarios: string = ''): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/cancelar`, { motivo, comentarios }, { withCredentials: true });
    }

    completarOrden(orden_id: number): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/completar`, {}, { withCredentials: true });
    }

    agregarItems(orden_id: number, items: { producto_id?: number; promo_id?: number; cantidad: number; modificadores?: number[]; notas?: string }[]): Observable<{ error: boolean; message: string; total?: number }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/agregar-items`, { items }, { withCredentials: true });
    }

    moverItems(orden_id: number, mesa_destino_id: number, items: { item_id: number; cantidad: number }[]): Observable<{
        error: boolean; message: string; orden_origen_id?: number; orden_destino_id?: number;
        orden_destino_creada?: boolean; orden_origen_cerrada?: boolean; total_origen?: number; total_destino?: number;
    }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/mover-items`, { mesa_destino_id, items }, { withCredentials: true });
    }

    fusionarMesas(mesa_origen_id: number, mesa_destino_id: number): Observable<{ error: boolean; message: string; orden_destino_id?: number }> {
        return this.http.post<any>(`${this.meseroApi}/mesas/fusionar`, { mesa_origen_id, mesa_destino_id }, { withCredentials: true });
    }

    separarMesa(mesa_id: number): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(`${this.meseroApi}/mesas/separar`, { mesa_id }, { withCredentials: true });
    }

    cobrarOrden(orden_id: number, metodo_pago: string): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/cobrar`, { metodo_pago }, { withCredentials: true });
    }

    cancelarItem(orden_id: number, producto_id: number, cantidad: number, motivo: string, comentarios: string = ''): Observable<{ error: boolean; message: string; nuevo_total?: number }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/cancelar-item`, { producto_id, cantidad, motivo, comentarios }, { withCredentials: true });
    }

    cerrarCuenta(orden_id: number): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/cerrar-cuenta`, {}, { withCredentials: true });
    }

    dividirCuenta(orden_id: number, subcuentas: any[]): Observable<{ error: boolean; message: string; nuevas_ordenes?: number[] }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/dividir-cuenta`, { subcuentas }, { withCredentials: true });
    }

    entregarItem(orden_id: number, producto_id: number): Observable<{ error: boolean; message: string; orden_entregada?: boolean }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/entregar-item`, { producto_id }, { withCredentials: true });
    }

    entregarTodo(orden_id: number): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/entregar-todo`, {}, { withCredentials: true });
    }

    acusarNotificacion(orden_id: number): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(`${this.ordenesApi}/${orden_id}/acusar-notificacion`, {}, { withCredentials: true });
    }

    getOrdenesActivas(): Observable<{ error: boolean; ordenes: any[] }> {
        return this.http.get<any>(`${this.meseroApi}/activas`, { withCredentials: true });
    }

    limpiarHistorial(): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(`${this.meseroApi}/limpiar-historial`, {}, { withCredentials: true });
    }

    abrirMesa(mesa_ids: number[], personas: number): Observable<{ error: boolean; message: string; orden_id?: number; mesa_numero?: string }> {
        return this.http.post<any>(`${this.meseroApi}/abrir-mesa`, { mesa_ids, personas }, { withCredentials: true });
    }

    cambiarMesa(mesa_actual_id: number, nueva_mesa_id: number): Observable<{ error: boolean; message: string }> {
        return this.http.post<any>(`${this.meseroApi}/cambiar-mesa`, { mesa_actual_id, nueva_mesa_id }, { withCredentials: true });
    }

    getDisponibles(): Observable<{ error: boolean; mesas: Mesa[] }> {
        return this.http.get<any>(`${this.meseroApi}/mesas/disponibles`, { withCredentials: true });
    }

    getMesaQr(mesaId: number): Observable<{ error: boolean; image: string; mesa: string | number; token: string }> {
        return this.http.get<any>(`${this.meseroApi}/mesas/${mesaId}/qr`, { withCredentials: true });
    }

    generarMesaQr(mesaId: number): Observable<{ error: boolean; qr_token: string }> {
        return this.http.post<any>(`${this.meseroApi}/mesas/${mesaId}/generar-qr`, {}, { withCredentials: true });
    }

}

import { environment } from '../../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Product {
    id: number;
    nombre: string;
    descripcion: string;
    precio: number;
    categoria: string;
    imagen?: string | null;
    habilitado: number;
    show_in_menu: number;
}

export interface ProductsResponse {
    error: boolean;
    message?: string;
    productos: Product[];
    categorias: string[];
}

export interface Modificador {
    id: number;
    grupo_id: number;
    nombre: string;
    precio_extra: number;
    por_defecto: boolean;
    activo: number;
    orden: number;
}

export interface GrupoModificador {
    id: number;
    producto_id: number | null;
    promocion_id?: number | null;
    nombre: string;
    seleccion_multiple: boolean;
    activo: number;
    modificadores: Modificador[];
}

export interface ModificadoresResponse {
    error: boolean;
    message?: string;
    grupos: GrupoModificador[];
}

@Injectable({
    providedIn: 'root'
})
export class ProductsService {
    private apiUrl = environment.apiUrl + '/api/productos';

    constructor(private http: HttpClient) { }

    getProducts(): Observable<ProductsResponse> {
        return this.http.get<ProductsResponse>(this.apiUrl, { withCredentials: true });
    }

    createProduct(product: any): Observable<any> {
        return this.http.post<any>(this.apiUrl, product, { withCredentials: true });
    }

    updateProduct(product: any): Observable<any> {
        const id = product.id;
        return this.http.post<any>(`${this.apiUrl}/${id}`, product, { withCredentials: true });
    }

    toggleProduct(id: number, habilitado: number): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/${id}/toggle`, { habilitado }, { withCredentials: true });
    }

    toggleMenuProduct(id: number, show_in_menu: number): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/${id}/toggle-menu`, { show_in_menu }, { withCredentials: true });
    }

    deleteProduct(id: number): Observable<any> {
        return this.http.delete<any>(`${this.apiUrl}/${id}`, { withCredentials: true });
    }

    // --- Modificadores de producto ---
    private modsUrl = environment.apiUrl + '/api/modificadores';

    getModificadores(productoId: number): Observable<ModificadoresResponse> {
        return this.http.get<ModificadoresResponse>(`${this.apiUrl}/${productoId}/modificadores`, { withCredentials: true });
    }

    createGrupoModificador(productoId: number, data: { nombre: string; seleccion_multiple: boolean }): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/${productoId}/modificadores/grupos`, data, { withCredentials: true });
    }

    updateGrupoModificador(grupoId: number, data: Partial<{ nombre: string; seleccion_multiple: boolean; activo: number }>): Observable<any> {
        return this.http.post<any>(`${this.modsUrl}/grupos/${grupoId}`, data, { withCredentials: true });
    }

    deleteGrupoModificador(grupoId: number): Observable<any> {
        return this.http.delete<any>(`${this.modsUrl}/grupos/${grupoId}`, { withCredentials: true });
    }

    createModificador(grupoId: number, data: { nombre: string; precio_extra: number; por_defecto: boolean }): Observable<any> {
        return this.http.post<any>(`${this.modsUrl}/grupos/${grupoId}/items`, data, { withCredentials: true });
    }

    updateModificador(modificadorId: number, data: Partial<{ nombre: string; precio_extra: number; por_defecto: boolean; activo: number }>): Observable<any> {
        return this.http.post<any>(`${this.modsUrl}/${modificadorId}`, data, { withCredentials: true });
    }

    deleteModificador(modificadorId: number): Observable<any> {
        return this.http.delete<any>(`${this.modsUrl}/${modificadorId}`, { withCredentials: true });
    }
}

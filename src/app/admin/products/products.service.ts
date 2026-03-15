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
}

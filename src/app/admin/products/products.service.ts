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
    private apiUrl = environment.apiUrl + '/api/productos.php';

    constructor(private http: HttpClient) { }

    getProducts(): Observable<ProductsResponse> {
        return this.http.get<ProductsResponse>(this.apiUrl, { withCredentials: true });
    }

    createProduct(formData: FormData): Observable<any> {
        formData.append('action', 'create');
        return this.http.post<any>(this.apiUrl, formData, { withCredentials: true });
    }

    updateProduct(formData: FormData): Observable<any> {
        formData.append('action', 'update');
        return this.http.post<any>(this.apiUrl, formData, { withCredentials: true });
    }

    toggleProduct(id: number, habilitado: number): Observable<any> {
        return this.http.post<any>(this.apiUrl, { action: 'toggle', id, habilitado }, { withCredentials: true });
    }

    deleteProduct(id: number): Observable<any> {
        return this.http.post<any>(this.apiUrl, { action: 'delete', id }, { withCredentials: true });
    }
}

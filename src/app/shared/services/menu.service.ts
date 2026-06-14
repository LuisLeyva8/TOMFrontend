import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface MenuProduct {
    name: string;
    description: string;
    price: number;
    image: string | null;
}

export interface MenuCategory {
    name: string;
    products: MenuProduct[];
}

export interface BusinessInfo {
    name: string;
    logo: string | null;
    address: string | null;
    phone: string | null;
    schedule: string | null;
    social_media: any;
}

export interface MenuPromotion {
    id: number;
    titulo: string;
    descripcion: string;
    precio_especial: number | null;
    imagen_url: string | null;
    dias_semana: string[] | null;
    todo_el_dia: boolean;
    hora_inicio: string | null;
    hora_fin: string | null;
}

export interface PublicMenuResponse {
    error: boolean;
    message?: string;
    restaurant: BusinessInfo;
    categories: MenuCategory[];
    promotions?: MenuPromotion[];
}

@Injectable({
    providedIn: 'root'
})
export class MenuService {
    private get apiUrl(): string {
        const host = window.location.hostname;
        // Si estamos en un túnel o producción, usamos ruta relativa
        if (host.includes('.ms') || host.includes('.com') || environment.production) {
            return '/api/menu';
        }
        // En desarrollo local usamos la URL absoluta definida
        return (environment.apiUrl || '') + '/api/menu';
    }

    constructor(private http: HttpClient) { }

    getPublicMenu(slug: string): Observable<PublicMenuResponse> {
        return this.http.get<PublicMenuResponse>(`${this.apiUrl}/${slug}`);
    }
}

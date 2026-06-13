import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface RestaurantZone {
    id: number;
    nombre: string;
    orden: number;
    activa: boolean;
}

export interface FloorPlanObject {
    id: number;
    zone_id: number;
    object_type: 'table' | 'decoration' | 'text' | 'wall';
    label: string | null;
    pos_x: number;
    pos_y: number;
    width: number;
    height: number;
    rotation: number;
    shape: 'square' | 'rect' | 'circle' | 'oval' | null;
    color: string | null;
    font_size: number | null;
    z_index: number;
    mesa_id: number | null;
    mesa_numero: number | null;
    mesa_capacidad: number | null;
    mesa_estado: 'libre' | 'ocupada' | 'reservada' | 'mantenimiento' | null;
    extra_props: string | null;
}

export interface ZoneWithObjects extends RestaurantZone {
    objects: FloorPlanObject[];
}

export interface FloorPlanView {
    error: boolean;
    zones: ZoneWithObjects[];
    mesas: any[];
}

const BASE = environment.apiUrl + '/api';

@Injectable({ providedIn: 'root' })
export class FloorPlanService {
    constructor(private http: HttpClient) {}

    // ── Zones ────────────────────────────────────────────────────────────

    getZones(): Observable<{ error: boolean; zones: RestaurantZone[] }> {
        return this.http.get<any>(`${BASE}/floor-plan/zones`, { withCredentials: true });
    }

    createZone(nombre: string, orden = 0): Observable<any> {
        return this.http.post<any>(`${BASE}/floor-plan/zones`, { nombre, orden }, { withCredentials: true });
    }

    updateZone(id: number, data: Partial<RestaurantZone>): Observable<any> {
        return this.http.put<any>(`${BASE}/floor-plan/zones/${id}`, data, { withCredentials: true });
    }

    deleteZone(id: number): Observable<any> {
        return this.http.delete<any>(`${BASE}/floor-plan/zones/${id}`, { withCredentials: true });
    }

    // ── Objects ──────────────────────────────────────────────────────────

    getObjectsByZone(zoneId: number): Observable<{ error: boolean; objects: FloorPlanObject[] }> {
        return this.http.get<any>(`${BASE}/floor-plan/zones/${zoneId}/objects`, { withCredentials: true });
    }

    createObject(data: Partial<FloorPlanObject>): Observable<any> {
        return this.http.post<any>(`${BASE}/floor-plan/objects`, data, { withCredentials: true });
    }

    updateObject(id: number, data: Partial<FloorPlanObject>): Observable<any> {
        return this.http.put<any>(`${BASE}/floor-plan/objects/${id}`, data, { withCredentials: true });
    }

    deleteObject(id: number): Observable<any> {
        return this.http.delete<any>(`${BASE}/floor-plan/objects/${id}`, { withCredentials: true });
    }

    batchUpdatePositions(objects: { id: number; pos_x: number; pos_y: number; rotation?: number }[]): Observable<any> {
        return this.http.put<any>(`${BASE}/floor-plan/objects/batch`, { objects }, { withCredentials: true });
    }

    // ── View ─────────────────────────────────────────────────────────────

    getView(): Observable<FloorPlanView> {
        return this.http.get<FloorPlanView>(`${BASE}/floor-plan/view`, { withCredentials: true });
    }

    getUnplacedMesas(): Observable<any> {
        return this.http.get<any>(`${BASE}/floor-plan/unplaced-mesas`, { withCredentials: true });
    }

    updateMesa(mesaId: number, data: { numero?: number; capacidad?: number }): Observable<any> {
        return this.http.patch<any>(`${BASE}/mesas/${mesaId}`, data, { withCredentials: true });
    }
}

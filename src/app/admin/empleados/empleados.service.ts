import { environment } from '../../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Empleado {
    id: number;
    usuario: string;
    nombre: string;
    email: string;
    telefono: string;
    categoria_id: number;
    categoria_nombre: string;
    estado: string;
    ultimo_login: string | null;
    ultimo_logout: string | null;
    total_logins: number;
    intentos_fallidos: number;
}

export interface LoginLog {
    id: number;
    fecha: string;
    ip: string;
    estado: string;
    usuario: string;
    nombre: string;
    categoria_id: number;
    categoria_nombre: string;
}

export interface EmpleadosResponse {
    error: boolean;
    message?: string;
    empleados?: Empleado[];
    logs?: LoginLog[];
}

@Injectable({
    providedIn: 'root'
})
export class EmpleadosService {
    private apiUrl = environment.apiUrl + '/api/empleados.php';

    constructor(private http: HttpClient) { }

    getEmpleadosData(): Observable<EmpleadosResponse> {
        let params = new HttpParams().set('action', 'all');
        return this.http.get<EmpleadosResponse>(this.apiUrl, { params, withCredentials: true });
    }

    createEmpleado(empleado: any): Observable<any> {
        let params = new HttpParams().set('action', 'create');
        return this.http.post<any>(this.apiUrl, empleado, { params, withCredentials: true });
    }

    updateEmpleado(empleado: any): Observable<any> {
        let params = new HttpParams().set('action', 'update');
        return this.http.post<any>(this.apiUrl, empleado, { params, withCredentials: true });
    }

    deleteEmpleado(id: number): Observable<any> {
        let params = new HttpParams().set('action', 'delete');
        return this.http.post<any>(this.apiUrl, { id }, { params, withCredentials: true });
    }
}

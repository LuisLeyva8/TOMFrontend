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
    foto?: string | null;
    ultimo_login: string | null;
    ultimo_logout: string | null;
    total_logins: number;
    intentos_fallidos: number;
    has_biometric?: boolean;
    trabajando?: boolean;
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
    private apiUrl = environment.apiUrl + '/api/empleados';

    constructor(private http: HttpClient) { }

    getEmpleadosData(): Observable<EmpleadosResponse> {
        return this.http.get<EmpleadosResponse>(this.apiUrl, { withCredentials: true });
    }

    createEmpleado(empleado: any): Observable<any> {
        return this.http.post<any>(this.apiUrl, empleado, { withCredentials: true });
    }

    updateEmpleado(empleado: any): Observable<any> {
        return this.http.put<any>(`${this.apiUrl}/${empleado.id}`, empleado, { withCredentials: true });
    }

    deleteEmpleado(id: number): Observable<any> {
        return this.http.delete<any>(`${this.apiUrl}/${id}`, { withCredentials: true });
    }
}

import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Promocion {
  id: number;
  titulo: string;
  descripcion: string;
  precio_especial: number | null;
  imagen: string | null;
  imagen_ai: string | null;
  imagen_url: string | null;
  imagen_ai_url: string | null;
  estado: 'borrador' | 'aprobada';
  visible_mesero: number;
  dias_semana: string | null;
  todo_el_dia: number | boolean;
  hora_inicio: string | null;
  hora_fin: string | null;
  created_at: string;
  updated_at: string;
}

export interface PromocionesResponse {
  error: boolean;
  promociones: Promocion[];
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class PromocionesService {

  private baseUrl = `${environment.apiUrl}/api/promociones`;

  constructor(private http: HttpClient) {}

  getAll(): Observable<PromocionesResponse> {
    return this.http.get<PromocionesResponse>(this.baseUrl);
  }

  crear(fd: FormData): Observable<any> {
    return this.http.post(this.baseUrl, fd);
  }

  actualizar(id: number, fd: FormData): Observable<any> {
    return this.http.post(`${this.baseUrl}/${id}`, fd);
  }

  aprobar(id: number): Observable<any> {
    return this.http.post(`${this.baseUrl}/${id}/aprobar`, {});
  }

  toggleVisible(id: number, visible: 0 | 1): Observable<any> {
    return this.http.post(`${this.baseUrl}/${id}/toggle-visible`, { visible });
  }

  eliminar(id: number): Observable<any> {
    return this.http.delete(`${this.baseUrl}/${id}`);
  }
}

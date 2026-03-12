import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

interface Promocion {
  id: number;
  titulo: string;
  descripcion: string;
  precio_especial: number | null;
  imagen_url: string | null;
}

@Component({
  selector: 'app-promociones-mesero',
  standalone: false,
  templateUrl: './promociones-mesero.html',
  styleUrls: ['./promociones-mesero.scss']
})
export class PromocionesMe implements OnInit {

  promociones: Promocion[] = [];
  isLoading = true;
  error = '';

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    this.http
      .get<{ error: boolean; promociones: Promocion[] }>(`${environment.apiUrl}/api/mesero/promociones`)
      .subscribe({
        next: (res) => {
          this.promociones = res.promociones || [];
          this.isLoading = false;
        },
        error: () => {
          this.error = 'Error al cargar las promociones.';
          this.isLoading = false;
        }
      });
  }

  formatPrecio(n: number | null): string {
    if (n === null || n === undefined) return '';
    return '$' + Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
}

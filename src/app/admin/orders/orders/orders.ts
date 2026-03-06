import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { OrdersService, Orden, OrdenesResponse } from '../orders.service';
import { Auth } from '../../../auth/auth';

@Component({
  selector: 'app-orders',
  standalone: false,
  templateUrl: './orders.html',
  styleUrl: './orders.scss',
})
export class Orders implements OnInit {
  ordenes: Orden[] = [];
  filtrosDisponibles = {
    mesas: [] as string[],
    fechas: [] as string[],
    meseros: [] as { id: string, nombre: string }[]
  };

  filtrosActuales = {
    fecha: '',
    mesa: '',
    estado: '',
    mesero_id: ''
  };

  isLoading = true;
  error = '';
  esMesero = false;
  esAdmin = false;
  currentDate = new Date();

  // Pagination
  limit = 50;
  currentPage = 1;

  constructor(
    private ordersService: OrdersService,
    private authService: Auth,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    const roleId = this.authService.getUserRole();
    this.esAdmin = (roleId === 1);
    this.esMesero = (roleId === 2);
    this.loadOrders();
  }

  loadOrders(): void {
    this.isLoading = true;
    this.error = '';

    // Clean empty filters before sending request
    const params: any = {
      limit: this.limit,
      offset: (this.currentPage - 1) * this.limit
    };
    if (this.filtrosActuales.fecha) params.fecha = this.filtrosActuales.fecha;
    if (this.filtrosActuales.mesa) params.mesa = this.filtrosActuales.mesa;
    if (this.filtrosActuales.estado) params.estado = this.filtrosActuales.estado;
    if (this.filtrosActuales.mesero_id) params.mesero_id = this.filtrosActuales.mesero_id;

    this.ordersService.getOrders(params).subscribe({
      next: (response) => {
        if (response.error) {
          this.error = response.message || 'Error fetching orders';
        } else {
          this.ordenes = response.ordenes;
          this.filtrosDisponibles = response.filtros;
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.error = 'Error de conexión con el servidor.';
        this.isLoading = false;
        console.error('Error fetching orders:', err);
        this.cdr.detectChanges();
      }
    });
  }

  aplicarFiltros(): void {
    this.currentPage = 1;
    this.loadOrders();
  }

  limpiarFiltros(): void {
    this.filtrosActuales = {
      fecha: '',
      mesa: '',
      estado: '',
      mesero_id: ''
    };
    this.currentPage = 1;
    this.loadOrders();
  }

  goToPage(page: number): void {
    if (page < 1) return;
    this.currentPage = page;
    this.loadOrders();
  }

  getEstadoClasses(estado: string): string {
    switch (estado.toLowerCase()) {
      case 'pendiente':
        return 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400';
      case 'preparacion':
      case 'preparando':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400';
      case 'listo':
        return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-400';
      case 'entregado':
      case 'completada':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400';
      case 'cancelada':
        return 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400';
      default:
        return 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-400';
    }
  }
}

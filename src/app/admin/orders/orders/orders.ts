import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { OrdersService, Orden, OrdenesResponse } from '../orders.service';
import { Auth } from '../../../auth/auth';
import { MeseroService, DetalleOrden } from '../../../mesero/mesero.service';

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

  // Modal State
  showOrderModal = false;
  selectedOrder: DetalleOrden | null = null;
  isFetchingOrder = false;
  esMesero = false;
  esAdmin = false;
  currentDate = new Date();

  // Descuento por item
  itemDescuentoId: number | null = null;
  itemDescuentoTipo: 'porcentaje' | 'monto' = 'porcentaje';
  itemDescuentoValor: number | null = null;
  aplicandoDescuento = false;

  // Pagination
  limit = 50;
  currentPage = 1;

  constructor(
    private ordersService: OrdersService,
    private authService: Auth,
    private meseroService: MeseroService,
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
        return 'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-400';
      default:
        return 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-400';
    }
  }

  verOrden(ordenId: number): void {
    this.isFetchingOrder = true;
    this.showOrderModal = true;
    this.selectedOrder = null;
    this.cdr.detectChanges();

    this.meseroService.getDetalleOrden(ordenId).subscribe({
      next: (res) => {
        if (!res.error) {
          this.selectedOrder = res.orden;
        } else {
          this.showOrderModal = false;
          // You might want to show an error message here
        }
        this.isFetchingOrder = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isFetchingOrder = false;
        this.showOrderModal = false;
        this.cdr.detectChanges();
      }
    });
  }

  cerrarModal(): void {
    this.showOrderModal = false;
    this.selectedOrder = null;
    this.itemDescuentoId = null;
    this.itemDescuentoValor = null;
  }

  toggleDescuentoItem(itemId: number): void {
    if (this.itemDescuentoId === itemId) {
      this.itemDescuentoId = null;
      this.itemDescuentoValor = null;
    } else {
      this.itemDescuentoId = itemId;
      this.itemDescuentoTipo = 'porcentaje';
      this.itemDescuentoValor = null;
    }
  }

  aplicarDescuentoItem(item: any): void {
    if (!this.selectedOrder || !item.id || !this.itemDescuentoValor || this.itemDescuentoValor <= 0 || this.aplicandoDescuento) return;
    this.aplicandoDescuento = true;
    this.meseroService.aplicarDescuentoItem(this.selectedOrder.id, item.id, this.itemDescuentoTipo, this.itemDescuentoValor).subscribe({
      next: (res) => {
        this.aplicandoDescuento = false;
        if (!res.error) {
          item.descuento_tipo = this.itemDescuentoTipo;
          item.descuento_valor = this.itemDescuentoValor;
          item.descuento_monto = res.descuento_monto;
          if (this.selectedOrder && res.total !== undefined) this.selectedOrder.total = res.total;
          this.itemDescuentoId = null;
          this.itemDescuentoValor = null;
        }
        this.cdr.detectChanges();
      },
      error: () => { this.aplicandoDescuento = false; this.cdr.detectChanges(); }
    });
  }

  quitarDescuentoItem(item: any): void {
    if (!this.selectedOrder || !item.id || this.aplicandoDescuento) return;
    this.aplicandoDescuento = true;
    this.meseroService.quitarDescuentoItem(this.selectedOrder.id, item.id).subscribe({
      next: (res) => {
        this.aplicandoDescuento = false;
        if (!res.error) {
          item.descuento_tipo = null;
          item.descuento_valor = null;
          item.descuento_monto = 0;
          if (this.selectedOrder && res.total !== undefined) this.selectedOrder.total = res.total;
        }
        this.cdr.detectChanges();
      },
      error: () => { this.aplicandoDescuento = false; this.cdr.detectChanges(); }
    });
  }

  formatMonto(monto: any): string {
    const value = parseFloat(monto || 0);
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
  }
}

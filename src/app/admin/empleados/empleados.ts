import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { EmpleadosService, Empleado, LoginLog } from './empleados.service';

@Component({
  selector: 'app-empleados',
  standalone: false,
  templateUrl: './empleados.html',
  styleUrls: ['./empleados.scss'],
})
export class Empleados implements OnInit {

  empleados: Empleado[] = [];
  filteredEmpleados: Empleado[] = [];
  logs: LoginLog[] = [];

  // Para el filtro
  searchTerm: string = '';
  selectedRole: string = 'Todos los roles';
  selectedStatus: string = 'Estado: Todos';

  isLoading: boolean = true;
  error: string | null = null;

  // Para el modal (crear / editar)
  showAddModal: boolean = false;
  isEditing: boolean = false;
  isSaving: boolean = false;
  modalTitle: string = 'Nuevo Empleado';

  newEmpleado: any = {
    id: null,
    nombre: '',
    usuario: '',
    email: '',
    telefono: '',
    password: '',
    categoria_id: 2,
    estado: 'activo'
  };

  constructor(private empleadosService: EmpleadosService, private cdr: ChangeDetectorRef) { }

  ngOnInit(): void {
    this.fetchData();
  }

  fetchData() {
    this.isLoading = true;
    this.empleadosService.getEmpleadosData().subscribe({
      next: (res) => {
        if (!res.error) {
          this.empleados = res.empleados || [];
          this.logs = res.logs || [];
          this.updateFilter();
        } else {
          this.error = res.message || 'Error al cargar los datos';
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error in API call:', err);
        this.error = 'Error de conexión con el servidor';
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  // --- Modal: Crear ---
  openAddModal() {
    this.isEditing = false;
    this.modalTitle = 'Nuevo Empleado';
    this.newEmpleado = { id: null, nombre: '', usuario: '', email: '', telefono: '', password: '', categoria_id: 2, estado: 'activo' };
    this.showAddModal = true;
  }

  // --- Modal: Editar ---
  openEditModal(empleado: Empleado) {
    this.isEditing = true;
    this.modalTitle = 'Editar Empleado';
    this.newEmpleado = {
      id: empleado.id,
      nombre: empleado.nombre || '',
      usuario: empleado.usuario || '',
      email: empleado.email || '',
      telefono: (empleado as any).telefono || '',
      password: '', // vacío para no cambiarla si no se escribe
      categoria_id: empleado.categoria_id,
      estado: empleado.estado
    };
    this.showAddModal = true;
  }

  closeAddModal() {
    this.showAddModal = false;
  }

  saveEmpleado() {
    if (!this.newEmpleado.nombre || !this.newEmpleado.usuario) {
      alert('Por favor ingresa nombre y usuario.');
      return;
    }

    this.isSaving = true;
    this.cdr.detectChanges();

    const request$ = this.isEditing
      ? this.empleadosService.updateEmpleado(this.newEmpleado)
      : this.empleadosService.createEmpleado(this.newEmpleado);

    request$.subscribe({
      next: (res) => {
        this.isSaving = false;
        if (!res.error) {
          this.showAddModal = false;
          this.cdr.detectChanges();
          setTimeout(() => { this.fetchData(); }, 100);
        } else {
          alert(res.message);
          this.cdr.detectChanges();
        }
      },
      error: (err) => {
        console.error(err);
        alert('Error al guardar empleado');
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  updateFilter() {
    this.filteredEmpleados = this.empleados.filter(e => {
      const matchSearch = (e.nombre?.toLowerCase() || '').includes(this.searchTerm.toLowerCase()) ||
        (e.usuario?.toLowerCase() || '').includes(this.searchTerm.toLowerCase()) ||
        (e.categoria_nombre?.toLowerCase() || '').includes(this.searchTerm.toLowerCase());

      const matchRole = this.selectedRole === 'Todos los roles' || e.categoria_nombre === this.selectedRole;
      const matchStatus = this.selectedStatus === 'Estado: Todos' ||
        (this.selectedStatus === 'Activos' ? e.estado === 'activo' : e.estado === 'inactivo');

      return matchSearch && matchRole && matchStatus;
    });
  }

  getInitials(name: string, username: string): string {
    const text = name ? name : username;
    if (!text) return 'U';
    const parts = text.split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return text.substring(0, 2).toUpperCase();
  }

  getRoleColor(categoryName: string): any {
    if (!categoryName) return { bg: 'bg-slate-100 dark:bg-slate-900/30 text-slate-600 dark:text-slate-400', badge: 'bg-slate-100 text-slate-800 dark:bg-slate-900/40 dark:text-slate-300', icon: 'bg-slate-500' };
    switch (categoryName.toLowerCase()) {
      case 'administrador': return { bg: 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400', badge: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300', icon: 'bg-red-500' };
      case 'mesero': return { bg: 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400', badge: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300', icon: 'bg-blue-500' };
      case 'cocinero':
      case 'cocina': return { bg: 'bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400', badge: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300', icon: 'bg-orange-500' };
      case 'cajero': return { bg: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400', badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300', icon: 'bg-emerald-500' };
      default: return { bg: 'bg-slate-100 dark:bg-slate-900/30 text-slate-600 dark:text-slate-400', badge: 'bg-slate-100 text-slate-800 dark:bg-slate-900/40 dark:text-slate-300', icon: 'bg-slate-500' };
    }
  }

  getLogAction(estado: string): any {
    switch (estado) {
      case 'success': return { text: 'Login Exitoso', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400' };
      case 'failed': return { text: 'Login Fallido', cls: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400' };
      case 'logout': return { text: 'Logout', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400' };
      default: return { text: estado, cls: 'bg-slate-100 text-slate-800 dark:bg-slate-900/30 dark:text-slate-400' };
    }
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('es-ES', { hour: '2-digit', minute: '2-digit' });
  }
}

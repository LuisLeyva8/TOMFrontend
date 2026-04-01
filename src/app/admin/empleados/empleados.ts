import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { EmpleadosService, Empleado, LoginLog } from './empleados.service';
import { WebAuthnService } from '../../shared/services/webauthn.service';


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
  filteredLogs: LoginLog[] = [];

  // Para el filtro
  searchTerm: string = '';
  selectedRole: string = 'Todos los roles';
  selectedStatus: string = 'Estado: Todos';

  isLoading: boolean = true;
  error: string | null = null;

  // Para el modal (crear / editar / ver)
  showAddModal: boolean = false;
  isEditing: boolean = false;
  isViewing: boolean = false;
  isSaving: boolean = false;
  isDeleting: number | null = null;
  modalTitle: string = 'Nuevo Empleado';

  // Para notificación de éxito
  showSuccessMessage: boolean = false;
  successMessage: string = '';

  // Para el modal de confirmación de eliminación
  showDeleteModal: boolean = false;
  showLogsModal: boolean = false;
  deleteTarget: Empleado | null = null;

  // Para Huella
  isHuellaSupported: boolean = false;
  isRegisteringHuella: boolean = false;
  huellaRegistrationError: string | null = null;
  newEmpleado: any = {
    id: null,
    nombre: '',
    usuario: '',
    email: '',
    telefono: '',
    password: '',
    categoria_id: 2,
    estado: 'activo',
    foto: null as string | null,
    has_biometric: false
  };

  constructor(
    private empleadosService: EmpleadosService,
    private webAuthnService: WebAuthnService,
    private cdr: ChangeDetectorRef
  ) { 
    this.isHuellaSupported = this.webAuthnService.isSupported();
    console.log('Biometric Support Status:', this.isHuellaSupported);
    if (!this.isHuellaSupported) {
      console.warn('WebAuthn is not supported in this browser or context (HTTPS required).');
    }
  }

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
          this.filteredLogs = this.logs;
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
    this.isViewing = false;
    this.modalTitle = 'Nuevo Empleado';
    this.newEmpleado = { id: null, nombre: '', usuario: '', email: '', telefono: '', password: '', categoria_id: 2, estado: 'activo', foto: null };
    this.showAddModal = true;
    this.stopCamera();
  }

  // --- Modal: Editar ---
  openEditModal(empleado: Empleado) {
    this.isEditing = true;
    this.isViewing = false;
    this.modalTitle = 'Editar Empleado';
    this.newEmpleado = {
      id: empleado.id,
      nombre: empleado.nombre || '',
      usuario: empleado.usuario || '',
      email: empleado.email || '',
      telefono: (empleado as any).telefono || '',
      password: '', // vacío para no cambiarla si no se escribe
      categoria_id: empleado.categoria_id,
      estado: empleado.estado,
      foto: empleado.foto || null,
      has_biometric: empleado.has_biometric
    };
    this.showAddModal = true;
    this.stopCamera();
  }

  // --- Modal: Ver ---
  openViewModal(empleado: Empleado) {
    this.isEditing = false;
    this.isViewing = true;
    this.modalTitle = 'Detalles del Empleado';
    this.newEmpleado = {
      id: empleado.id,
      nombre: empleado.nombre || '',
      usuario: empleado.usuario || '',
      email: empleado.email || '',
      telefono: (empleado as any).telefono || '',
      password: '',
      categoria_id: empleado.categoria_id,
      estado: empleado.estado,
      foto: empleado.foto || null,
      has_biometric: empleado.has_biometric
    };
    this.showAddModal = true;
    this.stopCamera();
  }

  closeAddModal() {
    this.showAddModal = false;
    this.stopCamera();
  }

  saveEmpleado() {
    if (!this.newEmpleado.nombre || !this.newEmpleado.usuario) {
      alert('Por favor ingresa nombre y usuario.');
      return;
    }

    this.isSaving = true;
    this.cdr.detectChanges();

    // Asegurar que categoria_id sea número
    const empleadoData = {
      ...this.newEmpleado,
      categoria_id: Number(this.newEmpleado.categoria_id)
    };

    // Para creación, siempre usar 'password' como contraseña por defecto
    if (!this.isEditing && (!empleadoData.password || empleadoData.password.trim() === '')) {
      empleadoData.password = 'password';
    }

    // Include the base64 photo directly in the request
    if (this.newEmpleado.foto) {
      empleadoData.foto = this.newEmpleado.foto;
    }

    const request$ = this.isEditing
      ? this.empleadosService.updateEmpleado(empleadoData)
      : this.empleadosService.createEmpleado(empleadoData);

    request$.subscribe({
      next: (res) => {
        this.isSaving = false;
        if (!res.error) {
          this.showAddModal = false;
          this.stopCamera();
          this.showSuccess(this.isEditing ? 'Empleado actualizado exitosamente' : 'Empleado creado exitosamente');
          this.cdr.detectChanges();
          setTimeout(() => { this.fetchData(); }, 100);
        } else {
          alert(res.message || 'Error al guardar empleado');
          this.cdr.detectChanges();
        }
      },
      error: (err) => {
        console.error('Error HTTP:', err);
        const msg = err?.error?.message || 'Error al guardar empleado. Verifica la conexión con el servidor.';
        alert(msg);
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  deleteEmpleado(empleado: Empleado) {
    this.deleteTarget = empleado;
    this.showDeleteModal = true;
    this.cdr.detectChanges();
  }

  closeDeleteModal() {
    this.showDeleteModal = false;
    this.deleteTarget = null;
    this.cdr.detectChanges();
  }

  confirmDelete() {
    if (!this.deleteTarget) return;

    const empleado = this.deleteTarget;
    this.showDeleteModal = false;
    this.deleteTarget = null;
    this.isDeleting = empleado.id;
    this.cdr.detectChanges();

    this.empleadosService.deleteEmpleado(empleado.id).subscribe({
      next: (res) => {
        this.isDeleting = null;
        if (!res.error) {
          this.showSuccess('Empleado eliminado exitosamente');
          this.fetchData();
        } else {
          alert(res.message || 'Error al eliminar empleado');
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al eliminar:', err);
        const msg = err?.error?.message || 'Error al eliminar empleado. Verifica la conexión con el servidor.';
        alert(msg);
        this.isDeleting = null;
        this.cdr.detectChanges();
      }
    });
  }

  showSuccess(message: string) {
    this.successMessage = message;
    this.showSuccessMessage = true;
    this.cdr.detectChanges();
    setTimeout(() => {
      this.showSuccessMessage = false;
      this.cdr.detectChanges();
    }, 3500);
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

    this.filteredLogs = this.logs.filter(l => {
      const matchSearch = (l.nombre?.toLowerCase() || '').includes(this.searchTerm.toLowerCase()) ||
        (l.usuario?.toLowerCase() || '').includes(this.searchTerm.toLowerCase()) ||
        (l.categoria_nombre?.toLowerCase() || '').includes(this.searchTerm.toLowerCase());

      const matchRole = this.selectedRole === 'Todos los roles' || l.categoria_nombre === this.selectedRole;

      return matchSearch && matchRole;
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
      case 'creacion_empleado': return { text: 'Empleado Creado', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400' };
      case 'actualizacion_empleado': return { text: 'Empleado Actualizado', cls: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400' };
      case 'eliminacion_empleado': return { text: 'Empleado Eliminado', cls: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400' };
      default: return { text: estado?.replace('_', ' '), cls: 'bg-slate-100 text-slate-800 dark:bg-slate-900/30 dark:text-slate-400' };
    }
  }

  // --- Logs Modal ---
  openLogsModal() {
    this.showLogsModal = true;
    this.cdr.detectChanges();
  }

  closeLogsModal() {
    this.showLogsModal = false;
    this.cdr.detectChanges();
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('es-ES', { hour: '2-digit', minute: '2-digit' });
  }

  // --- Photo & Camera API ---
  showCamera: boolean = false;
  videoStream: MediaStream | null = null;

  triggerFileInput() {
    const fileInput = document.getElementById('photoInput') as HTMLInputElement;
    if (fileInput) {
      fileInput.click();
    }
  }

  onFileSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        alert('La imagen es demasiado grande. El máximo permitido es 2MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.newEmpleado.foto = e.target.result;
        this.cdr.detectChanges();
      };
      reader.readAsDataURL(file);
    }
  }

  toggleCamera() {
    if (this.showCamera) {
      this.stopCamera();
    } else {
      this.startCamera();
    }
  }

  startCamera() {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ video: true }).then((stream) => {
        this.videoStream = stream;
        this.showCamera = true;
        this.cdr.detectChanges();

        // Timeout to allow the view to add the video element
        setTimeout(() => {
          const videoElement = document.getElementById('cameraVideo') as HTMLVideoElement;
          if (videoElement) {
            videoElement.srcObject = stream;
            videoElement.play();
          }
        }, 100);
      }).catch((err) => {
        console.error('Error al acceder a la cámara:', err);
        alert('No se pudo acceder a la cámara. Revisa los permisos e inténtalo de nuevo.');
      });
    } else {
      alert('Tu navegador no soporta el acceso a la cámara.');
    }
  }

  stopCamera() {
    if (this.videoStream) {
      this.videoStream.getTracks().forEach((track) => track.stop());
      this.videoStream = null;
    }
    this.showCamera = false;
    this.cdr.detectChanges();
  }

  takePhoto() {
    const videoElement = document.getElementById('cameraVideo') as HTMLVideoElement;
    if (videoElement) {
      const canvas = document.createElement('canvas');
      canvas.width = videoElement.videoWidth;
      canvas.height = videoElement.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
        this.newEmpleado.foto = canvas.toDataURL('image/jpeg', 0.8);
        this.stopCamera();
      }
    }
  }

  // --- WebAuthn: Huella ---
  registerHuella(empleadoId: number) {
    if (!this.isHuellaSupported) {
      alert('Tu navegador o dispositivo no soporta el registro de huellas dactilares.');
      return;
    }

    this.isRegisteringHuella = true;
    this.huellaRegistrationError = null;
    this.cdr.detectChanges();

    this.webAuthnService.register(empleadoId).subscribe({
      next: (res) => {
        this.isRegisteringHuella = false;
        if (res.success) {
          this.showSuccess('Huella dactilar registrada correctamente');
          // Actualizar el estado localmente
          if (this.newEmpleado.id === empleadoId) {
            this.newEmpleado.has_biometric = true;
          }
          this.fetchData();
        } else {
          this.huellaRegistrationError = res.message || 'Error al registrar la huella';
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isRegisteringHuella = false;
        console.error('Error in WebAuthn registration:', err);
        
        if (err.name === 'NotAllowedError') {
          this.huellaRegistrationError = 'Operación cancelada o tiempo de espera agotado.';
        } else if (err.name === 'SecurityError' || !window.isSecureContext) {
          this.huellaRegistrationError = 'Error de seguridad: WebAuthn requiere HTTPS o localhost.';
        } else if (err.status === 401 || err.status === 403) {
          this.huellaRegistrationError = 'Sesión expirada o sin permisos. Por favor, recarga la página.';
        } else {
          this.huellaRegistrationError = `Error: ${err.message || 'No se pudo completar el registro biométrico.'}`;
        }
        this.cdr.detectChanges();
      }
    });
  }

}

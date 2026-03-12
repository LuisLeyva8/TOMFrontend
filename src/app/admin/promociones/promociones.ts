import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { PromocionesService, Promocion } from './promociones.service';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-promociones',
  standalone: false,
  templateUrl: './promociones.html',
  styleUrls: ['./promociones.scss']
})
export class Promociones implements OnInit {

  promociones: Promocion[] = [];
  isLoading = true;
  error = '';
  success = '';

  // ── Modal ──────────────────────────────────────────────────────────────────
  showModal = false;
  editando: Promocion | null = null;

  form = {
    titulo: '',
    descripcion: '',
    precio_especial: '' as string | number,
    imagenFile: null as File | null,
    imagenPreview: null as string | null,
    todo_el_dia: true,
    dias_semana: [] as number[],
    hora_inicio: '',
    hora_fin: '',
  };

  // ── Días Helpers ───────────────────────────────────────────────────────────
  diasDisponibles = [
    { value: 1, label: 'Lun' },
    { value: 2, label: 'Mar' },
    { value: 3, label: 'Mié' },
    { value: 4, label: 'Jue' },
    { value: 5, label: 'Vie' },
    { value: 6, label: 'Sáb' },
    { value: 0, label: 'Dom' }
  ];

  toggleDia(diaVal: number): void {
    const idx = this.form.dias_semana.indexOf(diaVal);
    if (idx >= 0) {
      this.form.dias_semana.splice(idx, 1);
    } else {
      this.form.dias_semana.push(diaVal);
    }
  }

  // ── AI Image ───────────────────────────────────────────────────────────────
  aiPrompt = '';
  aiLoading = false;
  aiError = '';
  aiImageUrl: string | null = null;       // URL de la imagen mejorada (blob)
  aiImageFile: File | null = null;        // File blob para subir si se acepta
  aiAccepted = false;                     // Si el admin aceptó la imagen AI

  // ── Saving ─────────────────────────────────────────────────────────────────
  saving = false;

  constructor(
    private svc: PromocionesService,
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.isLoading = true;
    this.svc.getAll().subscribe({
      next: (res) => {
        this.promociones = res.promociones || [];
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.error = 'Error al cargar las promociones.';
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ── Modal helpers ──────────────────────────────────────────────────────────

  abrirNuevo(): void {
    this.editando = null;
    this.form = { 
      titulo: '', descripcion: '', precio_especial: '', 
      imagenFile: null, imagenPreview: null,
      todo_el_dia: true, dias_semana: [], hora_inicio: '', hora_fin: ''
    };
    this.resetAI();
    this.showModal = true;
  }

  abrirEditar(p: Promocion): void {
    this.editando = p;
    this.form = {
      titulo: p.titulo,
      descripcion: p.descripcion,
      precio_especial: p.precio_especial ?? '',
      imagenFile: null,
      imagenPreview: p.imagen_ai_url || p.imagen_url,
      todo_el_dia: p.todo_el_dia ? true : false,
      dias_semana: p.dias_semana ? JSON.parse(p.dias_semana) : [],
      hora_inicio: p.hora_inicio ? p.hora_inicio.substring(0, 5) : '', // HH:mm
      hora_fin: p.hora_fin ? p.hora_fin.substring(0, 5) : '',
    };
    this.resetAI();
    this.showModal = true;
  }

  cerrarModal(): void {
    this.showModal = false;
    this.editando = null;
    this.resetAI();
  }

  onImageSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];
    if (!file) return;
    this.form.imagenFile = file;
    // Preview
    const reader = new FileReader();
    reader.onload = (e) => {
      this.form.imagenPreview = e.target?.result as string;
      this.aiImageUrl = null;
      this.aiAccepted = false;
      this.cdr.detectChanges();
    };
    reader.readAsDataURL(file);
  }

  // ── AI Image Enhancer ──────────────────────────────────────────────────────

  resetAI(): void {
    this.aiPrompt = '';
    this.aiLoading = false;
    this.aiError = '';
    this.aiImageUrl = null;
    this.aiImageFile = null;
    this.aiAccepted = false;
  }

  mejorarConAI(): void {
    if (!this.form.imagenFile && !this.editando?.imagen_url) {
      this.aiError = 'Primero sube una imagen para mejorar.';
      return;
    }
    if (!this.aiPrompt.trim()) {
      this.aiError = 'Escribe qué quieres que la IA agregue o mejore en la imagen.';
      return;
    }

    this.aiLoading = true;
    this.aiError = '';
    this.aiImageUrl = null;
    this.aiImageFile = null;
    this.aiAccepted = false;

    const fd = new FormData();
    if (this.form.imagenFile) {
      fd.append('image', this.form.imagenFile);
    }
    fd.append('prompt', this.aiPrompt);

    const aiUrl = `${environment.api.ai}/api/ai/enhance-image`;

    this.http.post<{ enhanced_url?: string; image_base64?: string; error?: boolean; message?: string }>(aiUrl, fd).subscribe({
      next: (res) => {
        if (res.image_base64) {
          // Response as base64
          this.aiImageUrl = `data:image/png;base64,${res.image_base64}`;
          // Convert base64 to File for later upload
          const byteArr = Uint8Array.from(atob(res.image_base64), c => c.charCodeAt(0));
          const blob = new Blob([byteArr], { type: 'image/png' });
          this.aiImageFile = new File([blob], 'ai_enhanced.png', { type: 'image/png' });
        } else if (res.enhanced_url) {
          this.aiImageUrl = res.enhanced_url;
        } else {
          this.aiError = res.message || 'La IA no pudo mejorar la imagen.';
        }
        this.aiLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.aiError = 'Servicio de IA no disponible. Puedes guardar con la imagen original.';
        this.aiLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  aceptarImagenAI(): void {
    this.aiAccepted = true;
    this.form.imagenPreview = this.aiImageUrl;
  }

  rechazarImagenAI(): void {
    this.aiImageUrl = null;
    this.aiImageFile = null;
    this.aiAccepted = false;
  }

  descargarImagenAI(): void {
    if (!this.aiImageUrl) return;
    const link = document.createElement('a');
    link.href = this.aiImageUrl;
    link.download = `promocion-ai-${Date.now()}.png`;
    link.click();
  }

  // ── Guardar ────────────────────────────────────────────────────────────────

  guardar(): void {
    if (!this.form.titulo.trim()) { this.error = 'El título es requerido.'; return; }
    this.saving = true;
    this.error = '';

    const fd = new FormData();
    fd.append('titulo', this.form.titulo.trim());
    fd.append('descripcion', this.form.descripcion || '');
    if (this.form.precio_especial !== '' && this.form.precio_especial !== null) {
      fd.append('precio_especial', String(this.form.precio_especial));
    }
    if (this.form.imagenFile) {
      fd.append('imagen', this.form.imagenFile);
    }
    if (this.aiAccepted && this.aiImageFile) {
      fd.append('imagen_ai', this.aiImageFile);
    }

    fd.append('todo_el_dia', this.form.todo_el_dia ? '1' : '0');
    if (this.form.dias_semana.length > 0) {
      fd.append('dias_semana', JSON.stringify(this.form.dias_semana));
    }
    if (!this.form.todo_el_dia) {
      if (this.form.hora_inicio) fd.append('hora_inicio', this.form.hora_inicio);
      if (this.form.hora_fin) fd.append('hora_fin', this.form.hora_fin);
    }

    const obs = this.editando
      ? this.svc.actualizar(this.editando.id, fd)
      : this.svc.crear(fd);

    obs.subscribe({
      next: (res) => {
        if (res?.error) {
          this.error = res.message || 'Error al guardar la promoción.';
          this.saving = false;
          this.cdr.detectChanges();
          return;
        }
        this.success = this.editando ? 'Promoción actualizada.' : 'Promoción creada.';
        this.saving = false;
        this.cerrarModal();
        this.cargar();
        setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
      },
      error: (err) => {
        const msg = err?.error?.message || err?.message || 'Error al guardar la promoción.';
        this.error = msg;
        this.saving = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ── Acciones de lista ──────────────────────────────────────────────────────

  aprobar(p: Promocion): void {
    this.svc.aprobar(p.id).subscribe({
      next: (res) => {
        if (res?.error) { this.showError(res.message || 'Error al aprobar.'); return; }
        p.estado = 'aprobada';
        this.showSuccess('Promoción aprobada ✓');
      },
      error: (err) => this.showError(err?.error?.message || 'Error al aprobar.')
    });
  }

  toggleVisible(p: Promocion): void {
    const nuevo: 0 | 1 = p.visible_mesero ? 0 : 1;
    this.svc.toggleVisible(p.id, nuevo).subscribe({
      next: (res) => {
        if (res?.error) { this.showError(res.message || 'Error al cambiar visibilidad.'); return; }
        p.visible_mesero = nuevo;
        this.showSuccess(nuevo ? 'Ahora visible para el mesero.' : 'Ocultado al mesero.');
      },
      error: (err) => this.showError(err?.error?.message || 'Error al cambiar visibilidad.')
    });
  }

  eliminar(p: Promocion): void {
    if (!confirm(`¿Eliminar la promoción "${p.titulo}"?`)) return;
    this.svc.eliminar(p.id).subscribe({
      next: (res) => {
        if (res?.error) { this.showError(res.message || 'Error al eliminar.'); return; }
        this.promociones = this.promociones.filter(x => x.id !== p.id);
        this.showSuccess('Promoción eliminada.');
      },
      error: (err) => this.showError(err?.error?.message || 'Error al eliminar.')
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  formatPrecio(n: number | null): string {
    if (n === null || n === undefined) return '';
    return '$' + Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  private showSuccess(msg: string): void {
    this.success = msg;
    this.error = '';
    this.cdr.detectChanges();
    setTimeout(() => { this.success = ''; this.cdr.detectChanges(); }, 3000);
  }

  private showError(msg: string): void {
    this.error = msg;
    this.cdr.detectChanges();
    setTimeout(() => { this.error = ''; this.cdr.detectChanges(); }, 4000);
  }
}

import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { PromocionesService, Promocion } from './promociones.service';
import { GrupoModificador } from '../products/products.service';
import { DraftGrupoOpcionales } from '../products/products';
import { environment } from '../../../environments/environment';

function buildImgUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) return path;
  const host = window.location.hostname;
  if (environment.production || host.includes('.ms') || host.includes('.com')) {
    return `/storage/${path}`;
  }
  return `${environment.apiUrl}/storage/${path}`;
}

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

  // ── Opcionales ─────────────────────────────────────────────────────────────
  /** Grupos en borrador (modo crear: se guardan junto con la promoción) */
  draftGroups: DraftGrupoOpcionales[] = [];
  /** Grupos existentes (modo editar: cambios directos contra la API) */
  grupos: GrupoModificador[] = [];
  gruposLoading = false;
  newOption: { [grupoId: number]: { nombre: string; precio_extra: number | null; por_defecto: boolean } } = {};
  newGroupName = '';
  newGroupMultiple = true;

  // ── Saving ─────────────────────────────────────────────────────────────────
  saving = false;

  imgUrl(path: string | null | undefined): string | null {
    return buildImgUrl(path);
  }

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
    this.draftGroups = [];
    this.grupos = [];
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
      imagenPreview: buildImgUrl(p.imagen_ai) || buildImgUrl(p.imagen),
      todo_el_dia: p.todo_el_dia ? true : false,
      dias_semana: Array.isArray(p.dias_semana) ? [...p.dias_semana] : [],
      hora_inicio: p.hora_inicio ? p.hora_inicio.substring(0, 5) : '',
      hora_fin: p.hora_fin ? p.hora_fin.substring(0, 5) : '',
    };
    this.draftGroups = [];
    this.resetAI();
    this.showModal = true;
    this.cargarOpcionales(p.id);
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
      next: async (res) => {
        if (res?.error) {
          this.error = res.message || 'Error al guardar la promoción.';
          this.saving = false;
          this.cdr.detectChanges();
          return;
        }
        if (!this.editando && res?.id) {
          try {
            await this.guardarOpcionalesDraft(res.id);
          } catch (e: any) {
            this.showError('La promoción se creó, pero hubo un error al guardar los opcionales: ' + (e?.message || 'error desconocido'));
          }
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

  // ── Opcionales: borrador (modo crear) ─────────────────────────────────────

  addDraftGroup(): void {
    this.draftGroups.push({ nombre: '', seleccion_multiple: true, modificadores: [] });
  }

  removeDraftGroup(index: number): void {
    this.draftGroups.splice(index, 1);
  }

  addDraftModifier(grupo: DraftGrupoOpcionales): void {
    grupo.modificadores.push({ nombre: '', precio_extra: null, por_defecto: false });
  }

  removeDraftModifier(grupo: DraftGrupoOpcionales, index: number): void {
    grupo.modificadores.splice(index, 1);
  }

  private async guardarOpcionalesDraft(promoId: number): Promise<void> {
    for (const grupo of this.draftGroups) {
      const opciones = grupo.modificadores.filter(m => m.nombre.trim());
      if (!grupo.nombre.trim() || opciones.length === 0) continue;
      const res = await firstValueFrom(this.svc.createGrupoModificador(promoId, {
        nombre: grupo.nombre.trim(),
        seleccion_multiple: grupo.seleccion_multiple
      }));
      if (res?.error || !res?.id) throw new Error(res?.message || `No se pudo crear el grupo "${grupo.nombre}"`);
      for (const m of opciones) {
        const r = await firstValueFrom(this.svc.createModificador(res.id, {
          nombre: m.nombre.trim(),
          precio_extra: m.precio_extra || 0,
          por_defecto: m.por_defecto
        }));
        if (r?.error) throw new Error(r?.message || `No se pudo crear la opción "${m.nombre}"`);
      }
    }
  }

  // ── Opcionales: gestión en vivo (modo editar) ──────────────────────────────

  cargarOpcionales(promoId: number): void {
    this.gruposLoading = true;
    this.grupos = [];
    this.newOption = {};
    this.newGroupName = '';
    this.newGroupMultiple = true;
    this.svc.getModificadores(promoId).subscribe({
      next: (res) => {
        if (!res.error) {
          this.grupos = res.grupos;
          this.grupos.forEach(g => {
            if (!this.newOption[g.id]) {
              this.newOption[g.id] = { nombre: '', precio_extra: null, por_defecto: false };
            }
          });
        }
        this.gruposLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.gruposLoading = false;
        this.showError('Error al cargar los opcionales de la promoción.');
      }
    });
  }

  crearGrupo(): void {
    if (!this.editando || !this.newGroupName.trim()) return;
    this.svc.createGrupoModificador(this.editando.id, {
      nombre: this.newGroupName.trim(),
      seleccion_multiple: this.newGroupMultiple
    }).subscribe({
      next: (res) => {
        if (res?.error) { this.showError(res.message || 'Error al crear el grupo.'); return; }
        this.newGroupName = '';
        this.newGroupMultiple = true;
        this.cargarOpcionales(this.editando!.id);
      },
      error: () => this.showError('Error al crear el grupo de opcionales.')
    });
  }

  eliminarGrupo(grupo: GrupoModificador): void {
    if (!this.editando) return;
    if (!confirm(`¿Eliminar el grupo "${grupo.nombre}" y todas sus opciones?`)) return;
    this.svc.deleteGrupoModificador(grupo.id).subscribe({
      next: () => this.cargarOpcionales(this.editando!.id),
      error: () => this.showError('Error al eliminar el grupo.')
    });
  }

  toggleGrupoMultiple(grupo: GrupoModificador): void {
    const nuevo = !grupo.seleccion_multiple;
    grupo.seleccion_multiple = nuevo;
    this.svc.updateGrupoModificador(grupo.id, { seleccion_multiple: nuevo }).subscribe({
      next: () => { if (this.editando) this.cargarOpcionales(this.editando.id); },
      error: () => {
        grupo.seleccion_multiple = !nuevo;
        this.showError('Error al actualizar el grupo.');
      }
    });
  }

  agregarOpcion(grupo: GrupoModificador): void {
    const form = this.newOption[grupo.id];
    if (!this.editando || !form || !form.nombre.trim()) return;
    this.svc.createModificador(grupo.id, {
      nombre: form.nombre.trim(),
      precio_extra: form.precio_extra || 0,
      por_defecto: form.por_defecto
    }).subscribe({
      next: (res) => {
        if (res?.error) { this.showError(res.message || 'Error al crear la opción.'); return; }
        this.newOption[grupo.id] = { nombre: '', precio_extra: null, por_defecto: false };
        this.cargarOpcionales(this.editando!.id);
      },
      error: () => this.showError('Error al crear la opción.')
    });
  }

  toggleOpcionDefecto(mod: { id: number; por_defecto: boolean }): void {
    this.svc.updateModificador(mod.id, { por_defecto: !mod.por_defecto }).subscribe({
      next: () => { if (this.editando) this.cargarOpcionales(this.editando.id); },
      error: () => this.showError('Error al actualizar la opción.')
    });
  }

  eliminarOpcion(mod: { id: number; nombre: string }): void {
    if (!this.editando) return;
    if (!confirm(`¿Eliminar la opción "${mod.nombre}"?`)) return;
    this.svc.deleteModificador(mod.id).subscribe({
      next: () => this.cargarOpcionales(this.editando!.id),
      error: () => this.showError('Error al eliminar la opción.')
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

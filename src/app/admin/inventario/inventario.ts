import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import {
    InventarioService,
    ItemInventario,
    MovimientoInventario,
    StatsInventario,
    FiltrosInventario,
} from './inventario.service';

type ModalTipo = 'crear' | 'editar' | 'movimiento' | 'historial' | 'eliminar' | null;
type TipoMovimiento = 'entrada' | 'salida' | 'ajuste';

@Component({
    selector: 'app-inventario',
    standalone: false,
    templateUrl: './inventario.html',
    styleUrl: './inventario.scss',
})
export class Inventario implements OnInit, OnDestroy {

    // ── Estado UI ──────────────────────────────────────────────────────────────
    isLoading = false;
    modalActivo: ModalTipo = null;
    error = '';
    successMsg = '';

    // ── Datos ──────────────────────────────────────────────────────────────────
    items: ItemInventario[] = [];
    categorias: string[] = [];
    historial: MovimientoInventario[] = [];
    stats: StatsInventario = { total_items: 0, total_valor: 0, stock_critico: 0, stock_bajo: 0 };

    // ── Filtros ────────────────────────────────────────────────────────────────
    buscar = '';
    categoria = '';

    // ── Formulario crear / editar ──────────────────────────────────────────────
    form: Partial<ItemInventario> = {};
    formSubmitting = false;

    // ── Item seleccionado (para operaciones) ───────────────────────────────────
    itemSeleccionado: ItemInventario | null = null;

    // ── Formulario de movimiento ───────────────────────────────────────────────
    movForm = {
        tipo_movimiento: 'entrada' as TipoMovimiento,
        cantidad: 0,
        motivo: '',
        documento_referencia: '',
    };
    movSubmitting = false;

    // ── ID a eliminar ──────────────────────────────────────────────────────────
    eliminarId: number | null = null;

    // ── Búsqueda reactiva ──────────────────────────────────────────────────────
    private buscarSubject = new Subject<string>();
    private destroy$ = new Subject<void>();

    // ── Unidades predefinidas ──────────────────────────────────────────────────
    readonly unidades = ['kg', 'g', 'l', 'ml', 'unidad', 'pieza', 'piezas', 'paquete', 'caja', 'botella', 'botellas', 'lata', 'latas', 'porción', 'porciones'];

    constructor(
        private inventarioService: InventarioService,
        private cdr: ChangeDetectorRef,
    ) { }

    ngOnInit(): void {
        this.cargarCategorias();
        this.cargarItems();

        // Búsqueda con debounce
        this.buscarSubject.pipe(
            debounceTime(350),
            distinctUntilChanged(),
            takeUntil(this.destroy$),
        ).subscribe(() => this.cargarItems());
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }

    // ── Carga de datos ─────────────────────────────────────────────────────────

    cargarItems(): void {
        this.isLoading = true;
        this.error = '';

        const filtros: FiltrosInventario = {};
        if (this.buscar) filtros.buscar = this.buscar;
        if (this.categoria) filtros.categoria = this.categoria;

        this.inventarioService.getItems(filtros).subscribe({
            next: (resp) => {
                this.isLoading = false;
                if (resp.success) {
                    this.items = resp.items;
                    this.stats = resp.stats;
                } else {
                    this.error = 'Error al cargar el inventario.';
                }
                this.cdr.detectChanges();
            },
            error: () => {
                this.isLoading = false;
                this.error = 'No se pudo conectar con el servidor.';
                this.cdr.detectChanges();
            },
        });
    }

    cargarCategorias(): void {
        this.inventarioService.getCategorias().subscribe({
            next: (resp) => { if (resp.success) this.categorias = resp.categorias; },
        });
    }

    // ── Filtros ────────────────────────────────────────────────────────────────

    onBuscarChange(valor: string): void {
        this.buscar = valor;
        this.buscarSubject.next(valor);
    }

    onCategoriaChange(): void {
        this.cargarItems();
    }

    limpiarFiltros(): void {
        this.buscar = '';
        this.categoria = '';
        this.cargarItems();
    }

    // ── Modales ────────────────────────────────────────────────────────────────

    abrirModalCrear(): void {
        this.form = {
            nombre: '', descripcion: '', cantidad: 0,
            unidad_medida: '', precio_unitario: 0,
            categoria: '', stock_minimo: 5,
            proveedor: '', codigo: '', ubicacion: '',
            fecha_caducidad: '', vincular_stock: false,
        };
        this.modalActivo = 'crear';
    }

    abrirModalEditar(item: ItemInventario): void {
        this.form = { ...item };
        this.modalActivo = 'editar';
    }

    abrirModalMovimiento(item: ItemInventario, tipo: TipoMovimiento): void {
        this.itemSeleccionado = item;
        this.movForm = { tipo_movimiento: tipo, cantidad: 0, motivo: '', documento_referencia: '' };
        this.modalActivo = 'movimiento';
    }

    abrirModalHistorial(item: ItemInventario): void {
        this.itemSeleccionado = item;
        this.historial = [];
        this.modalActivo = 'historial';
        this.isLoading = true;
        this.inventarioService.getHistorial(item.id).subscribe({
            next: (resp) => {
                this.isLoading = false;
                if (resp.success) this.historial = resp.movimientos;
                this.cdr.detectChanges();
            },
            error: () => { this.isLoading = false; this.cdr.detectChanges(); },
        });
    }

    abrirModalEliminar(item: ItemInventario): void {
        this.itemSeleccionado = item;
        this.eliminarId = item.id;
        this.modalActivo = 'eliminar';
    }

    cerrarModal(): void {
        this.modalActivo = null;
        this.itemSeleccionado = null;
        this.formSubmitting = false;
        this.movSubmitting = false;
    }

    // ── CRUD ───────────────────────────────────────────────────────────────────

    guardarItem(): void {
        if (!this.form.nombre || !this.form.unidad_medida || !this.form.categoria) {
            this.mostrarError('Nombre, unidad de medida y categoría son obligatorios.');
            return;
        }
        this.formSubmitting = true;

        const op$ = this.modalActivo === 'crear'
            ? this.inventarioService.crear(this.form)
            : this.inventarioService.editar(this.form as ItemInventario & { id: number });

        op$.subscribe({
            next: (resp) => {
                this.formSubmitting = false;
                if (resp.success) {
                    this.mostrarExito(resp.message ?? 'Guardado correctamente');
                    this.cerrarModal();
                    this.cargarItems();
                    this.cargarCategorias(); // categs puede haber cambiado
                } else {
                    this.mostrarError(resp.message ?? 'Error al guardar.');
                }
                this.cdr.detectChanges();
            },
            error: (err) => {
                this.formSubmitting = false;
                this.mostrarError(err?.error?.message ?? 'Error de conexión.');
                this.cdr.detectChanges();
            },
        });
    }

    confirmarEliminar(): void {
        if (!this.eliminarId) return;
        this.formSubmitting = true;
        this.inventarioService.eliminar(this.eliminarId).subscribe({
            next: (resp) => {
                this.formSubmitting = false;
                if (resp.success) {
                    this.mostrarExito('Artículo eliminado correctamente.');
                    this.cerrarModal();
                    this.cargarItems();
                } else {
                    this.mostrarError(resp.message ?? 'Error al eliminar.');
                }
                this.cdr.detectChanges();
            },
            error: () => {
                this.formSubmitting = false;
                this.mostrarError('Error de conexión.');
                this.cdr.detectChanges();
            },
        });
    }

    registrarMovimiento(): void {
        if (!this.movForm.cantidad || this.movForm.cantidad <= 0) {
            this.mostrarError('La cantidad debe ser mayor a 0.');
            return;
        }
        if (!this.movForm.motivo.trim()) {
            this.mostrarError('El motivo es obligatorio.');
            return;
        }
        if (!this.itemSeleccionado) return;

        this.movSubmitting = true;
        this.inventarioService.registrarMovimiento({
            inventario_id: this.itemSeleccionado.id,
            tipo_movimiento: this.movForm.tipo_movimiento,
            cantidad: this.movForm.cantidad,
            motivo: this.movForm.motivo,
            documento_referencia: this.movForm.documento_referencia,
        }).subscribe({
            next: (resp) => {
                this.movSubmitting = false;
                if (resp.success) {
                    this.mostrarExito('Movimiento registrado correctamente.');
                    this.cerrarModal();
                    this.cargarItems();
                } else {
                    this.mostrarError(resp.message ?? 'Error al registrar movimiento.');
                }
                this.cdr.detectChanges();
            },
            error: (err) => {
                this.movSubmitting = false;
                this.mostrarError(err?.error?.message ?? 'Error de conexión.');
                this.cdr.detectChanges();
            },
        });
    }

    toggleVincularStock(item: ItemInventario): void {
        const nuevoEstado = !item.vincular_stock;
        this.inventarioService.editar({ ...item, vincular_stock: nuevoEstado }).subscribe({
            next: (resp) => {
                if (resp.success) {
                    item.vincular_stock = nuevoEstado;
                    this.mostrarExito(`Vínculo de stock ${nuevoEstado ? 'activado' : 'desactivado'}.`);
                } else {
                    this.mostrarError('Error al actualizar vínculo de stock.');
                }
                this.cdr.detectChanges();
            },
            error: () => {
                this.mostrarError('Error de conexión.');
                this.cdr.detectChanges();
            }
        });
    }

    // ── Helpers ────────────────────────────────────────────────────────────────

    getNivelStock(item: ItemInventario): 'critico' | 'bajo' | 'normal' {
        if (item.cantidad <= item.stock_minimo * 0.5) return 'critico';
        if (item.cantidad <= item.stock_minimo) return 'bajo';
        return 'normal';
    }

    getValorTotal(item: ItemInventario): number {
        return item.cantidad * item.precio_unitario;
    }

    formatNumero(n: number | string | undefined | null): string {
        const v = Number(n ?? 0);
        return isNaN(v) ? '0.00' : v.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    formatFecha(f: string): string {
        if (!f) return '-';
        try { return new Date(f).toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
        catch { return f; }
    }

    get totalValorInventario(): number {
        return this.items.reduce((s, i) => s + this.getValorTotal(i), 0);
    }

    private mostrarExito(msg: string): void {
        this.error = '';
        this.successMsg = msg;
        setTimeout(() => { this.successMsg = ''; this.cdr.detectChanges(); }, 4000);
    }

    private mostrarError(msg: string): void {
        this.successMsg = '';
        this.error = msg;
        setTimeout(() => { this.error = ''; this.cdr.detectChanges(); }, 5000);
    }
}

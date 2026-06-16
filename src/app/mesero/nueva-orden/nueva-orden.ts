import { Component, OnInit, ChangeDetectorRef, NgZone } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MeseroService, ModificadorMesero, Producto, PromocionMesero } from '../mesero.service';
import { AiService, MenuRecommendationResponse } from '../../admin/ai.service';
import { environment } from '../../../environments/environment';
import { catchError } from 'rxjs/operators';
import { of } from 'rxjs';


interface ItemCarrito {
    producto: Producto;
    cantidad: number;
    modificadores: ModificadorMesero[];
    notas: string;
    mostrarNotas?: boolean;
}

@Component({
    selector: 'app-nueva-orden',
    standalone: false,
    templateUrl: './nueva-orden.html',
    styleUrls: ['./nueva-orden.scss']
})
export class NuevaOrden implements OnInit {
    mesa = '';
    comentarios = '';

    /** Si viene con orden_id, estamos en modo "agregar productos a orden existente" */
    modoAgregar = false;
    ordenId: number | null = null;

    productos: Producto[] = [];
    categorias: string[] = [];
    categoriaActiva = '';
    busqueda = '';

    carrito: ItemCarrito[] = [];
    isLoading = true;
    enviando = false;
    error = '';
    success = '';

    // ── Promociones ──────────────────────────────────────
    /** Promos mapped as pseudo-Producto so they live inside the existing product grid */
    private promoMap = new Map<number, PromocionMesero>(); // pseudo id -> promo
    private readonly PROMO_ID_OFFSET = 90000; // avoids clashes with real producto ids

    // ── AI ──────────────────────────────────────────────
    aiEnabled = environment.features.ai_menu;
    aiLoading = false;
    aiResult: MenuRecommendationResponse | null = null;
    aiError = '';

    constructor(
        private route: ActivatedRoute,
        public router: Router,
        private meseroService: MeseroService,
        private aiService: AiService,
        private cdr: ChangeDetectorRef,
        private ngZone: NgZone
    ) { }

    ngOnInit(): void {
        const ordenIdParam = this.route.snapshot.queryParamMap.get('orden_id');
        if (ordenIdParam) {
            this.modoAgregar = true;
            this.ordenId = +ordenIdParam;
        } else {
            this.mesa = this.route.snapshot.queryParamMap.get('mesa') || '';
        }
        this.loadProductos();
    }

    loadPromociones(): void {
        this.meseroService.getPromociones().subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    if (!res.error && res.promociones?.length) {
                        this.promoMap.clear();
                        const promoProductos: Producto[] = res.promociones.map(p => {
                            const pid = this.PROMO_ID_OFFSET + p.id;
                            this.promoMap.set(pid, p);
                            return {
                                id: pid,
                                nombre: p.titulo,
                                descripcion: p.descripcion || '',
                                precio: parseFloat(String(p.precio_especial ?? 0)),
                                categoria: 'Promociones',
                                imagen_path: p.imagen_ai_url || p.imagen_url || null,
                                habilitado: 1,
                                grupos_modificadores: p.grupos_modificadores || []
                            } as Producto;
                        });

                        // Append promos to the product list
                        this.productos = [...this.productos, ...promoProductos];
                        // Insert 'Promociones' at beginning of tabs if not there
                        if (!this.categorias.includes('Promociones')) {
                            this.categorias = ['Promociones', ...this.categorias];
                            // Keep current tab; if nothing was selected start on Promociones
                            if (!this.categoriaActiva) this.categoriaActiva = 'Promociones';
                        }
                        this.cdr.detectChanges();
                    }
                });
            },
            error: () => { } // silencioso
        });
    }

    isPromo(producto: Producto): boolean {
        return producto.id >= this.PROMO_ID_OFFSET;
    }

    loadProductos(): void {
        this.isLoading = true;
        this.meseroService.getProductos().subscribe({
            next: (res) => {
                this.ngZone.run(() => {
                    if (!res.error) {
                        this.productos = res.productos;
                        const seen = new Set<string>();
                        this.categorias = res.categorias.filter((c: string) => {
                            const key = c.toLowerCase();
                            if (seen.has(key)) return false;
                            seen.add(key);
                            return true;
                        });
                        this.categoriaActiva = this.categorias[0] || '';
                    }
                    this.isLoading = false;
                    this.cdr.detectChanges();
                    // Load promos AFTER products are set, to avoid race condition
                    this.loadPromociones();
                });
            },
            error: () => {

                this.error = 'Error al cargar el menú';
                this.isLoading = false;
                this.cdr.detectChanges();

            }
        });
    }

    // ── Modificadores ────────────────────────────────────
    /** Producto pendiente de confirmar opciones en el modal de modificadores */
    modifierProducto: Producto | null = null;
    modifierSeleccion = new Set<number>();

    tieneModificadores(producto: Producto): boolean {
        return !!producto.grupos_modificadores && producto.grupos_modificadores.length > 0;
    }

    abrirModificadores(producto: Producto): void {
        this.modifierProducto = producto;
        this.modifierSeleccion = new Set<number>();
        for (const grupo of producto.grupos_modificadores || []) {
            for (const mod of grupo.modificadores) {
                if (mod.por_defecto) this.modifierSeleccion.add(mod.id);
            }
        }
    }

    cerrarModificadores(): void {
        this.modifierProducto = null;
    }

    toggleModificador(grupoId: number, mod: ModificadorMesero): void {
        const grupo = this.modifierProducto?.grupos_modificadores?.find(g => g.id === grupoId);
        if (!grupo) return;
        if (this.modifierSeleccion.has(mod.id)) {
            this.modifierSeleccion.delete(mod.id);
            return;
        }
        if (!grupo.seleccion_multiple) {
            // Selección única: deselecciona las demás opciones del grupo
            grupo.modificadores.forEach(m => this.modifierSeleccion.delete(m.id));
        }
        this.modifierSeleccion.add(mod.id);
    }

    isModificadorSeleccionado(modId: number): boolean {
        return this.modifierSeleccion.has(modId);
    }

    get modifierExtra(): number {
        if (!this.modifierProducto) return 0;
        let extra = 0;
        for (const grupo of this.modifierProducto.grupos_modificadores || []) {
            for (const mod of grupo.modificadores) {
                if (this.modifierSeleccion.has(mod.id)) extra += mod.precio_extra || 0;
            }
        }
        return extra;
    }

    confirmarModificadores(): void {
        if (!this.modifierProducto) return;
        const producto = this.modifierProducto;
        const seleccion: ModificadorMesero[] = [];
        for (const grupo of producto.grupos_modificadores || []) {
            for (const mod of grupo.modificadores) {
                if (this.modifierSeleccion.has(mod.id)) seleccion.push(mod);
            }
        }
        this.pushCarrito(producto, seleccion);
        this.modifierProducto = null;
    }

    // ── Carrito ──────────────────────────────────────────
    precioUnitario(item: ItemCarrito): number {
        return item.producto.precio + item.modificadores.reduce((s, m) => s + (m.precio_extra || 0), 0);
    }

    private mismaConfiguracion(item: ItemCarrito, modificadores: ModificadorMesero[]): boolean {
        if (item.notas) return false;
        if (item.modificadores.length !== modificadores.length) return false;
        const ids = new Set(item.modificadores.map(m => m.id));
        return modificadores.every(m => ids.has(m.id));
    }

    private pushCarrito(producto: Producto, modificadores: ModificadorMesero[]): void {
        const idx = this.carrito.findIndex(
            c => c.producto.id === producto.id && this.mismaConfiguracion(c, modificadores)
        );
        if (idx >= 0) {
            this.carrito[idx].cantidad++;
        } else {
            this.carrito.push({ producto, cantidad: 1, modificadores, notas: '' });
        }
    }

    agregarAlCarrito(producto: Producto): void {
        if (this.tieneModificadores(producto)) {
            this.abrirModificadores(producto);
            return;
        }
        this.pushCarrito(producto, []);
    }

    incrementarItem(idx: number): void {
        if (this.carrito[idx]) {
            this.carrito[idx].cantidad++;
        }
    }

    decrementarItem(idx: number): void {
        const item = this.carrito[idx];
        if (!item) return;

        if (item.cantidad <= 1) {
            this.carrito.splice(idx, 1);
        } else {
            item.cantidad--;
        }
    }

    decrementar(producto: Producto): void {
        const idx = this.carrito.findIndex(c => c.producto.id === producto.id);
        if (idx < 0) return;
        this.decrementarItem(idx);
    }

    eliminarDelCarrito(idx: number): void {
        this.carrito.splice(idx, 1);
    }

    separarPlato(idx: number): void {
        const item = this.carrito[idx];
        if (!item || item.cantidad <= 1) return;
        item.cantidad--;
        this.carrito.splice(idx + 1, 0, {
            producto: item.producto,
            cantidad: 1,
            modificadores: [...item.modificadores],
            notas: item.notas
        });
    }

    getCantidad(producto: Producto): number {
        return this.carrito
            .filter(c => c.producto.id === producto.id)
            .reduce((acc, item) => acc + item.cantidad, 0);
    }

    // ── Filtros ──────────────────────────────────────────
    get productosFiltrados(): Producto[] {
        let lista = this.productos;
        if (this.categoriaActiva) {
            lista = lista.filter(p => p.categoria?.toLowerCase() === this.categoriaActiva.toLowerCase());
        }
        if (this.busqueda.trim()) {
            const q = this.busqueda.toLowerCase();
            lista = lista.filter(p =>
                p.nombre.toLowerCase().includes(q) ||
                p.descripcion?.toLowerCase().includes(q)
            );
        }
        return lista;
    }

    // ── Totales ──────────────────────────────────────────
    get totalItems(): number {
        return this.carrito.reduce((s, c) => s + c.cantidad, 0);
    }

    get totalMonto(): number {
        return this.carrito.reduce((s, c) => s + this.precioUnitario(c) * c.cantidad, 0);
    }

    // ── Enviar ───────────────────────────────────────────
    confirmarOrden(): void {
        if (this.carrito.length === 0 || this.enviando) return;
        this.enviando = true;
        this.error = '';

        const items = this.carrito.map(c => {
            const notas = c.notas?.trim() || undefined;
            if (this.isPromo(c.producto)) {
                // Promotion item: send promo_id (real promo ID without offset)
                return {
                    promo_id: c.producto.id - this.PROMO_ID_OFFSET,
                    cantidad: c.cantidad,
                    modificadores: c.modificadores.map(m => m.id),
                    notas
                };
            }
            return {
                producto_id: c.producto.id,
                cantidad: c.cantidad,
                modificadores: c.modificadores.map(m => m.id),
                notas
            };
        });

        const handleError = (msg: string) => {
            this.ngZone.run(() => {
                this.error = msg;
                this.enviando = false;
                this.cdr.detectChanges();
            });
        };

        const handleSuccess = (label: string) => {
            this.ngZone.run(() => {
                this.success = label;
                this.carrito = [];
                this.enviando = false;
                this.cdr.detectChanges();
                setTimeout(() => {
                    this.router.navigate(['/mesero/mesas']);
                }, 600);
            });
        };

        if (this.modoAgregar && this.ordenId) {
            // Modo agregar: añadir items a orden existente
            this.meseroService.agregarItems(this.ordenId, items)
                .subscribe({
                    next: (res: any) => {
                        this.ngZone.run(() => {
                            if (res && res.error) {
                                handleError(res.message || 'Error al agregar los productos');
                            } else {
                                handleSuccess(`¡Productos agregados! Nuevo total: ${this.formatMonto(res?.total ?? 0)}`);
                            }
                        });
                    },
                    error: () => handleError('Error de conexión al agregar productos')
                });
        } else {
            // Modo normal: crear nueva orden
            if (!this.mesa) { this.enviando = false; return; }
            this.meseroService.crearOrden({ mesa: this.mesa, comentarios: this.comentarios, items })
                .subscribe({
                    next: (res: any) => {
                        this.ngZone.run(() => {
                            if (res && res.error) {
                                handleError(res.message || 'Error al crear la orden');
                            } else {
                                handleSuccess(`¡Orden #${res?.orden_id} creada! Total: ${this.formatMonto(res?.total ?? 0)}`);
                            }
                        });
                    },
                    error: () => handleError('Error de conexión al crear orden')
                });
        }
    }

    // ── AI Recomendaciones ───────────────────────────────
    pedirRecomendacionesAI(): void {
        if (!this.aiEnabled || this.carrito.length === 0 || this.aiLoading) return;

        this.aiLoading = true;
        this.aiError = '';
        this.aiResult = null;

        const ordered_items = this.carrito.map(c => ({
            nombre: c.producto.nombre,
            precio: c.producto.precio,
            cantidad: c.cantidad
        }));

        const available_products = this.productos.map(p => ({
            nombre: p.nombre,
            precio: p.precio,
            categoria: p.categoria,
            descripcion: p.descripcion
        }));

        this.aiService.getMenuRecommendations({
            ordered_items,
            available_products
        }).subscribe({
            next: (res) => {

                this.aiResult = res;
                this.aiLoading = false;
                this.cdr.detectChanges();

            },
            error: (err) => {

                this.aiError = 'Error al consultar IA de menú.';
                this.aiLoading = false;
                this.cdr.detectChanges();

            }
        });
    }

    limpiarAI(): void {
        this.aiResult = null;
        this.aiError = '';
    }

    agregarRecomendacion(nombre: string): void {
        this.aiError = ''; // Limpiar mensaje previo si lo hubiera
        const prod = this.productos.find(p => p.nombre.toLowerCase() === nombre.toLowerCase());
        if (prod) {
            this.agregarAlCarrito(prod);
        } else {
            console.warn(`Producto no encontrado exactamente: ${nombre}. Buscando coincidencias parciales...`);
            const approx = this.productos.find(p => p.nombre.toLowerCase().includes(nombre.toLowerCase()) || nombre.toLowerCase().includes(p.nombre.toLowerCase()));
            if (approx) {
                this.agregarAlCarrito(approx);
            } else {

                this.aiError = `No se pudo añadir "${nombre}" al carrito. Búscalo manualmente en el menú.`;

            }
        }
    }

    // ── Helpers ──────────────────────────────────────────
    formatMonto(n: any): string {
        const val = Number(n) || 0;
        return '$' + val.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }

    getCategoriaIcon(cat: string): string {
        const c = cat?.toLowerCase();
        if (c === 'promociones') return 'local_offer';
        if (c === 'bebida' || c === 'refresco') return 'local_bar';
        if (c === 'postre') return 'cake';
        if (c === 'comida') return 'restaurant';
        if (c === 'combo') return 'lunch_dining';
        return 'category';
    }
}

import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ProductsService, Product, GrupoModificador } from './products.service';
import { AiService, WasteAlertResponse } from '../ai.service';
import { InventarioService } from '../inventario/inventario.service';
import { environment } from '../../../environments/environment';

/** Grupo de opcionales definido en el formulario de nuevo producto (aún sin guardar). */
export interface DraftGrupoOpcionales {
    nombre: string;
    seleccion_multiple: boolean;
    modificadores: { nombre: string; precio_extra: number | null; por_defecto: boolean }[];
}

@Component({
    selector: 'app-products',
    templateUrl: './products.html',
    standalone: false
})
export class Products implements OnInit {
    productos: Product[] = [];
    categorias: string[] = [];
    filteredProductos: Product[] = [];

    isLoading = true;
    error = '';
    searchQuery = '';
    activeCategory = 'todos';

    showAddModal = false;

    newProduct: Partial<Product> = {
        nombre: '',
        descripcion: '',
        precio: null as any,
        categoria: ''
    };

    isEditing = false;
    isSaving = false;

    showCatDropdown = false;

    get filteredCategorias(): string[] {
        const q = (this.newProduct.categoria || '').toLowerCase();
        return this.categorias.filter(c => c.toLowerCase().includes(q));
    }

    selectCategoria(cat: string) {
        this.newProduct.categoria = cat;
        this.showCatDropdown = false;
    }

    hideCatDropdown() {
        setTimeout(() => this.showCatDropdown = false, 150);
    }

    selectedImageFile: File | null = null;
    imagePreviewUrl: string | null = null;

    // AI Specials
    showAiSpecialsModal = false;
    aiWasteLoading = false;
    aiWasteResult: WasteAlertResponse | null = null;
    aiMenuAddingId: number | null = null;
    recipeCustomTime: { [key: number]: number } = {};

    // Opcionales en formulario de nuevo producto (se guardan junto con el producto)
    draftGroups: DraftGrupoOpcionales[] = [];

    // Modificadores
    showModifiersModal = false;
    modifiersProduct: Product | null = null;
    modifierGroups: GrupoModificador[] = [];
    modifiersLoading = false;
    newGroupName = '';
    newGroupMultiple = true;
    newModifier: { [grupoId: number]: { nombre: string; precio_extra: number | null; por_defecto: boolean } } = {};

    // Confirmation Modal State
    showConfirmModal = false;
    confirmModalTitle = '';
    confirmModalMessage = '';
    confirmModalAction: () => void = () => { };

    requestConfirmation(title: string, message: string, action: () => void) {
        this.confirmModalTitle = title;
        this.confirmModalMessage = message;
        this.confirmModalAction = action;
        this.showConfirmModal = true;
    }

    executeConfirmation() {
        if (this.confirmModalAction) {
            this.confirmModalAction();
        }
        this.showConfirmModal = false;
    }

    closeConfirmation() {
        this.showConfirmModal = false;
    }

    constructor(
        private productsService: ProductsService,
        private cdr: ChangeDetectorRef,
        private aiService: AiService,
        private inventarioService: InventarioService
    ) { }

    get aiEnabled(): boolean {
        return this.aiService.wasteEnabled;
    }

    ngOnInit() {
        this.loadProducts();
    }

    loadProducts() {
        this.isLoading = true;
        this.productsService.getProducts().subscribe({
            next: (res) => {
                if (!res.error) {
                    this.productos = res.productos;
                    this.categorias = res.categorias;
                    this.filterProducts();
                } else {
                    this.error = res.message || 'Error al cargar productos';
                }
                this.isLoading = false;
                this.cdr.detectChanges();
            },
            error: (err) => {
                this.error = 'Error de conexión';
                this.isLoading = false;
                this.cdr.detectChanges();
                console.error(err);
            }
        });
    }

    filterProducts() {
        let filtered = this.productos;

        // Identify Especiales IA and assign them a mock category
        filtered.forEach(p => {
            if (p.nombre.toLowerCase().startsWith('especial ia:')) {
                p.categoria = 'Especiales IA';
            }
        });

        // Filtrar por categoría
        if (this.activeCategory !== 'todos') {
            filtered = filtered.filter(p => p.categoria && p.categoria.toLowerCase() === this.activeCategory.toLowerCase());
        }

        // Add 'Especiales IA' to categories if not present
        if (!this.categorias.includes('Especiales IA') && (filtered.some(p => p.categoria === 'Especiales IA') || this.productos.some(p => p.nombre.toLowerCase().startsWith('especial ia:')))) {
            this.categorias.push('Especiales IA');
        }

        // Filtrar por búsqueda
        if (this.searchQuery.trim()) {
            const q = this.searchQuery.toLowerCase();
            filtered = filtered.filter(p =>
                p.nombre.toLowerCase().includes(q) ||
                (p.descripcion && p.descripcion.toLowerCase().includes(q))
            );
        }

        this.filteredProductos = filtered;
    }

    setActiveCategory(cat: string) {
        this.activeCategory = cat;
        this.filterProducts();
    }

    onSearchChange() {
        this.filterProducts();
    }

    toggleHabilitado(producto: Product) {
        const newState = producto.habilitado === 1 ? 0 : 1;
        producto.habilitado = newState; // Optimistic update

        this.productsService.toggleProduct(producto.id, newState).subscribe({
            next: (res) => {
                if (res.error) {
                    producto.habilitado = newState === 1 ? 0 : 1; // revert
                    alert(res.message);
                }
            },
            error: () => {
                producto.habilitado = newState === 1 ? 0 : 1; // revert
                alert('Error al actualizar el estado del producto');
            }
        });
    }

    toggleMenu(producto: Product) {
        const newState = producto.show_in_menu === 1 ? 0 : 1;
        producto.show_in_menu = newState;

        this.productsService.toggleMenuProduct(producto.id, newState).subscribe({
            next: (res) => {
                if (res.error) {
                    producto.show_in_menu = newState === 1 ? 0 : 1;
                    alert(res.message);
                }
            },
            error: () => {
                producto.show_in_menu = newState === 1 ? 0 : 1;
                alert('Error al actualizar visibilidad en menú');
            }
        });
    }

    deleteProduct(producto: Product) {
        this.requestConfirmation(
            'Eliminar Producto',
            `¿Estás seguro de que deseas eliminar permanentemente "${producto.nombre}"?`,
            () => {
                this.productsService.deleteProduct(producto.id).subscribe({
                    next: (res) => {
                        if (res.error) {
                            alert(res.message);
                        } else {
                            this.productos = this.productos.filter(p => p.id !== producto.id);
                            this.filterProducts();
                        }
                    },
                    error: () => alert('Error de red al intentar eliminar el producto')
                });
            }
        );
    }

    openAddModal() {
        this.isEditing = false;
        this.newProduct = {
            nombre: '',
            descripcion: '',
            precio: null as any,
            categoria: this.categorias.length > 0 ? this.categorias[0] : 'comida'
        };
        this.selectedImageFile = null;
        this.imagePreviewUrl = null;
        this.draftGroups = [];
        this.showAddModal = true;
    }

    openEditModal(producto: Product) {
        this.isEditing = true;
        this.newProduct = { ...producto };
        this.selectedImageFile = null;
        this.imagePreviewUrl = producto.imagen ? producto.imagen : null;
        this.showAddModal = true;
    }

    closeAddModal() {
        this.showAddModal = false;
        this.selectedImageFile = null;
        this.imagePreviewUrl = null;
    }

    onImageSelected(event: any) {
        const file = event.target.files[0];
        if (file) {
            this.selectedImageFile = file;
            const reader = new FileReader();
            reader.onload = () => {
                const base64String = reader.result as string;
                this.imagePreviewUrl = base64String;
                this.newProduct.imagen = base64String; // Store Base64 in the product object
                this.cdr.detectChanges();
            };
            reader.readAsDataURL(file);
        }
    }

    removeImage(event: Event) {
        event.stopPropagation();
        this.selectedImageFile = null;
        this.imagePreviewUrl = null;
        this.newProduct.imagen = null;
        this.cdr.detectChanges();
    }

    saveProduct() {
        if (!this.newProduct.nombre || !this.newProduct.precio) {
            alert("El nombre y el precio validos son requeridos.");
            return;
        }

        this.isSaving = true;

        const productData = {
            ...this.newProduct,
            remove_imagen: !this.imagePreviewUrl && this.isEditing
        };

        const request$ = this.isEditing
            ? this.productsService.updateProduct(productData)
            : this.productsService.createProduct(productData);

        request$.subscribe({
            next: async (res) => {
                if (res.error) {
                    alert(res.message);
                    this.isSaving = false;
                    return;
                }
                if (!this.isEditing && res.id) {
                    try {
                        await this.guardarOpcionalesDraft(res.id);
                    } catch (e: any) {
                        alert('El producto se creó, pero hubo un error al guardar los opcionales: ' + (e?.message || 'error desconocido') + '. Puedes completarlos desde el botón "Modificadores" del producto.');
                    }
                }
                this.closeAddModal();
                this.loadProducts();
                this.isSaving = false;
            },
            error: () => {
                alert('Error del servidor al intentar guardar el producto.');
                this.isSaving = false;
            }
        });
    }

    // --- Opcionales en formulario de nuevo producto ---
    addDraftGroup() {
        this.draftGroups.push({ nombre: '', seleccion_multiple: true, modificadores: [] });
    }

    removeDraftGroup(index: number) {
        this.draftGroups.splice(index, 1);
    }

    addDraftModifier(grupo: DraftGrupoOpcionales) {
        grupo.modificadores.push({ nombre: '', precio_extra: null, por_defecto: false });
    }

    removeDraftModifier(grupo: DraftGrupoOpcionales, index: number) {
        grupo.modificadores.splice(index, 1);
    }

    /** Persiste los grupos de opcionales definidos en el formulario, en orden. */
    private async guardarOpcionalesDraft(productoId: number): Promise<void> {
        for (const grupo of this.draftGroups) {
            const opciones = grupo.modificadores.filter(m => m.nombre.trim());
            if (!grupo.nombre.trim() || opciones.length === 0) continue;
            const res = await firstValueFrom(this.productsService.createGrupoModificador(productoId, {
                nombre: grupo.nombre.trim(),
                seleccion_multiple: grupo.seleccion_multiple
            }));
            if (res?.error || !res?.id) throw new Error(res?.message || `No se pudo crear el grupo "${grupo.nombre}"`);
            for (const m of opciones) {
                const r = await firstValueFrom(this.productsService.createModificador(res.id, {
                    nombre: m.nombre.trim(),
                    precio_extra: m.precio_extra || 0,
                    por_defecto: m.por_defecto
                }));
                if (r?.error) throw new Error(r?.message || `No se pudo crear la opción "${m.nombre}"`);
            }
        }
    }

    /** Desde el modal de edición, abre el gestor de modificadores del producto. */
    openModifiersFromEdit() {
        const prod = this.newProduct as Product;
        this.closeAddModal();
        if (prod?.id) this.openModifiersModal(prod);
    }

    // --- Modificadores ---
    openModifiersModal(producto: Product) {
        this.modifiersProduct = producto;
        this.showModifiersModal = true;
        this.modifierGroups = [];
        this.newGroupName = '';
        this.newGroupMultiple = true;
        this.newModifier = {};
        this.loadModifiers();
    }

    closeModifiersModal() {
        this.showModifiersModal = false;
        this.modifiersProduct = null;
    }

    loadModifiers() {
        if (!this.modifiersProduct) return;
        this.modifiersLoading = true;
        this.productsService.getModificadores(this.modifiersProduct.id).subscribe({
            next: (res) => {
                if (!res.error) {
                    this.modifierGroups = res.grupos;
                    this.modifierGroups.forEach(g => {
                        if (!this.newModifier[g.id]) {
                            this.newModifier[g.id] = { nombre: '', precio_extra: null, por_defecto: false };
                        }
                    });
                }
                this.modifiersLoading = false;
                this.cdr.detectChanges();
            },
            error: () => {
                this.modifiersLoading = false;
                alert('Error al cargar modificadores');
                this.cdr.detectChanges();
            }
        });
    }

    createModifierGroup() {
        if (!this.modifiersProduct || !this.newGroupName.trim()) return;
        this.productsService.createGrupoModificador(this.modifiersProduct.id, {
            nombre: this.newGroupName.trim(),
            seleccion_multiple: this.newGroupMultiple
        }).subscribe({
            next: (res) => {
                if (res.error) { alert(res.message); return; }
                this.newGroupName = '';
                this.newGroupMultiple = true;
                this.loadModifiers();
            },
            error: () => alert('Error al crear el grupo de modificadores')
        });
    }

    toggleGroupActive(grupo: GrupoModificador) {
        const nuevo = grupo.activo === 1 ? 0 : 1;
        grupo.activo = nuevo;
        this.productsService.updateGrupoModificador(grupo.id, { activo: nuevo }).subscribe({
            error: () => {
                grupo.activo = nuevo === 1 ? 0 : 1;
                alert('Error al actualizar el grupo');
            }
        });
    }

    toggleGroupMultiple(grupo: GrupoModificador) {
        const nuevo = !grupo.seleccion_multiple;
        grupo.seleccion_multiple = nuevo;
        this.productsService.updateGrupoModificador(grupo.id, { seleccion_multiple: nuevo }).subscribe({
            next: () => this.loadModifiers(),
            error: () => {
                grupo.seleccion_multiple = !nuevo;
                alert('Error al actualizar el grupo');
            }
        });
    }

    deleteModifierGroup(grupo: GrupoModificador) {
        this.requestConfirmation(
            'Eliminar Grupo',
            `¿Eliminar el grupo "${grupo.nombre}" y todos sus modificadores?`,
            () => {
                this.productsService.deleteGrupoModificador(grupo.id).subscribe({
                    next: () => this.loadModifiers(),
                    error: () => alert('Error al eliminar el grupo')
                });
            }
        );
    }

    addModifier(grupo: GrupoModificador) {
        const form = this.newModifier[grupo.id];
        if (!form || !form.nombre.trim()) return;
        this.productsService.createModificador(grupo.id, {
            nombre: form.nombre.trim(),
            precio_extra: form.precio_extra || 0,
            por_defecto: form.por_defecto
        }).subscribe({
            next: (res) => {
                if (res.error) { alert(res.message); return; }
                this.newModifier[grupo.id] = { nombre: '', precio_extra: null, por_defecto: false };
                this.loadModifiers();
            },
            error: () => alert('Error al crear el modificador')
        });
    }

    toggleModifierActive(mod: { id: number; activo: number }) {
        const nuevo = mod.activo === 1 ? 0 : 1;
        mod.activo = nuevo;
        this.productsService.updateModificador(mod.id, { activo: nuevo }).subscribe({
            error: () => {
                mod.activo = nuevo === 1 ? 0 : 1;
                alert('Error al actualizar el modificador');
            }
        });
    }

    toggleModifierDefault(mod: { id: number; por_defecto: boolean }) {
        const nuevo = !mod.por_defecto;
        this.productsService.updateModificador(mod.id, { por_defecto: nuevo }).subscribe({
            next: () => this.loadModifiers(),
            error: () => alert('Error al actualizar el modificador')
        });
    }

    deleteModifier(mod: { id: number; nombre: string }) {
        this.requestConfirmation(
            'Eliminar Modificador',
            `¿Eliminar el modificador "${mod.nombre}"?`,
            () => {
                this.productsService.deleteModificador(mod.id).subscribe({
                    next: () => this.loadModifiers(),
                    error: () => alert('Error al eliminar el modificador')
                });
            }
        );
    }

    getCategoryIcon(cat: string): string {
        if (!cat) return 'inventory_2';
        const cc = cat.toLowerCase();
        if (cc === 'comida' || cc === 'comidas') return 'lunch_dining';
        if (cc === 'bebida' || cc === 'bebidas') return 'wine_bar';
        if (cc === 'refresco' || cc === 'refrescos') return 'local_drink';
        if (cc === 'postre' || cc === 'postres') return 'icecream';
        if (cc === 'combo' || cc === 'combos') return 'fastfood';
        if (cc === 'especiales ia') return 'auto_awesome';
        return 'inventory_2';
    }

    // --- AI Specials logic ---
    openAiSpecials() {
        this.showAiSpecialsModal = true;
        this.fetchAiSpecials();
    }

    closeAiSpecials() {
        this.showAiSpecialsModal = false;
    }

    fetchAiSpecials() {
        if (!this.aiService.wasteEnabled) {
            alert("La IA está desactivada en variables de entorno.");
            return;
        }

        this.aiWasteLoading = true;
        this.aiWasteResult = null;
        this.recipeCustomTime = {};

        this.inventarioService.getItems().subscribe(res => {
            if (res.success && res.items.length > 0) {
                const all_inventory = res.items.map(i => ({
                    nombre: i.nombre,
                    cantidad: i.cantidad,
                    unidad_medida: i.unidad_medida,
                    categoria: i.categoria
                }));

                const expiring_items = res.items
                    .filter(i => i.cantidad <= i.stock_minimo)
                    .slice(0, 3)
                    .map(i => ({
                        name: i.nombre,
                        expiry_days: Math.floor(Math.random() * 5) + 1,
                        quantity: `${i.cantidad} ${i.unidad_medida || 'unidades'}`
                    }));

                if (expiring_items.length === 0) {
                    this.aiWasteLoading = false;
                    this.aiWasteResult = { alert: '', urgency: 'baja', daily_specials: [], promotions: [] };
                    this.cdr.detectChanges();
                    return;
                }

                // Collect current recipe names to avoid repeating them
                const currentRecipeNames = this.aiWasteResult?.daily_specials?.map(s => s.nombre) || [];

                this.aiService.getWasteAlerts({
                    expiring_items,
                    all_inventory,
                    business_type: environment.business.type,
                    restaurant_cuisine: environment.business.cuisine,
                    exclude_names: currentRecipeNames
                }, true).subscribe({
                    next: (r) => {
                        this.aiWasteResult = r;
                        this.aiWasteLoading = false;
                        r.daily_specials.forEach((_, i) => this.recipeCustomTime[i] = 3); // Default 3 days
                        this.cdr.detectChanges();
                    },
                    error: () => {
                        this.aiWasteLoading = false;
                        alert("Error al contactar a Gemini AI");
                        this.cdr.detectChanges();
                    }
                });
            } else {
                this.aiWasteLoading = false;
                alert("No hay inventario suficiente para analizar.");
                this.cdr.detectChanges();
            }
        });
    }

    addAiSpecialToMenu(recipe: any, index: number) {
        if (!this.recipeCustomTime[index] || this.recipeCustomTime[index] < 1) {
            alert("Por favor establece un tiempo válido en días.");
            return;
        }

        this.aiMenuAddingId = index;
        const formData = new FormData();
        formData.append('nombre', 'Especial IA: ' + recipe.nombre);
        formData.append('descripcion', recipe.descripcion + ` [Ingredientes: ${recipe.ingredientes_clave.join(', ')}] [Disponible por: ${this.recipeCustomTime[index]} días]`);
        formData.append('precio', recipe.precio_sugerido.toString());
        formData.append('categoria', 'Especiales IA');
        formData.append('habilitado', '0'); // Se añade inactivo por defecto para revisión final

        this.productsService.createProduct(formData).subscribe({
            next: (res) => {
                this.aiMenuAddingId = null;
                if (!res.error) {
                    alert('El especial "' + recipe.nombre + '" ha sido guardado como borrador (inactivo). Puedes activarlo y ajustar el precio final en la lista de productos o desde tus notificaciones.');
                    this.loadProducts();
                } else {
                    alert('Error: ' + res.message);
                }
                this.cdr.detectChanges();
            },
            error: () => {
                this.aiMenuAddingId = null;
                alert('No se pudo agregar al menú, revisa tu conexión');
                this.cdr.detectChanges();
            }
        });
    }
}

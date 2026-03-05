import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { ProductsService, Product } from './products.service';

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
        categoria: 'comida'
    };

    isEditing = false;
    isSaving = false;

    selectedImageFile: File | null = null;
    imagePreviewUrl: string | null = null;

    constructor(private productsService: ProductsService, private cdr: ChangeDetectorRef) { }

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

        // Filtrar por categoría
        if (this.activeCategory !== 'todos') {
            filtered = filtered.filter(p => p.categoria && p.categoria.toLowerCase() === this.activeCategory.toLowerCase());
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

    deleteProduct(producto: Product) {
        if (confirm(`¿Estás seguro de que deseas eliminar permanentemente "${producto.nombre}"?`)) {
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
                this.imagePreviewUrl = reader.result as string;
                this.cdr.detectChanges();
            };
            reader.readAsDataURL(file);
        }
    }

    removeImage(event: Event) {
        event.stopPropagation(); // Evitar abrir el explorador de archivos
        this.selectedImageFile = null;
        this.imagePreviewUrl = null;
        this.newProduct.imagen = null; // En caso de que se haya cargado una via DB
        this.cdr.detectChanges();
    }

    saveProduct() {
        if (!this.newProduct.nombre || !this.newProduct.precio) {
            alert("El nombre y el precio validos son requeridos.");
            return;
        }

        this.isSaving = true;

        const formData = new FormData();
        if (this.isEditing && this.newProduct.id) formData.append('id', this.newProduct.id.toString());

        formData.append('nombre', this.newProduct.nombre);
        formData.append('descripcion', this.newProduct.descripcion || '');
        formData.append('precio', this.newProduct.precio.toString());
        formData.append('categoria', this.newProduct.categoria || 'general');

        if (this.selectedImageFile) {
            formData.append('imagen', this.selectedImageFile);
        } else if (this.isEditing && !this.imagePreviewUrl) {
            // Si no hay imagen seleccionada y tampoco hay preview, significa que la borraron
            formData.append('remove_imagen', 'true');
        }

        const request$ = this.isEditing
            ? this.productsService.updateProduct(formData)
            : this.productsService.createProduct(formData);

        request$.subscribe({
            next: (res) => {
                if (res.error) {
                    alert(res.message);
                } else {
                    this.closeAddModal();
                    this.loadProducts(); // re-fetch to get correctly assigned IDs and categories
                }
                this.isSaving = false;
            },
            error: () => {
                alert('Error del servidor al intentar guardar el producto.');
                this.isSaving = false;
            }
        });
    }

    getCategoryIcon(cat: string): string {
        if (!cat) return 'inventory_2';
        const cc = cat.toLowerCase();
        if (cc === 'comida' || cc === 'comidas') return 'lunch_dining';
        if (cc === 'bebida' || cc === 'bebidas') return 'wine_bar';
        if (cc === 'refresco' || cc === 'refrescos') return 'local_drink';
        if (cc === 'postre' || cc === 'postres') return 'icecream';
        if (cc === 'combo' || cc === 'combos') return 'fastfood';
        return 'inventory_2';
    }
}

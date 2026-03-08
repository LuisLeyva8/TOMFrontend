import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { environment } from '../../../environments/environment';
import {
    AiService,
    InventoryPredictionResponse,
    MenuRecommendationResponse,
    WasteAlertResponse
} from '../ai.service';
import { InventarioService } from '../inventario/inventario.service';

@Component({
    selector: 'app-ai-panel',
    standalone: false,
    templateUrl: './ai-panel.html',
    styleUrl: './ai-panel.scss',
})
export class AiPanel implements OnInit {

    // ── Features ────────────────────────────────────────────────────────────
    readonly feat = environment.features;

    // ── Panel activo (tabs) ──────────────────────────────────────────────────
    activeTab: 'inventory' | 'menu' | 'waste' = 'inventory';

    // ── Estado de conexión ───────────────────────────────────────────────────
    aiStatus: 'unknown' | 'online' | 'offline' = 'unknown';

    // ── Inventario Predictivo ────────────────────────────────────────────────
    inventoryLoading = false;
    inventoryResult: InventoryPredictionResponse | null = null;
    inventoryError = '';
    inventoryForm = {
        day_of_week: 'Viernes',
        events: '',
        history: '[]', // JSON string editable
    };
    customTheme = '';
    typewriterText = '';
    private typingInterval: any;

    // ── Recomendaciones de Menú ──────────────────────────────────────────────
    menuLoading = false;
    menuResult: MenuRecommendationResponse | null = null;
    menuError = '';
    menuForm = {
        cart_items: '',       // CSV: "pasta carbonara, agua mineral"
        table_context: '',
    };

    // ── Alertas de Desperdicio ───────────────────────────────────────────────
    wasteLoading = false;
    wasteResult: WasteAlertResponse | null = null;
    wasteError = '';
    wasteForm = {
        ingredients: '[{"name":"mozzarella","expiry_days":2,"quantity":"1kg"}]',
        restaurant_cuisine: 'italiana',
    };

    readonly urgencyColors: Record<string, string> = {
        alta: 'bg-red-50 border-red-200 text-red-700',
        media: 'bg-amber-50 border-amber-200 text-amber-700',
        baja: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    };

    constructor(
        private aiService: AiService,
        private inventarioService: InventarioService,
        private cdr: ChangeDetectorRef
    ) { }

    ngOnInit(): void {
        this.checkStatus();
        if (this.feat.ai_inventory) this.runInventoryPrediction(false);
        if (this.feat.ai_waste) this.runWasteAlerts(false);
    }

    // ── Health check ─────────────────────────────────────────────────────────

    checkStatus(): void {
        this.aiService.healthCheck().subscribe({
            next: () => { this.aiStatus = 'online'; this.cdr.detectChanges(); },
            error: () => { this.aiStatus = 'offline'; this.cdr.detectChanges(); },
        });
    }

    runInventoryPrediction(force = true): void {
        this.inventoryLoading = true;
        this.inventoryResult = null;
        this.inventoryError = '';
        this.typewriterText = '';
        if (this.typingInterval) clearInterval(this.typingInterval);

        const forceReq = force || !!this.customTheme.trim();
        if (forceReq) this.aiService.clearInventoryCache();

        this.inventarioService.getItems().subscribe({
            next: (res) => {
                const current_inventory = res.success ? res.items.map(i => ({
                    nombre: i.nombre,
                    cantidad: i.cantidad,
                    unidad_medida: i.unidad_medida,
                    categoria: i.categoria
                })) : [];

                const payload: any = {
                    business_type: environment.business.type,
                    business_name: environment.business.name,
                    location: environment.business.location,
                    current_inventory
                };
                if (this.customTheme.trim()) {
                    payload.custom_theme = this.customTheme.trim();
                }

                this.aiService.predictInventory(payload, forceReq).subscribe({
                    next: (aiRes) => {
                        this.inventoryResult = aiRes;
                        this.inventoryLoading = false;
                        this.animateTypewriter(aiRes.prediction);
                    },
                    error: (err) => {
                        this.inventoryError = err.message;
                        this.inventoryLoading = false;
                        this.cdr.detectChanges();
                    }
                });
            },
            error: () => {
                this.inventoryError = 'Error al obtener inventario.';
                this.inventoryLoading = false;
                this.cdr.detectChanges();
            }
        });
    }

    animateTypewriter(text: string): void {
        this.typewriterText = '';
        if (this.typingInterval) clearInterval(this.typingInterval);

        let cleanText = text.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
        cleanText = cleanText.replace(/\*(.*?)\*/g, '<br>• $1');
        cleanText = cleanText.replace(/\n\n/g, '<br><br>');
        cleanText = cleanText.replace(/\n/g, '<br>');

        let i = 0;
        this.typingInterval = setInterval(() => {
            if (i < cleanText.length) {
                if (cleanText[i] === '<') {
                    let tag = '';
                    while (i < cleanText.length && cleanText[i] !== '>') {
                        tag += cleanText[i];
                        i++;
                    }
                    tag += '>';
                    this.typewriterText += tag;
                } else {
                    this.typewriterText += cleanText[i];
                    i++;
                }
                this.cdr.detectChanges();
            } else {
                clearInterval(this.typingInterval);
            }
        }, 15);
    }

    // ── Recomendaciones de Menú ───────────────────────────────────────────────

    runMenuRecommendations(): void {
        this.menuLoading = true;
        this.menuResult = null;
        this.menuError = '';

        const ordered_names = this.menuForm.cart_items
            .split(',').map(s => s.trim()).filter(Boolean);

        if (!ordered_names.length) {
            this.menuError = 'Ingresa al menos un artículo en el simulador del carrito.';
            this.menuLoading = false;
            return;
        }

        // Simulamos el carrito para el panel admin
        const ordered_items = ordered_names.map(n => ({
            nombre: n,
            precio: 0,
            cantidad: 1
        }));

        this.inventarioService.getItems().subscribe({
            next: (res) => {
                const available_products = res.success ? res.items.map(i => ({
                    nombre: i.nombre,
                    precio: i.precio_unitario || 0,
                    categoria: i.categoria
                })) : [];

                this.aiService.getMenuRecommendations({
                    ordered_items,
                    available_products,
                    table_context: this.menuForm.table_context || undefined,
                }).subscribe({
                    next: (aiRes) => {
                        this.menuResult = aiRes;
                        this.menuLoading = false;
                        this.cdr.detectChanges();
                    },
                    error: (err) => {
                        this.menuError = err.message;
                        this.menuLoading = false;
                        this.cdr.detectChanges();
                    },
                });
            },
            error: () => {
                this.menuError = 'Error al obtener menú disponible.';
                this.menuLoading = false;
                this.cdr.detectChanges();
            }
        });
    }

    runWasteAlerts(force = true): void {
        this.wasteLoading = true;
        this.wasteResult = null;
        this.wasteError = '';

        if (force) this.aiService.clearWasteCache();

        this.inventarioService.getItems().subscribe({
            next: (res) => {
                if (!res.success) {
                    this.wasteError = 'Error al cargar inventario.';
                    this.wasteLoading = false;
                    this.cdr.detectChanges();
                    return;
                }

                const all_inventory = res.items.map(i => ({
                    nombre: i.nombre,
                    cantidad: i.cantidad,
                    unidad_medida: i.unidad_medida,
                    categoria: i.categoria
                }));

                const expiring_items = res.items
                    .filter(i => i.cantidad <= i.stock_minimo)
                    .map(i => ({
                        name: i.nombre,
                        expiry_days: Math.floor(Math.random() * 5) + 1, // Simulado
                        quantity: `${i.cantidad} ${i.unidad_medida || ''}`.trim()
                    }));

                if (expiring_items.length === 0) {
                    this.wasteError = 'No hay ingredientes próximos a vencer o en stock crítico.';
                    this.wasteLoading = false;
                    this.cdr.detectChanges();
                    return;
                }

                this.aiService.getWasteAlerts({
                    expiring_items,
                    all_inventory,
                    business_type: environment.business.type,
                    restaurant_cuisine: environment.business.cuisine
                }, force).subscribe({
                    next: (aiRes) => {
                        this.wasteResult = aiRes;
                        this.wasteLoading = false;
                        this.cdr.detectChanges();
                    },
                    error: (err) => {
                        this.wasteError = err.message;
                        this.wasteLoading = false;
                        this.cdr.detectChanges();
                    }
                });
            },
            error: () => {
                this.wasteError = 'Error de conexión.';
                this.wasteLoading = false;
                this.cdr.detectChanges();
            }
        });
    }

    // ── Helpers ────────────────────────────────────────────────────────────────

    setTab(tab: 'inventory' | 'menu' | 'waste'): void {
        this.activeTab = tab;
    }
}

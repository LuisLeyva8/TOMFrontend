import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';

// ─── Interfaces actualizadas ─────────────────────────────────────────────────

export interface InventoryItem {
    nombre: string;
    cantidad: number;
    unidad_medida?: string;
    categoria?: string;
}

export interface InventoryPredictionRequest {
    business_type: string;
    business_name: string;
    location: string;
    current_inventory?: InventoryItem[];
    custom_theme?: string;
}

export interface InventoryPredictionResponse {
    prediction: string;
    cached_at?: string;
}

// ─── Menu ─────────────────────────────────────────────────────────────────────

export interface OrderedItem {
    nombre: string;
    precio: number;
    cantidad: number;
}

export interface AvailableProduct {
    nombre: string;
    precio: number;
    categoria?: string;
    descripcion?: string;
}

export interface RecommendedItem {
    nombre: string;
    precio: number;
    razon: string;
}

export interface MenuRecommendationRequest {
    ordered_items: OrderedItem[];
    available_products: AvailableProduct[];
    table_context?: string;
}

export interface MenuRecommendationResponse {
    recommendations: RecommendedItem[];
    pitch: string;
}

// ─── Desperdicios ───────────────────────────────────────────────────────────

export interface ExpiringIngredient {
    name: string;
    expiry_days: number;
    quantity?: string;
    unit_cost?: number;
}

export interface DailySpecial {
    nombre: string;
    descripcion: string;
    ingredientes_clave: string[];
    precio_sugerido?: number;
    imagen?: string;
}

export interface WasteAlertRequest {
    expiring_items: ExpiringIngredient[];
    all_inventory?: InventoryItem[];
    business_type?: string;
    restaurant_cuisine?: string;
    exclude_names?: string[];
}

export interface WasteAlertResponse {
    alert: string;
    urgency: 'alta' | 'media' | 'baja';
    promotions: string[];
    daily_specials: DailySpecial[];
    tip?: string;
}

// ─── Sugerencias del Chef ───────────────────────────────────────────────────

export interface ChefSuggestion {
    id: number;
    nombre: string;
    descripcion: string;
    precio: number;
    categoria: string;
    imagen?: string | null;
    status: 'pending' | 'accepted' | 'rejected';
    created_at?: string;
}

// ─── Cache keys ──────────────────────────────────────────────────────────────

const CACHE_PREFIX = 'servicore_ai_';
const TODAY = new Date().toISOString().split('T')[0]; // YYYY-MM-DD

function getCacheKey(key: string): string {
    return `${CACHE_PREFIX}${key}_${TODAY}`;
}

function readCache<T>(key: string): T | null {
    try {
        const raw = sessionStorage.getItem(getCacheKey(key));
        return raw ? JSON.parse(raw) : null;
    } catch { return null; }
}

function writeCache<T>(key: string, value: T): void {
    try {
        sessionStorage.setItem(getCacheKey(key), JSON.stringify(value));
    } catch { /* Ignorar errores de storage */ }
}

function clearCache(key: string): void {
    sessionStorage.removeItem(getCacheKey(key));
}

// ─── Service ─────────────────────────────────────────────────────────────────

@Injectable({ providedIn: 'root' })
export class AiService {

    private readonly aiUrl = environment.api.ai;
    private readonly apiUrl = environment.apiUrl + '/api/suggestions';

    constructor(private http: HttpClient) { }

    // ── Feature guards ──────────────────────────────────────────────────────

    get inventoryEnabled(): boolean { return environment.features.ai_inventory; }
    get menuEnabled(): boolean { return environment.features.ai_menu; }
    get wasteEnabled(): boolean { return environment.features.ai_waste; }

    // ── 1. Predicción de Inventario ──────────────────────────────────────────
    /**
     * Se ejecuta automáticamente al login y cachea el resultado por sesión/día.
     * El usuario puede forzar un refresh llamando con force=true.
     */
    predictInventory(
        payload: InventoryPredictionRequest,
        force = false
    ): Observable<InventoryPredictionResponse> {
        if (!this.inventoryEnabled) {
            return throwError(() => new Error('Función ai_inventory desactivada.'));
        }

        const isCustomTheme = !!payload.custom_theme?.trim();

        if (!force && !isCustomTheme) {
            const cached = readCache<InventoryPredictionResponse>('inventory');
            if (cached) {
                return of(cached);
            }
        }

        return this.http
            .post<InventoryPredictionResponse>(`${this.aiUrl}/api/ai/predict-inventory`, payload)
            .pipe(
                tap(res => {
                    if (!isCustomTheme) writeCache('inventory', res);
                }),
                catchError(this.handleError)
            );
    }

    /** Limpia el cache de inventario para forzar una nueva consulta. */
    clearInventoryCache(): void { clearCache('inventory'); }

    // ── 2. Recomendaciones de Menú ───────────────────────────────────────────
    /**
     * Se guarda en memoria del componente hasta cerrar la orden.
     * No usa localStorage porque es por-orden, no por-día.
     */
    getMenuRecommendations(
        payload: MenuRecommendationRequest
    ): Observable<MenuRecommendationResponse> {
        if (!this.menuEnabled) {
            return throwError(() => new Error('Función ai_menu desactivada.'));
        }
        return this.http
            .post<MenuRecommendationResponse>(`${this.aiUrl}/api/ai/menu-recommendations`, payload)
            .pipe(catchError(this.handleError));
    }

    // ── 3. Alertas de Desperdicio ─────────────────────────────────────────────
    /**
     * Se cachea por sesión/día, igual que inventario.
     * El cocinero o admin puede forzar refresh.
     */
    getWasteAlerts(
        payload: WasteAlertRequest,
        force = false
    ): Observable<WasteAlertResponse> {
        if (!this.wasteEnabled) {
            return throwError(() => new Error('Función ai_waste desactivada.'));
        }

        if (!force) {
            const cached = readCache<WasteAlertResponse>('waste');
            if (cached) {
                return of(cached);
            }
        }

        return this.http
            .post<WasteAlertResponse>(`${this.aiUrl}/api/ai/waste-alerts`, payload)
            .pipe(
                tap(res => writeCache('waste', res)),
                catchError(this.handleError)
            );
    }

    /** Limpia el cache de desperdicios para forzar una nueva consulta. */
    clearWasteCache(): void { clearCache('waste'); }

    // ── 4. Sugerencias del Chef ──────────────────────────────────────────────
    
    getSuggestions(): Observable<{ error: boolean, suggestions: ChefSuggestion[] }> {
        return this.http.get<{ error: boolean, suggestions: ChefSuggestion[] }>(this.apiUrl, { withCredentials: true });
    }

    createSuggestion(suggestion: any): Observable<any> {
        return this.http.post<any>(this.apiUrl, suggestion, { withCredentials: true });
    }

    acceptSuggestion(id: number): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/${id}/accept`, {}, { withCredentials: true });
    }

    rejectSuggestion(id: number): Observable<any> {
        return this.http.post<any>(`${this.apiUrl}/${id}/reject`, {}, { withCredentials: true });
    }

    /** Verifica que el microservicio de IA esté activo. */
    healthCheck(): Observable<{ status: string; service: string }> {
        return this.http
            .get<{ status: string; service: string }>(`${this.aiUrl}/health`)
            .pipe(catchError(this.handleError));
    }

    // ─────────────────────────────────────────────────────────────────────────

    private handleError(error: any): Observable<never> {
        let msg = 'Error desconocido en el servicio de IA.';
        if (error?.error?.detail) msg = error.error.detail;
        else if (error?.message) msg = error.message;
        console.error('[AiService]', msg, error);
        return throwError(() => new Error(msg));
    }
}

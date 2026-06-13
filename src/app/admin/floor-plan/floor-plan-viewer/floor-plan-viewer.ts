import {
    Component, OnInit, OnChanges, Input, Output, EventEmitter,
    ElementRef, ViewChild, HostListener, ChangeDetectorRef, SimpleChanges
} from '@angular/core';
import { FloorPlanService, FloorPlanObject, ZoneWithObjects } from '../floor-plan.service';
import { Mesa } from '../../mesas/mesas.service';
import { Reservacion } from '../../mesas/reservaciones.service';

@Component({
    selector: 'app-floor-plan-viewer',
    templateUrl: './floor-plan-viewer.html',
    standalone: false
})
export class FloorPlanViewer implements OnInit, OnChanges {
    @Input() mesas: Mesa[] = [];
    @Input() reservaciones: Reservacion[] = [];
    @Output() tableClicked = new EventEmitter<Mesa>();

    @ViewChild('svgCanvas') svgCanvas!: ElementRef<SVGSVGElement>;

    zones: ZoneWithObjects[] = [];
    activeZoneId: number | null = null;
    isLoading = true;
    hasFloorPlan = false;
    today = new Date().toLocaleDateString('en-CA');

    // Canvas / zoom-pan state
    zoom = 1;
    panX = 0;
    panY = 0;
    readonly CANVAS_W = 1600;
    readonly CANVAS_H = 1000;
    readonly GRID = 20;

    isPanning = false;
    panStartX = 0;
    panStartY = 0;
    panStartMouseX = 0;
    panStartMouseY = 0;

    constructor(private svc: FloorPlanService, private cdr: ChangeDetectorRef) {}

    ngOnInit() {
        this.load();
    }

    ngOnChanges(changes: SimpleChanges) {
        if (changes['mesas'] && !changes['mesas'].firstChange) {
            this.cdr.detectChanges();
        }
    }

    load() {
        this.isLoading = true;
        this.svc.getView().subscribe({
            next: (res) => {
                this.zones = res.zones || [];
                this.hasFloorPlan = this.zones.some(z => z.objects.length > 0);
                if (!this.activeZoneId && this.zones.length > 0) {
                    this.activeZoneId = this.zones[0].id;
                }
                this.isLoading = false;
                this.cdr.detectChanges();
            },
            error: () => {
                this.isLoading = false;
                this.cdr.detectChanges();
            }
        });
    }

    get activeZone(): ZoneWithObjects | null {
        return this.zones.find(z => z.id === this.activeZoneId) ?? null;
    }

    get activeObjects(): FloorPlanObject[] {
        return this.activeZone?.objects ?? [];
    }

    get canvasGroupTransform(): string {
        return `translate(${this.panX}, ${this.panY}) scale(${this.zoom})`;
    }

    selectZone(id: number) {
        this.activeZoneId = id;
    }

    // ── Mesa state helpers ─────────────────────────────────────────────

    getMesaForObject(obj: FloorPlanObject): Mesa | undefined {
        if (!obj.mesa_id) return undefined;
        return this.mesas.find(m => m.id === obj.mesa_id);
    }

    getEffectiveEstado(obj: FloorPlanObject): string {
        const mesa = this.getMesaForObject(obj);
        if (!mesa) return obj.mesa_estado || 'mantenimiento';
        // Near-reservation check
        if (mesa.estado === 'libre' && this.isNearReservation(mesa.id)) return 'reservada';
        return mesa.estado;
    }

    isNearReservation(mesaId: number): boolean {
        const res = this.reservaciones.find(r =>
            r.mesa_id === mesaId && r.estado === 'pendiente' && r.fecha === this.today
        );
        if (!res) return false;
        const now = new Date();
        const t = new Date(`${res.fecha}T${res.hora}`);
        const diff = (t.getTime() - now.getTime()) / (1000 * 60 * 60);
        return diff <= 1 && diff >= -1;
    }

    // ── SVG rendering ──────────────────────────────────────────────────

    getTableFill(obj: FloorPlanObject): string {
        const estado = this.getEffectiveEstado(obj);
        switch (estado) {
            case 'libre': return '#22c55e';
            case 'ocupada': return '#ef4444';
            case 'reservada': return '#f59e0b';
            case 'mantenimiento': return '#94a3b8';
            default: return '#94a3b8';
        }
    }

    getTableStroke(obj: FloorPlanObject): string {
        const estado = this.getEffectiveEstado(obj);
        switch (estado) {
            case 'libre': return '#16a34a';
            case 'ocupada': return '#dc2626';
            case 'reservada': return '#d97706';
            case 'mantenimiento': return '#64748b';
            default: return '#64748b';
        }
    }

    getObjectFill(obj: FloorPlanObject): string {
        if (obj.object_type === 'table') return this.getTableFill(obj);
        return obj.color || '#94a3b8';
    }

    getTableLabel(obj: FloorPlanObject): string {
        const mesa = this.getMesaForObject(obj);
        if (mesa) return String(mesa.numero);
        if (obj.mesa_numero) return String(obj.mesa_numero);
        return '?';
    }

    getCapacityLabel(obj: FloorPlanObject): string {
        const mesa = this.getMesaForObject(obj);
        const cap = mesa?.capacidad ?? obj.mesa_capacidad;
        return cap ? `${cap}p` : '';
    }

    getObjectTransform(obj: FloorPlanObject): string {
        return `translate(${obj.pos_x}, ${obj.pos_y}) rotate(${obj.rotation}, ${obj.width / 2}, ${obj.height / 2})`;
    }

    getDecorIcon(obj: FloorPlanObject): string {
        const icons: Record<string, string> = {
            bar: '🍸', stage: '🎭', plant: '🌿', bathroom: '🚻',
            kitchen: '👨‍🍳', reception: '🛎️', elevator: '🛗',
            stairs: '🪜', column: '⬛', wall: '▬', office: '🗂️',
        };
        return icons[obj.label?.toLowerCase() || ''] || '⬜';
    }

    // ── Mouse events for click ─────────────────────────────────────────

    onTableClick(event: MouseEvent, obj: FloorPlanObject) {
        event.stopPropagation();
        const mesa = this.getMesaForObject(obj);
        if (mesa) this.tableClicked.emit(mesa);
    }

    // ── Zoom / pan ─────────────────────────────────────────────────────

    onWheel(event: WheelEvent) {
        event.preventDefault();
        const factor = event.deltaY > 0 ? 0.9 : 1.1;
        const pt = this.screenToSvg(event);
        this.panX = pt.x - (pt.x - this.panX) * factor;
        this.panY = pt.y - (pt.y - this.panY) * factor;
        this.zoom = Math.min(4, Math.max(0.2, this.zoom * factor));
        this.cdr.detectChanges();
    }

    onCanvasMouseDown(event: MouseEvent) {
        if (event.button === 1 || (event.button === 0 && event.altKey)) {
            event.preventDefault();
            this.isPanning = true;
            this.panStartX = this.panX;
            this.panStartY = this.panY;
            this.panStartMouseX = event.clientX;
            this.panStartMouseY = event.clientY;
        }
    }

    @HostListener('document:mousemove', ['$event'])
    onDocumentMouseMove(event: MouseEvent) {
        if (this.isPanning) {
            const dx = event.clientX - this.panStartMouseX;
            const dy = event.clientY - this.panStartMouseY;
            this.panX = this.panStartX + dx;
            this.panY = this.panStartY + dy;
            this.cdr.detectChanges();
        }
    }

    @HostListener('document:mouseup')
    onDocumentMouseUp() {
        this.isPanning = false;
    }

    zoomIn() { this.zoom = Math.min(4, this.zoom * 1.2); }
    zoomOut() { this.zoom = Math.max(0.2, this.zoom / 1.2); }
    fitToScreen() { this.zoom = 1; this.panX = 0; this.panY = 0; }

    private screenToSvg(event: MouseEvent): { x: number; y: number } {
        if (!this.svgCanvas) return { x: 0, y: 0 };
        const rect = this.svgCanvas.nativeElement.getBoundingClientRect();
        const scaleX = this.CANVAS_W / rect.width;
        const scaleY = this.CANVAS_H / rect.height;
        return {
            x: (event.clientX - rect.left) * scaleX,
            y: (event.clientY - rect.top) * scaleY,
        };
    }
}

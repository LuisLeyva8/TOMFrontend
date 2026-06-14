import {
    Component, OnInit, OnDestroy, ElementRef, ViewChild,
    HostListener, ChangeDetectorRef
} from '@angular/core';
import { FloorPlanService, FloorPlanObject, RestaurantZone, ZoneWithObjects } from '../floor-plan.service';

interface PaletteItem {
    type: 'table' | 'decoration' | 'text' | 'wall';
    shape?: 'square' | 'rect' | 'circle' | 'oval';
    label: string;
    icon: string;
    color?: string;
    defaultW: number;
    defaultH: number;
    decorKey?: string;
}

const TABLE_PALETTE: PaletteItem[] = [
    { type: 'table', shape: 'circle',  label: 'Circular',     icon: '○', color: '#3b82f6', defaultW: 80,  defaultH: 80  },
    { type: 'table', shape: 'square',  label: 'Cuadrada',     icon: '□', color: '#3b82f6', defaultW: 80,  defaultH: 80  },
    { type: 'table', shape: 'rect',    label: 'Rectangular',  icon: '▭', color: '#3b82f6', defaultW: 120, defaultH: 80  },
    { type: 'table', shape: 'oval',    label: 'Ovalada',      icon: '⬭', color: '#3b82f6', defaultW: 120, defaultH: 80  },
];

const DECOR_PALETTE: PaletteItem[] = [
    { type: 'decoration', label: 'Barra',      icon: '🍸', color: '#8b5cf6', defaultW: 120, defaultH: 60,  decorKey: 'barra'      },
    { type: 'decoration', label: 'Escenario',  icon: '🎭', color: '#f59e0b', defaultW: 200, defaultH: 100, decorKey: 'escenario'  },
    { type: 'decoration', label: 'Planta',     icon: '🌿', color: '#22c55e', defaultW: 40,  defaultH: 40,  decorKey: 'planta'     },
    { type: 'decoration', label: 'Baños',      icon: '🚻', color: '#94a3b8', defaultW: 80,  defaultH: 60,  decorKey: 'baños'      },
    { type: 'decoration', label: 'Cocina',     icon: '👨‍🍳', color: '#f97316', defaultW: 120, defaultH: 80,  decorKey: 'cocina'     },
    { type: 'decoration', label: 'Recepción',  icon: '🛎️', color: '#06b6d4', defaultW: 100, defaultH: 60,  decorKey: 'recepción'  },
    { type: 'decoration', label: 'Columna',    icon: '⬛', color: '#374151', defaultW: 30,  defaultH: 30,  decorKey: 'columna'    },
    { type: 'decoration', label: 'Escaleras',  icon: '🪜', color: '#78716c', defaultW: 80,  defaultH: 60,  decorKey: 'escaleras'  },
    { type: 'decoration', label: 'Elevador',   icon: '🛗', color: '#64748b', defaultW: 60,  defaultH: 60,  decorKey: 'elevador'   },
    { type: 'decoration', label: 'Oficina',    icon: '🗂️', color: '#6366f1', defaultW: 120, defaultH: 80,  decorKey: 'oficina'    },
    { type: 'wall',       label: 'Muro',       icon: '▬', color: '#1e293b', defaultW: 200, defaultH: 20                           },
    { type: 'text',       label: 'Texto',      icon: 'T', color: '#334155', defaultW: 200, defaultH: 30                           },
];

@Component({
    selector: 'app-floor-plan-builder',
    templateUrl: './floor-plan-builder.html',
    standalone: false
})
export class FloorPlanBuilder implements OnInit, OnDestroy {
    @ViewChild('svgCanvas') svgCanvas!: ElementRef<SVGSVGElement>;

    zones: ZoneWithObjects[] = [];
    activeZoneId: number | null = null;
    isLoading = true;
    isSaving = false;
    isEditMode = false;
    successMsg = '';
    errorMsg = '';
    private msgTimer: any;

    // Canvas constants
    readonly CANVAS_W = 1600;
    readonly CANVAS_H = 1000;
    readonly GRID = 20;

    // Zoom / pan
    zoom = 1;
    panX = 0;
    panY = 0;
    isPanning = false;
    panStartX = 0;
    panStartY = 0;
    panStartMouseX = 0;
    panStartMouseY = 0;

    // Drag state
    isDragging = false;
    dragObj: FloorPlanObject | null = null;
    dragOffsetX = 0;
    dragOffsetY = 0;

    // Selection
    selectedObj: FloorPlanObject | null = null;

    // Palette
    tablePalette = TABLE_PALETTE;
    decorPalette = DECOR_PALETTE;

    // Zone management UI
    showZoneModal = false;
    zoneForm = { nombre: '', orden: 0 };
    editingZone: RestaurantZone | null = null;

    // Text input for new text objects
    pendingTextLabel = '';
    showTextModal = false;
    pendingTextItem: PaletteItem | null = null;

    // Unplaced mesas
    unplacedMesas: any[] = [];
    showMesaSelector = false;
    pendingTableItem: PaletteItem | null = null;
    selectedMesaIdForNew: number | null = null;

    constructor(private svc: FloorPlanService, private cdr: ChangeDetectorRef) {}

    ngOnInit() {
        this.loadAll();
    }

    ngOnDestroy() {
        if (this.msgTimer) clearTimeout(this.msgTimer);
    }

    loadAll() {
        this.isLoading = true;
        this.svc.getView().subscribe({
            next: (res) => {
                this.zones = res.zones || [];
                if (!this.activeZoneId && this.zones.length > 0) {
                    this.activeZoneId = this.zones[0].id;
                }
                this.isLoading = false;
                this.cdr.detectChanges();
            },
            error: () => { this.isLoading = false; this.cdr.detectChanges(); }
        });
    }

    get activeZone(): ZoneWithObjects | null {
        return this.zones.find(z => z.id === this.activeZoneId) ?? null;
    }

    get activeObjects(): FloorPlanObject[] {
        return this.activeZone?.objects ?? [];
    }

    selectZone(id: number) {
        this.activeZoneId = id;
        this.selectedObj = null;
    }

    // ── Edit mode ─────────────────────────────────────────────────────

    toggleEditMode() {
        this.isEditMode = !this.isEditMode;
        if (!this.isEditMode) {
            this.selectedObj = null;
            this.showSuccess('Distribución guardada.');
        }
    }

    // ── Zone CRUD ──────────────────────────────────────────────────────

    openZoneModal(zone?: RestaurantZone) {
        this.editingZone = zone || null;
        this.zoneForm = zone
            ? { nombre: zone.nombre, orden: zone.orden }
            : { nombre: '', orden: this.zones.length };
        this.showZoneModal = true;
    }

    closeZoneModal() { this.showZoneModal = false; }

    saveZone() {
        if (!this.zoneForm.nombre.trim()) return;
        if (this.editingZone) {
            this.svc.updateZone(this.editingZone.id, this.zoneForm).subscribe({
                next: () => { this.closeZoneModal(); this.loadAll(); },
                error: () => this.showError('Error al guardar zona.')
            });
        } else {
            this.svc.createZone(this.zoneForm.nombre, this.zoneForm.orden).subscribe({
                next: (res) => {
                    this.closeZoneModal();
                    this.loadAll();
                    if (res.zone) this.activeZoneId = res.zone.id;
                },
                error: () => this.showError('Error al crear zona.')
            });
        }
    }

    deleteZone(zone: RestaurantZone) {
        if (!confirm(`¿Eliminar zona "${zone.nombre}" y todos sus objetos?`)) return;
        this.svc.deleteZone(zone.id).subscribe({
            next: () => {
                if (this.activeZoneId === zone.id) this.activeZoneId = null;
                this.loadAll();
            },
            error: (e) => this.showError(e.error?.message || 'Error al eliminar zona.')
        });
    }

    // ── Palette actions ────────────────────────────────────────────────

    addFromPalette(item: PaletteItem) {
        if (!this.isEditMode) return;
        if (!this.activeZoneId) { this.showError('Selecciona una zona primero.'); return; }

        if (item.type === 'text') {
            this.pendingTextItem = item;
            this.pendingTextLabel = '';
            this.showTextModal = true;
            return;
        }

        if (item.type === 'table') {
            this.pendingTableItem = item;
            this.selectedMesaIdForNew = null;
            this.svc.getUnplacedMesas().subscribe({
                next: (res) => { this.unplacedMesas = res.mesas || []; this.showMesaSelector = true; this.cdr.detectChanges(); },
                error: () => this.showError('Error al cargar mesas disponibles.')
            });
            return;
        }

        this._createObject(item, item.decorKey || item.label.toLowerCase());
    }

    confirmTextAdd() {
        if (!this.pendingTextItem || !this.pendingTextLabel.trim()) return;
        const item = this.pendingTextItem;
        this._createObject(item, this.pendingTextLabel.trim(), this.pendingTextLabel.trim());
        this.showTextModal = false;
        this.pendingTextItem = null;
    }

    confirmTableAdd() {
        if (!this.pendingTableItem) return;
        const item = this.pendingTableItem;
        const mesaId = this.selectedMesaIdForNew || null;
        const center = this._canvasCenter();
        this.svc.createObject({
            zone_id: this.activeZoneId!,
            object_type: item.type,
            shape: item.shape || null,
            label: null,
            pos_x: center.x,
            pos_y: center.y,
            width: item.defaultW,
            height: item.defaultH,
            rotation: 0,
            color: item.color || null,
            z_index: 1,
            mesa_id: mesaId,
        }).subscribe({
            next: (res) => {
                this.showMesaSelector = false;
                if (res.object) this._pushObject(res.object);
                this.cdr.detectChanges();
            },
            error: (e) => this.showError(e.error?.message || 'Error al crear mesa.')
        });
    }

    private _createObject(item: PaletteItem, labelKey: string, customLabel?: string) {
        const center = this._canvasCenter();
        this.svc.createObject({
            zone_id: this.activeZoneId!,
            object_type: item.type,
            shape: item.shape || null,
            label: customLabel || labelKey,
            pos_x: center.x,
            pos_y: center.y,
            width: item.defaultW,
            height: item.defaultH,
            rotation: 0,
            color: item.color || null,
            z_index: item.type === 'wall' ? 0 : 1,
        }).subscribe({
            next: (res) => {
                if (res.object) this._pushObject(res.object);
                this.cdr.detectChanges();
            },
            error: (e) => this.showError(e.error?.message || 'Error al crear objeto.')
        });
    }

    private _pushObject(obj: FloorPlanObject) {
        const zone = this.zones.find(z => z.id === this.activeZoneId);
        if (zone) zone.objects.push(obj);
        this.selectedObj = obj;
    }

    private _canvasCenter(): { x: number; y: number } {
        const cx = (this.CANVAS_W / 2 - this.panX) / this.zoom;
        const cy = (this.CANVAS_H / 2 - this.panY) / this.zoom;
        return { x: Math.round(cx / this.GRID) * this.GRID, y: Math.round(cy / this.GRID) * this.GRID };
    }

    // ── Object selection ───────────────────────────────────────────────

    onObjectMouseDown(event: MouseEvent, obj: FloorPlanObject) {
        event.stopPropagation();
        if (!this.isEditMode || event.button !== 0) return;
        this.selectedObj = obj;
        this.isDragging = false;

        const pt = this.screenToCanvas(event);
        this.dragOffsetX = pt.x - obj.pos_x;
        this.dragOffsetY = pt.y - obj.pos_y;

        const onMove = (e: MouseEvent) => {
            const p = this.screenToCanvas(e);
            const newX = Math.round((p.x - this.dragOffsetX) / this.GRID) * this.GRID;
            const newY = Math.round((p.y - this.dragOffsetY) / this.GRID) * this.GRID;
            if (Math.abs(newX - obj.pos_x) > 1 || Math.abs(newY - obj.pos_y) > 1) {
                this.isDragging = true;
            }
            obj.pos_x = newX;
            obj.pos_y = newY;
            this.cdr.detectChanges();
        };

        const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (this.isDragging) {
                this.saveObjectPosition(obj);
                this.isDragging = false;
            }
        };

        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    }

    onCanvasClick(event: MouseEvent) {
        // Deselect when clicking empty canvas
        if ((event.target as Element).tagName === 'rect' || (event.target as Element).tagName === 'svg') {
            this.selectedObj = null;
        }
    }

    // ── Object property editing ────────────────────────────────────────

    saveObjectProperty(obj: FloorPlanObject, field: string, value: any) {
        this.svc.updateObject(obj.id, { [field]: value }).subscribe({
            next: (res) => {
                if (res.object) Object.assign(obj, res.object);
                this.cdr.detectChanges();
            },
            error: () => this.showError('Error al guardar propiedad.')
        });
    }

    saveObjectPosition(obj: FloorPlanObject) {
        this.svc.batchUpdatePositions([{ id: obj.id, pos_x: obj.pos_x, pos_y: obj.pos_y }]).subscribe({
            error: () => this.showError('Error al guardar posición.')
        });
    }

    deleteSelectedObject() {
        if (!this.isEditMode || !this.selectedObj) return;
        if (!confirm('¿Eliminar este objeto del plano?')) return;
        const id = this.selectedObj.id;
        this.svc.deleteObject(id).subscribe({
            next: () => {
                const zone = this.zones.find(z => z.id === this.activeZoneId);
                if (zone) zone.objects = zone.objects.filter(o => o.id !== id);
                this.selectedObj = null;
                this.cdr.detectChanges();
            },
            error: () => this.showError('Error al eliminar objeto.')
        });
    }

    duplicateSelectedObject() {
        if (!this.isEditMode || !this.selectedObj || !this.activeZoneId) return;
        const src = this.selectedObj;
        this.svc.createObject({
            zone_id: this.activeZoneId,
            object_type: src.object_type,
            shape: src.shape,
            label: src.label,
            pos_x: src.pos_x + 40,
            pos_y: src.pos_y + 40,
            width: src.width,
            height: src.height,
            rotation: src.rotation,
            color: src.color,
            font_size: src.font_size,
            z_index: src.z_index,
            mesa_id: null, // duplicate can't share same mesa
        }).subscribe({
            next: (res) => {
                if (res.object) this._pushObject(res.object);
                this.cdr.detectChanges();
            },
            error: (e) => this.showError(e.error?.message || 'Error al duplicar.')
        });
    }

    onRotationChange(obj: FloorPlanObject, value: string) {
        if (!this.isEditMode) return;
        obj.rotation = Number(value);
        this.saveObjectProperty(obj, 'rotation', obj.rotation);
    }

    onSizeChange(obj: FloorPlanObject, field: 'width' | 'height', value: string) {
        if (!this.isEditMode) return;
        (obj as any)[field] = Math.max(20, Number(value));
        this.saveObjectProperty(obj, field, (obj as any)[field]);
    }

    onLabelChange(obj: FloorPlanObject, value: string) {
        if (!this.isEditMode) return;
        obj.label = value;
        this.saveObjectProperty(obj, 'label', value);
    }

    onColorChange(obj: FloorPlanObject, value: string) {
        if (!this.isEditMode) return;
        obj.color = value;
        this.saveObjectProperty(obj, 'color', value);
    }

    onMesaNumeroChange(obj: FloorPlanObject, value: string) {
        if (!this.isEditMode) return;
        const num = parseInt(value, 10);
        if (!obj.mesa_id || isNaN(num) || num < 1) return;
        this.svc.updateMesa(obj.mesa_id, { numero: num }).subscribe({
            next: () => { obj.mesa_numero = num; this.cdr.detectChanges(); },
            error: (e) => this.showError(e.error?.message || 'Número de mesa en uso.')
        });
    }

    onMesaCapacidadChange(obj: FloorPlanObject, value: string) {
        if (!this.isEditMode) return;
        const cap = parseInt(value, 10);
        if (!obj.mesa_id || isNaN(cap) || cap < 1) return;
        this.svc.updateMesa(obj.mesa_id, { capacidad: cap }).subscribe({
            next: () => { obj.mesa_capacidad = cap; this.cdr.detectChanges(); },
            error: () => this.showError('Error al actualizar capacidad.')
        });
    }

    // ── Zoom / Pan ─────────────────────────────────────────────────────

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
            this.panX = this.panStartX + (event.clientX - this.panStartMouseX);
            this.panY = this.panStartY + (event.clientY - this.panStartMouseY);
            this.cdr.detectChanges();
        }
    }

    @HostListener('document:mouseup')
    onDocumentMouseUp() { this.isPanning = false; }

    zoomIn()       { this.zoom = Math.min(4, this.zoom * 1.2); }
    zoomOut()      { this.zoom = Math.max(0.2, this.zoom / 1.2); }
    fitToScreen()  { this.zoom = 1; this.panX = 0; this.panY = 0; }

    get canvasGroupTransform(): string {
        return `translate(${this.panX}, ${this.panY}) scale(${this.zoom})`;
    }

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

    private screenToCanvas(event: MouseEvent): { x: number; y: number } {
        const svgPt = this.screenToSvg(event);
        return {
            x: (svgPt.x - this.panX) / this.zoom,
            y: (svgPt.y - this.panY) / this.zoom,
        };
    }

    // ── SVG helpers ────────────────────────────────────────────────────

    getObjectTransform(obj: FloorPlanObject): string {
        return `translate(${obj.pos_x}, ${obj.pos_y}) rotate(${obj.rotation}, ${obj.width / 2}, ${obj.height / 2})`;
    }

    getObjectFill(obj: FloorPlanObject): string {
        if (obj.object_type === 'table') return obj.color || '#3b82f6';
        return obj.color || '#94a3b8';
    }

    getObjectStroke(obj: FloorPlanObject): string {
        const sel = this.selectedObj?.id === obj.id;
        if (sel) return '#f59e0b';
        if (obj.object_type === 'table') return '#1e3a5f';
        return '#475569';
    }

    getObjectStrokeWidth(obj: FloorPlanObject): number {
        return this.selectedObj?.id === obj.id ? 3 : 2;
    }

    getTableLabel(obj: FloorPlanObject): string {
        return obj.mesa_numero ? String(obj.mesa_numero) : '?';
    }

    getCapacityLabel(obj: FloorPlanObject): string {
        return obj.mesa_capacidad ? `${obj.mesa_capacidad}p` : '';
    }

    getDecorIcon(obj: FloorPlanObject): string {
        const icons: Record<string, string> = {
            barra: '🍸', escenario: '🎭', planta: '🌿', baños: '🚻',
            cocina: '👨‍🍳', recepción: '🛎️', elevador: '🛗',
            escaleras: '🪜', columna: '⬛', muro: '▬', oficina: '🗂️',
        };
        return icons[obj.label?.toLowerCase() || ''] || '⬜';
    }

    isSelected(obj: FloorPlanObject): boolean {
        return this.selectedObj?.id === obj.id;
    }

    // ── Messages ───────────────────────────────────────────────────────

    showError(msg: string) {
        this.errorMsg = msg;
        if (this.msgTimer) clearTimeout(this.msgTimer);
        this.msgTimer = setTimeout(() => { this.errorMsg = ''; this.cdr.detectChanges(); }, 4000);
    }

    showSuccess(msg: string) {
        this.successMsg = msg;
        if (this.msgTimer) clearTimeout(this.msgTimer);
        this.msgTimer = setTimeout(() => { this.successMsg = ''; this.cdr.detectChanges(); }, 3000);
    }
}

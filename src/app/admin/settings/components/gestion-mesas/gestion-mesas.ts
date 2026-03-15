import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';
import { MesasService, Mesa } from '../../../mesas/mesas.service';
import { EmpleadosService, Empleado } from '../../../empleados/empleados.service';
import { NotificationService } from '../../../../shared/services/notification.service';

@Component({
    selector: 'app-gestion-mesas',
    templateUrl: './gestion-mesas.html',
    standalone: false
})
export class GestionMesas implements OnInit {
    mesas: Mesa[] = [];
    meseros: Empleado[] = [];
    tipoAsignacion: 'estatica' | 'dinamica' = 'estatica';
    isLoading = false;
    isSaving = false;

    showModal = false;
    isEditing = false;
    nuevaMesa = {
        id: null as any,
        numero: null as any,
        capacidad: 4
    };

    constructor(
        private mesasService: MesasService,
        private empleadosService: EmpleadosService,
        private http: HttpClient,
        private cd: ChangeDetectorRef,
        private notify: NotificationService
    ) { }

    ngOnInit(): void {
        this.loadSettings();
        this.loadMesas();
        this.loadMeseros();
    }

    loadSettings() {
        this.http.get(`${environment.apiUrl}/api/negocio`).subscribe({
            next: (res: any) => {
                if (!res.error && res.data) {
                    this.tipoAsignacion = res.data.tipo_asignacion_mesas || 'estatica';
                }
                this.cd.detectChanges();
            }
        });
    }

    loadMesas() {
        this.isLoading = true;
        this.mesasService.getMesas('todos').subscribe({
            next: (res: any) => {
                if (!res.error) {
                    this.mesas = res.mesas;
                }
                this.isLoading = false;
                this.cd.detectChanges();
            },
            error: () => {
                this.notify.error('Error al cargar mesas', 'Error');
                this.isLoading = false;
                this.cd.detectChanges();
            }
        });
    }

    loadMeseros() {
        this.empleadosService.getEmpleadosData().subscribe({
            next: (res: any) => {
                if (!res.error && res.empleados) {
                    this.meseros = res.empleados.filter((e: any) => e.categoria_id === 2);
                }
                this.cd.detectChanges();
            }
        });
    }

    openModal(mesa?: Mesa) {
        if (mesa) {
            this.isEditing = true;
            this.nuevaMesa = {
                id: mesa.id,
                numero: mesa.numero,
                capacidad: mesa.capacidad
            };
        } else {
            this.isEditing = false;
            this.nuevaMesa = {
                id: null,
                numero: null,
                capacidad: 4
            };
        }
        this.showModal = true;
    }

    closeModal() {
        this.showModal = false;
    }

    saveMesa() {
        if (!this.nuevaMesa.numero || this.nuevaMesa.numero <= 0) {
            this.notify.warning('Ingrese un número de mesa válido', 'Validación');
            return;
        }

        this.isSaving = true;
        if (this.isEditing) {
            // Actualmente MesasService no tiene updateMesa completa, solo estado.
            // Implementaremos un update genérico si es necesario o usaremos el de estado.
            // Por simplicidad en este sistema, el usuario suele borrar y crear, 
            // pero vamos a añadir el update al backend si es necesario.
            // De momento, solo permitiremos crear o borrar como en el sistema original
            // o asumiremos que crear con el mismo ID sobreescribe (si el backend lo permite)
            // Revisando MesaController, no hay "update" general.
            this.notify.info('La edición de número/capacidad no está implementada en el API actual, use eliminar y crear.', 'Información');
            this.isSaving = false;
            this.closeModal();
        } else {
            this.mesasService.createMesa(this.nuevaMesa.numero, this.nuevaMesa.capacidad).subscribe({
                next: (res: any) => {
                    if (res.error) {
                        this.notify.error(res.message, 'Error');
                    } else {
                        this.notify.success('Mesa creada correctamente', 'Éxito');
                        this.loadMesas();
                        this.closeModal();
                    }
                    this.isSaving = false;
                    this.cd.detectChanges();
                },
                error: () => {
                    this.notify.error('Error al crear mesa', 'Error');
                    this.isSaving = false;
                    this.cd.detectChanges();
                }
            });
        }
    }

    deleteMesa(mesa: Mesa) {
        if (confirm(`¿Está seguro de eliminar la Mesa ${mesa.numero}?`)) {
            this.mesasService.deleteMesa(mesa.id).subscribe({
                next: (res: any) => {
                    if (res.error) {
                        this.notify.error(res.message, 'Error');
                    } else {
                        this.notify.success('Mesa eliminada', 'Éxito');
                        this.loadMesas();
                    }
                    this.cd.detectChanges();
                }
            });
        }
    }

    assignMesero(mesa: Mesa, event: any) {
        const meseroId = event.target.value ? Number(event.target.value) : null;
        this.mesasService.asignarMesero(mesa.id, meseroId).subscribe({
            next: (res: any) => {
                if (res.error) {
                    this.notify.error(res.message, 'Error');
                } else {
                    this.notify.success('Mesero asignado', 'Éxito');
                    this.loadMesas();
                }
                this.cd.detectChanges();
            }
        });
    }
}

import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { Auth } from '../../auth/auth';
import { NotificationService } from '../../shared/services/notification.service';
import { ThemeService, Theme } from '../../shared/services/theme.service';
import { NotificationSoundService, SoundEvent } from '../../shared/services/notification-sound.service';
import { AppConfigService } from '../../app-config.service';


@Component({
    selector: 'app-settings',
    standalone: false,
    templateUrl: './settings.html',
    styleUrls: ['./settings.scss']
})
export class Configuracion implements OnInit {
    activeTab: 'negocio' | 'perfil' | 'mesas' | 'sonido' = 'negocio';

    isLoading = false;
    isSaving = false;

    negocio: any = {
        nombre: '',
        razon_social: '',
        rfc: '',
        slug: '',
        logo: '',
        direccion: '',
        telefono: '',
        email: '',
        horario: '',
        tipo_asignacion_mesas: 'dinamica',
        redes_sociales: {
            facebook: '',
            instagram: '',
            twitter: '',
            whatsapp: ''
        }
    };

    get menuUrl(): string {
        return window.location.origin + '/menu/' + (this.negocio.slug || '');
    }

    get qrCodeUrl(): string {
        if (!this.negocio.slug) return '';
        const encodedUrl = encodeURIComponent(this.menuUrl);
        return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodedUrl}`;
    }

    downloadQR() {
        if (!this.qrCodeUrl) return;
        const link = document.createElement('a');
        link.href = this.qrCodeUrl;
        link.download = `QR_Menu_${this.negocio.slug}.png`;
        link.target = '_blank';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }

    perfil: any = {
        nombre: '',
        email: '',
        foto_perfil: '',
        password: '',
        password_confirmation: '',
        tema: 'sistema'
    };

    soundSettings: any;
    
    eventLabels: Record<SoundEvent, string> = {

        'plato-listo': 'Platillo Listo (Cocina → Mesero)',
        'nueva-orden': 'Nueva Orden (Mesero → Cocina)',
        'llamado-mesero': 'Llamado de Mesero (Cliente → Mesero)',
        'orden-cobrar': 'Orden Lista para Cobrar (Mesero → Cajero)',
        'notificacion-general': 'Notificación General / Alertas'
    };

    availableSounds = [
        { name: 'Campana Clásica', file: 'bell.mp3' },
        { name: 'Alerta Cocina', file: 'kitchen.mp3' },
        { name: 'Notificación Suave', file: 'notification.mp3' },
        { name: 'Alerta Brillante', file: 'alert.mp3' },
        { name: 'Digital', file: 'digital.mp3' }
    ];


    constructor(
        private http: HttpClient,
        private auth: Auth,
        private cd: ChangeDetectorRef,
        private notify: NotificationService,
        public themeService: ThemeService,
        private soundService: NotificationSoundService,
        private appConfig: AppConfigService
    ) { 
        this.soundSettings = this.soundService.settings;
    }

    ngOnInit(): void {
        const preloadedNegocio = this.appConfig.negocio();
        if (preloadedNegocio) {
            this.negocio = {
                ...preloadedNegocio,
                logo: preloadedNegocio.logo ? (preloadedNegocio.logo.startsWith('http') || preloadedNegocio.logo.startsWith('data:') ? preloadedNegocio.logo : environment.apiUrl + preloadedNegocio.logo) : '',
                redes_sociales: preloadedNegocio.redes_sociales || { facebook: '', instagram: '', twitter: '', whatsapp: '' }
            };
        }
        
        const currentUser = this.auth.usuarioActual();
        if (currentUser) {
            this.perfil = {
                ...currentUser,
                foto_perfil: currentUser.foto_perfil || '',
                password: '',
                password_confirmation: '',
                tema: currentUser.tema || 'sistema'
            };
        }

        this.loadData();
    }

    loadData() {
        this.isLoading = !this.appConfig.negocio();
        // Carga silente en segundo plano si ya tenemos datos, o ruidosa si no
        this.http.get('/api/negocio').subscribe({
            next: (res: any) => {
                if (!res.error && res.data) {
                    this.negocio = {
                        ...res.data,
                        logo: res.data.logo ? (res.data.logo.startsWith('http') || res.data.logo.startsWith('data:') ? res.data.logo : environment.apiUrl + res.data.logo) : '',
                        redes_sociales: res.data.redes_sociales || { facebook: '', instagram: '', twitter: '', whatsapp: '' }
                    };
                }
                this.isLoading = false;
                this.cd.detectChanges();
            },
            error: () => {
                this.notify.error('No se pudo cargar la información del negocio', 'Error de Carga');
                this.isLoading = false;
                this.cd.detectChanges();
            }
        });

        this.http.get('/api/perfil').subscribe({
            next: (res: any) => {
                if (!res.error && res.data) {
                    this.perfil = {
                        ...res.data,
                        foto_perfil: res.data.foto_perfil ? (res.data.foto_perfil.startsWith('http') || res.data.foto_perfil.startsWith('data:') ? res.data.foto_perfil : environment.apiUrl + res.data.foto_perfil) : '',
                        password: '',
                        password_confirmation: '',
                        tema: res.data.tema || 'sistema'
                    };
                }
                this.cd.detectChanges();
            },
            error: () => {
                this.notify.error('No se pudo cargar tu perfil', 'Error de Perfil');
                this.cd.detectChanges();
            }
        });
    }

    saveNegocio() {
        this.isSaving = true;
        this.cd.detectChanges();
        this.http.post('/api/negocio', this.negocio).subscribe({
            next: (res: any) => {
                this.notify.success('La información del negocio se ha guardado correctamente', 'Negocio Actualizado');
                this.isSaving = false;
                this.cd.detectChanges();
            },
            error: (err: any) => {
                this.notify.error(err.error?.message || 'Error al guardar la configuración', 'Error al Guardar');
                this.isSaving = false;
                this.cd.detectChanges();
            }
        });
    }

    savePerfil() {
        if (this.perfil.password && this.perfil.password !== this.perfil.password_confirmation) {
            this.notify.warning('Las contraseñas ingresadas no coinciden entre sí', 'Contraseñas Diferentes');
            return;
        }

        this.isSaving = true;
        this.cd.detectChanges();
        this.http.post('/api/perfil', this.perfil).subscribe({
            next: (res: any) => {
                this.notify.success('Tu perfil ha sido actualizado con éxito', 'Perfil Actualizado');

                // Actualizar info en el Sidebar de forma reactiva
                this.auth.saveUserData({
                    nombre: this.perfil.nombre,
                    foto_perfil: res.data?.foto_perfil || this.perfil.foto_perfil,
                    tema: this.perfil.tema
                });

                this.themeService.setTheme(this.perfil.tema as Theme);

                this.perfil.password = '';
                this.perfil.password_confirmation = '';
                this.isSaving = false;
                this.cd.detectChanges();
            },
            error: (err: any) => {
                this.notify.error(err.error?.message || 'Error al actualizar tu perfil', 'Error en Perfil');
                this.isSaving = false;
                this.cd.detectChanges();
            }
        });
    }

    onFileSelected(event: any, type: 'logo' | 'perfil') {
        const file = event.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e: any) => {
                if (type === 'logo') {
                    this.negocio.logo = e.target.result;
                } else {
                    this.perfil.foto_perfil = e.target.result;
                }
                this.cd.detectChanges();
            };
            reader.readAsDataURL(file);
        }
    }

    async onSoundFileSelected(event: any, soundEvent: string) {
        const file = event.target.files[0];
        if (file) {
            try {
                await this.soundService.uploadCustomSound(soundEvent as SoundEvent, file);
                this.notify.success('Sonido personalizado guardado correctamente');
                this.updateSoundSetting('useSynthetic', false);
            } catch (error) {
                this.notify.error('Error al subir el archivo de sonido');
            }
        }
    }

    updateSoundSetting(key: string, value: any) {
        this.soundService.saveSettings({ [key]: value });
    }

    updateEventSound(event: string, file: string) {
        const current = this.soundSettings().eventSounds;
        this.soundService.saveSettings({
            eventSounds: { ...current, [event]: file }
        });
    }

    testSound(event: string) {
        this.soundService.playSound(event as SoundEvent);
    }
}




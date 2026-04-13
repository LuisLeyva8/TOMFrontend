import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { environment } from '../../../environments/environment';
import { NotificationService } from '../../shared/services/notification.service';
import { AppConfigService } from '../../app-config.service';

@Component({
    selector: 'app-digital-menu',
    standalone: false,
    templateUrl: './digital-menu.html',
    styleUrls: ['./digital-menu.scss']
})
export class DigitalMenu implements OnInit {
    negocio: any = {
        nombre: '',
        slug: environment.business.name.toLowerCase().replace(/\s+/g, '-')
    };
    isLoading = false;
    isSaving = false;
    safePreviewUrl: SafeResourceUrl | null = null;

    constructor(
        private http: HttpClient,
        private cd: ChangeDetectorRef,
        private notify: NotificationService,
        private sanitizer: DomSanitizer,
        private appConfig: AppConfigService
    ) { }

    ngOnInit(): void {
        const preloaded = this.appConfig.negocio();
        if (preloaded) {
            this.negocio = {
                ...preloaded,
                slug: preloaded.slug || environment.business.name.toLowerCase().replace(/\s+/g, '-')
            };
            this.updatePreviewUrl();
        }
        this.loadNegocio();
    }

    loadNegocio() {
        this.isLoading = !this.appConfig.negocio();
        
        const timeoutId = setTimeout(() => {
            if (this.isLoading) {
                this.isLoading = false;
                this.notify.error('Tiempo de espera agotado al cargar el negocio. Revisa tu conexión.', 'Error de Red');
            }
        }, 15000);

        this.http.get('/api/negocio').subscribe({
            next: (res: any) => {
                clearTimeout(timeoutId);
                if (!res.error && res.data) {
                    this.negocio = {
                        ...res.data,
                        slug: res.data.slug || environment.business.name.toLowerCase().replace(/\s+/g, '-')
                    };
                    this.updatePreviewUrl();
                }
                this.isLoading = false;
                this.cd.detectChanges();
            },
            error: () => {
                this.notify.error('Error al cargar información del negocio', 'Error');
                this.isLoading = false;
                this.cd.detectChanges();
            }
        });
    }

    updatePreviewUrl() {
        if (this.negocio.slug) {
            const url = window.location.origin + '/menu/' + this.negocio.slug;
            this.safePreviewUrl = this.sanitizer.bypassSecurityTrustResourceUrl(url);
        } else {
            this.safePreviewUrl = null;
        }
    }

    get menuUrl(): string {
        return window.location.origin + '/menu/' + (this.negocio.slug || '');
    }

    get qrCodeUrl(): string {
        if (!this.negocio.slug) return '';
        const encodedUrl = encodeURIComponent(this.menuUrl);
        return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodedUrl}`;
    }

    saveSlug() {
        if (!this.negocio.slug) {
            this.notify.warning('El slug no puede estar vacío', 'Atención');
            return;
        }

        this.isSaving = true;
        this.http.post('/api/negocio', this.negocio).subscribe({
            next: () => {
                this.notify.success('Slug actualizado correctamente', 'Éxito');
                this.isSaving = false;
                this.updatePreviewUrl();
                this.cd.detectChanges();
            },
            error: (err) => {
                this.notify.error(err.error?.message || 'Error al actualizar el slug', 'Error');
                this.isSaving = false;
                this.cd.detectChanges();
            }
        });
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
}

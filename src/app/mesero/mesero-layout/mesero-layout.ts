import { Component, OnInit, OnDestroy, HostListener, ElementRef } from '@angular/core';
import { Subscription } from 'rxjs';
import { Router } from '@angular/router';
import { Auth } from '../../auth/auth';
import { ThemeService, Theme } from '../../shared/services/theme.service';
import { NotificationService } from '../../shared/services/notification.service';

import { NotificationSoundService } from '../../shared/services/notification-sound.service';
import { CustomerRequestService } from '../../shared/services/customer-request.service';
import { WsService } from '../../shared/services/ws.service';

@Component({
    selector: 'app-mesero-layout',
    standalone: false,
    templateUrl: './mesero-layout.html',
    styleUrls: ['./mesero-layout.scss']
})
export class MeseroLayout implements OnInit, OnDestroy {
    userName = '';
    userInitials = 'M';
    isUserMenuOpen = false;
    imageError = false;

    // Customer Requests
    pendingRequests: any[] = [];
    isRequestsOpen = false;
    private wsSub: Subscription | null = null;
    private wsReconnectSub: Subscription | null = null;

    get userPhoto(): string | null {
        return localStorage.getItem('user_photo');
    }

    navItems = [
        { label: 'Mesas', icon: 'table_restaurant', route: '/mesero/mesas' },
        { label: 'Mis Órdenes', icon: 'receipt_long', route: '/mesero/ordenes' },
    ];

    constructor(
        private authService: Auth,
        private router: Router,
        private eRef: ElementRef,
        public themeService: ThemeService,
        private notificationService: NotificationService,
        private requestService: CustomerRequestService,
        private soundService: NotificationSoundService,
        private wsService: WsService
    ) { }

    @HostListener('document:click', ['$event'])
    clickout(event: any) {
        if (!this.eRef.nativeElement.contains(event.target)) {
            this.isUserMenuOpen = false;
            this.isRequestsOpen = false;
        }
    }

    ngOnInit(): void {
        const name = localStorage.getItem('user_name') || 'Mesero';
        this.userName = name;
        this.userInitials = name.substring(0, 1).toUpperCase();

        this.loadRequests();
        this.wsService.connect();
        this.wsSub = this.wsService.on('request_new').subscribe(() => {
            this.loadRequests();
        });
        // Reload on reconnect to catch any requests missed during disconnect gap
        this.wsReconnectSub = this.wsService.on('ws_connected').subscribe(() => {
            this.loadRequests();
        });
    }

    ngOnDestroy(): void {
        this.wsSub?.unsubscribe();
        this.wsReconnectSub?.unsubscribe();
    }

    loadRequests() {
        this.requestService.getWaiterRequests().subscribe({
            next: (data) => {
                const hadPending = this.pendingRequests.length;
                this.pendingRequests = data;
                
                // If new requests arrived, play sound
                if (data.length > hadPending) {
                    this.soundService.playSound('llamado-mesero');
                    this.notificationService.info(`Nueva solicitud de cliente: ${data[0].message || data[0].request_type}`);
                }
            }
        });
    }

    updateRequestStatus(id: number, status: string) {
        this.requestService.updateRequestStatus(id, status).subscribe({
            next: () => {
                this.pendingRequests = this.pendingRequests.filter(r => r.id !== id);
                this.notificationService.success('Solicitud marcada como atendida');
            }
        });
    }

    saveTheme(): void {
        const current = this.themeService.currentTheme();
        this.authService.syncThemeOnBackend(current).subscribe({
            next: () => {
                this.notificationService.success('Preferencia de tema guardada correctamente');
                this.isUserMenuOpen = false;
            },
            error: () => this.notificationService.error('Error al guardar la preferencia de tema')
        });
    }

    logout(): void {
        this.wsService.disconnect();
        this.authService.logout().subscribe({
            next: () => this.router.navigate(['/login']),
            error: () => this.router.navigate(['/login'])
        });
    }

    handleImageError() {
        this.imageError = true;
    }
}

import { Component, OnInit, HostListener, ElementRef } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '../../auth/auth';
import { ThemeService, Theme } from '../../shared/services/theme.service';
import { NotificationService } from '../../shared/services/notification.service';

@Component({
    selector: 'app-cajero-layout',
    standalone: false,
    templateUrl: './cajero-layout.html',
    styleUrls: ['./cajero-layout.scss']
})
export class CajeroLayout implements OnInit {
    userName = '';
    userInitials = 'C';
    isUserMenuOpen = false;
    imageError = false;

    get userPhoto(): string | null {
        return localStorage.getItem('user_photo');
    }

    navItems = [
        { label: 'Caja', icon: 'point_of_sale', route: '/cajero/caja' },
        { label: 'Mesas', icon: 'table_restaurant', route: '/cajero/mesas' },
        { label: 'Calendario', icon: 'calendar_month', route: '/cajero/calendario' },
    ];

    constructor(
        private authService: Auth,
        private router: Router,
        private eRef: ElementRef,
        public themeService: ThemeService,
        private notificationService: NotificationService
    ) { }

    @HostListener('document:click', ['$event'])
    clickout(event: any) {
        if (!this.eRef.nativeElement.contains(event.target)) {
            this.isUserMenuOpen = false;
        }
    }

    ngOnInit(): void {
        const name = localStorage.getItem('user_name') || 'Cajero';
        this.userName = name;
        this.userInitials = name.substring(0, 1).toUpperCase();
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
        this.authService.logout().subscribe({
            next: () => this.router.navigate(['/login']),
            error: () => this.router.navigate(['/login'])
        });
    }

    handleImageError() {
        this.imageError = true;
    }
}

import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '../../auth/auth';

@Component({
    selector: 'app-mesero-layout',
    standalone: false,
    templateUrl: './mesero-layout.html',
    styleUrls: ['./mesero-layout.scss']
})
export class MeseroLayout implements OnInit {
    userName = '';
    userInitials = 'M';
    isUserMenuOpen = false;

    navItems = [
        { label: 'Mesas', icon: 'table_restaurant', route: '/mesero/mesas' },
        { label: 'Mis Órdenes', icon: 'receipt_long', route: '/mesero/ordenes' },
    ];

    constructor(private authService: Auth, private router: Router) { }

    ngOnInit(): void {
        const name = localStorage.getItem('user_name') || 'Mesero';
        this.userName = name;
        this.userInitials = name.substring(0, 1).toUpperCase();
    }

    logout(): void {
        this.authService.logout().subscribe({
            next: () => this.router.navigate(['/login']),
            error: () => this.router.navigate(['/login'])
        });
    }
}

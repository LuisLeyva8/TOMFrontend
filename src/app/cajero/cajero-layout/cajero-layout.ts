import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '../../auth/auth';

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

    navItems = [
        { label: 'Caja', icon: 'point_of_sale', route: '/cajero/caja' },
    ];

    constructor(private authService: Auth, private router: Router) { }

    ngOnInit(): void {
        const name = localStorage.getItem('user_name') || 'Cajero';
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

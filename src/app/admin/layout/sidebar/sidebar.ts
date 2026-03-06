import { Component, OnInit, HostListener, ElementRef } from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '../../../auth/auth';

interface MenuItem {
  label: string;
  icon: string;
  route: string;
  exact: boolean;
}

@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.html',
  styleUrls: ['./sidebar.scss'],
  standalone: false
})
export class Sidebar implements OnInit {

  menuItems: MenuItem[] = [
    { label: 'Dashboard', icon: 'dashboard', route: '/admin/dashboard', exact: true },
    { label: 'Menú', icon: 'restaurant_menu', route: '/admin/menu', exact: false },
    { label: 'Órdenes', icon: 'receipt_long', route: '/admin/orders', exact: false },
    { label: 'Productos', icon: 'inventory_2', route: '/admin/products', exact: false },
    { label: 'Mesas', icon: 'table_restaurant', route: '/admin/mesas', exact: false },
    { label: 'Empleados', icon: 'group', route: '/admin/employees', exact: false },
    { label: 'Reportes', icon: 'bar_chart', route: '/admin/reports', exact: false },
    { label: 'Inventario', icon: 'shelves', route: '/admin/inventory', exact: false },
    { label: 'Calendario', icon: 'calendar_month', route: '/admin/calendar', exact: false },
    { label: 'Facturación', icon: 'request_quote', route: '/admin/billing', exact: false },
    { label: 'Ayuda', icon: 'help', route: '/admin/help', exact: false }
  ];

  userName: string = 'Administrador';
  userRoleName: string = 'Admin';
  userInitials: string = 'A';
  isUserMenuOpen: boolean = false;

  constructor(
    private authService: Auth,
    private router: Router,
    private eRef: ElementRef
  ) { }

  @HostListener('document:click', ['$event'])
  clickout(event: any) {
    if (!this.eRef.nativeElement.contains(event.target)) {
      this.isUserMenuOpen = false;
    }
  }

  ngOnInit(): void {
    const roleId = localStorage.getItem('user_role');
    const name = localStorage.getItem('user_name');

    if (name) {
      this.userName = name;
      this.userInitials = name.substring(0, 1).toUpperCase();
    }
  }

  logout() {
    this.authService.logout().subscribe({
      next: () => this.router.navigate(['/login']),
      error: () => this.router.navigate(['/login'])
    });
  }
}

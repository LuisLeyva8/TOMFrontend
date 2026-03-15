import { Component, OnInit } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-admin-layout',
  templateUrl: './admin-layout.html',
  styleUrls: ['./admin-layout.scss'],
  standalone: false
})
export class AdminLayout implements OnInit {
  pageTitle: string = 'Dashboard';
  isSidebarOpen: boolean = false;

  constructor(private router: Router) { }

  ngOnInit() {
    // Set initial title based on current url
    this.updateTitleFromUrl(this.router.url);

    // Subscribe to navigation events to update the title
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      this.updateTitleFromUrl(event.urlAfterRedirects);
      this.isSidebarOpen = false; // Close sidebar automatically on navigation (mobile)
    });
  }

  toggleSidebar() {
    this.isSidebarOpen = !this.isSidebarOpen;
  }

  private updateTitleFromUrl(url: string) {
    if (url.includes('/admin/dashboard')) this.pageTitle = 'Dashboard';
    else if (url.includes('/admin/menu')) this.pageTitle = 'Menú';
    else if (url.includes('/admin/orders')) this.pageTitle = 'Órdenes';
    else if (url.includes('/admin/products')) this.pageTitle = 'Productos';
    else if (url.includes('/admin/tables')) this.pageTitle = 'Mesas';
    else if (url.includes('/admin/employees')) this.pageTitle = 'Empleados';
    else if (url.includes('/admin/reports')) this.pageTitle = 'Reportes';
    else if (url.includes('/admin/inventory')) this.pageTitle = 'Inventario';
    else if (url.includes('/admin/calendar')) this.pageTitle = 'Calendario';
    else if (url.includes('/admin/billing')) this.pageTitle = 'Facturación';
    else if (url.includes('/admin/help')) this.pageTitle = 'Ayuda';
    else this.pageTitle = 'ServiCore';
  }
}

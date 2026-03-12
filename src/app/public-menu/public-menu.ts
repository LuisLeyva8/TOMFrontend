import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MenuService, BusinessInfo, MenuCategory } from '../shared/services/menu.service';

@Component({
  selector: 'app-public-menu',
  standalone: false,
  templateUrl: './public-menu.html',
  styleUrls: ['./public-menu.scss']
})
export class PublicMenu implements OnInit {
  restaurant: BusinessInfo | null = null;
  categories: MenuCategory[] = [];
  loading = true;
  error = '';
  slug = '';

  constructor(
    private route: ActivatedRoute,
    private menuService: MenuService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.route.params.subscribe(params => {
      this.slug = params['slug'];
      if (this.slug) {
        this.loadMenu();
      }
    });
  }

  loadMenu() {
    this.loading = true;
    this.error = '';
    console.log('Fetching menu for slug:', this.slug);
    
    // Safety timeout: 15 seconds
    const timeoutId = setTimeout(() => {
      if (this.loading) {
        this.loading = false;
        this.error = 'El servidor está tardando demasiado en responder. Revisa tu conexión.';
      }
    }, 15000);

    this.menuService.getPublicMenu(this.slug).subscribe({
      next: (res: any) => {
        clearTimeout(timeoutId);
        console.log('✅ Menu data received successfully:', res);
        
        if (res && res.error === false) {
          this.restaurant = res.restaurant;
          this.categories = Array.isArray(res.categories) ? res.categories : [];
          
          if (!this.restaurant) {
            console.error('❌ Missing restaurant info in response');
            this.error = 'Información del restaurante no disponible.';
          }
        } else {
          console.error('❌ API returned error:', res?.message);
          this.error = res?.message || 'Error al cargar el menú';
        }
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        clearTimeout(timeoutId);
        console.error('❌ HTTP Error fetching menu:', err);
        this.error = 'No se pudo conectar con el servidor. Revisa tu conexión a internet.';
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  formatPrice(price: number): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN'
    }).format(price);
  }

  scrollToCategory(event: Event, categoryName: string) {
    event.preventDefault();
    const element = document.getElementById(categoryName);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'nearest' });
    }
  }
}

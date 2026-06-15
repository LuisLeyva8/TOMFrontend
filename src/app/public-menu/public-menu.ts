import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MenuService, BusinessInfo, MenuCategory, MenuPromotion } from '../shared/services/menu.service';

@Component({
  selector: 'app-public-menu',
  standalone: false,
  templateUrl: './public-menu.html',
  styleUrls: ['./public-menu.scss']
})
export class PublicMenu implements OnInit {
  restaurant: BusinessInfo | null = null;
  categories: MenuCategory[] = [];
  promotions: MenuPromotion[] = [];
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
          this.promotions = Array.isArray(res.promotions) ? res.promotions : [];
          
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

  get hasSocialMedia(): boolean {
    const s = this.restaurant?.social_media;
    return !!(s?.facebook || s?.instagram || s?.twitter || s?.whatsapp);
  }

  get whatsappUrl(): string {
    const num = (this.restaurant?.social_media?.whatsapp || '').replace(/\D/g, '');
    return `https://wa.me/${num}`;
  }

  get twitterUrl(): string {
    const val = (this.restaurant?.social_media?.twitter || '').replace('@', '').trim();
    return `https://x.com/${val}`;
  }

  get instagramUrl(): string {
    const val = this.restaurant?.social_media?.instagram || '';
    if (val.startsWith('http')) return val;
    return `https://instagram.com/${val.replace('@', '').trim()}`;
  }

  get facebookUrl(): string {
    const val = this.restaurant?.social_media?.facebook || '';
    if (val.startsWith('http')) return val;
    return `https://${val.replace(/^\/+/, '')}`;
  }

  formatPrice(price: number): string {
    return new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: 'MXN'
    }).format(price);
  }

  validityText(p: MenuPromotion): string {
    const parts: string[] = [];
    if (p.dias_semana && p.dias_semana.length > 0) {
      parts.push(p.dias_semana.join(', '));
    } else {
      parts.push('Todos los días');
    }
    if (p.todo_el_dia) {
      parts.push('todo el día');
    } else if (p.hora_inicio && p.hora_fin) {
      parts.push(`${p.hora_inicio} – ${p.hora_fin}`);
    }
    return parts.join(' · ');
  }

  scrollToCategory(event: Event, categoryName: string) {
    event.preventDefault();
    const element = document.getElementById(categoryName);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'nearest' });
    }
  }
}

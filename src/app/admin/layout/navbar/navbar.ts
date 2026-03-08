import { Component, Input, Output, EventEmitter, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { ProductsService, Product } from '../../products/products.service';
import { AiService } from '../../ai.service';
import { interval, Subscription } from 'rxjs';

@Component({
  selector: 'app-navbar',
  templateUrl: './navbar.html',
  styleUrls: ['./navbar.scss'],
  standalone: false
})
export class Navbar implements OnInit, OnDestroy {
  @Input() title: string = 'Dashboard';
  @Output() toggleSidebar = new EventEmitter<void>();

  currentDate: Date = new Date();
  hasNotifications: boolean = false;
  showNotifications: boolean = false;
  aiSpecials: Product[] = [];
  pollSub: Subscription | null = null;
  isProcessing: number | null = null;

  constructor(
    private productsService: ProductsService,
    private aiService: AiService,
    private cdr: ChangeDetectorRef
  ) { }

  get aiEnabled(): boolean {
    return this.aiService.wasteEnabled;
  }

  ngOnInit() {
    if (this.aiEnabled) {
      this.checkAiNotifications();
      // Poll every 30 seconds
      this.pollSub = interval(30000).subscribe(() => this.checkAiNotifications());
    }
  }

  ngOnDestroy() {
    if (this.pollSub) this.pollSub.unsubscribe();
  }

  checkAiNotifications() {
    this.productsService.getProducts().subscribe(res => {
      if (res.productos) {
        // AI Specials are products with "Especial IA:" in name and disabled
        this.aiSpecials = res.productos.filter(p =>
          p.nombre.includes('Especial IA:') && p.habilitado === 0
        );
        this.hasNotifications = this.aiSpecials.length > 0;
        this.cdr.detectChanges();
      }
    });
  }

  toggleNotifications() {
    this.showNotifications = !this.showNotifications;
  }

  approveSpecial(p: Product) {
    this.isProcessing = p.id;
    const formData = new FormData();
    formData.append('id', p.id.toString());
    formData.append('nombre', p.nombre);
    formData.append('descripcion', p.descripcion);
    formData.append('precio', p.precio.toString());
    formData.append('categoria', p.categoria);
    formData.append('habilitado', '1');

    this.productsService.updateProduct(formData).subscribe(res => {
      this.isProcessing = null;
      if (!res.error) {
        this.checkAiNotifications();
      }
      this.cdr.detectChanges();
    });
  }

  deleteSpecial(p: Product) {
    this.isProcessing = p.id;
    this.productsService.deleteProduct(p.id).subscribe(res => {
      this.isProcessing = null;
      if (!res.error) {
        this.checkAiNotifications();
      }
      this.cdr.detectChanges();
    });
  }

  refresh() {
    window.location.reload();
  }
}

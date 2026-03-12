import { Component, Input, Output, EventEmitter, signal } from '@angular/core';
import { NotificationService } from '../../../shared/services/notification.service';

@Component({
  selector: 'app-navbar',
  templateUrl: './navbar.html',
  styleUrls: ['./navbar.scss'],
  standalone: false
})
export class Navbar {
  @Input() title: string = 'Dashboard';
  @Output() toggleSidebar = new EventEmitter<void>();

  notifications: any;

  constructor(private notificationService: NotificationService) {
    this.notifications = this.notificationService.currentNotifications;
  }
}

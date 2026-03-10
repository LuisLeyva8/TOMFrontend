import { Component } from '@angular/core';
import { NotificationService } from '../../services/notification.service';

@Component({
    selector: 'app-notification',
    templateUrl: './notification.html',
    standalone: false
})
export class NotificationComponent {
    notifications: any;

    constructor(private notificationService: NotificationService) {
        this.notifications = this.notificationService.currentNotifications;
    }

    remove(id: number) {
        this.notificationService.remove(id);
    }
}

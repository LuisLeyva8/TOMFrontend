import { Injectable, signal, inject } from '@angular/core';
import { NotificationSoundService, SoundEvent } from './notification-sound.service';

export type NotificationType = 'success' | 'error' | 'info' | 'warning';

export interface Notification {
    id: number;
    message: string;
    type: NotificationType;
    title?: string;
}

@Injectable({
    providedIn: 'root'
})
export class NotificationService {
    private notifications = signal<Notification[]>([]);
    private history = signal<Notification[]>([]);
    private soundService = inject(NotificationSoundService);

    get currentNotifications() {
        return this.notifications;
    }

    get notificationHistory() {
        return this.history;
    }

    show(message: string, type: NotificationType = 'info', title?: string, sound?: SoundEvent) {
        const id = Date.now();
        const newNotification: Notification = { id, message, type, title };

        this.notifications.update(prev => [...prev, newNotification]);
        this.history.update(prev => [newNotification, ...prev]);

        // Default to 'notificacion-general' if no sound is provided
        const soundToPlay = sound || 'notificacion-general';
        this.soundService.playSound(soundToPlay);

        // Auto-remove from active notifications after 5 seconds
        setTimeout(() => {
            this.remove(id);
        }, 5000);
    }

    success(message: string, title: string = 'Éxito', sound?: SoundEvent) {
        this.show(message, 'success', title, sound);
    }

    error(message: string, title: string = 'Error', sound?: SoundEvent) {
        this.show(message, 'error', title, sound);
    }

    info(message: string, title: string = 'Información', sound?: SoundEvent) {
        this.show(message, 'info', title, sound);
    }

    warning(message: string, title: string = 'Advertencia', sound?: SoundEvent) {
        this.show(message, 'warning', title, sound);
    }

    remove(id: number) {
        this.notifications.update(prev => prev.filter(n => n.id !== id));
    }

    removeHistoryItem(id: number) {
        this.history.update(prev => prev.filter(n => n.id !== id));
    }

    clearHistory() {
        this.history.set([]);
    }
}


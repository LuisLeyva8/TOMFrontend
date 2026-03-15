import { Injectable, signal } from '@angular/core';

export type SoundEvent = 'plato-listo' | 'nueva-orden' | 'llamado-mesero' | 'orden-cobrar' | 'notificacion-general';

interface SoundSettings {
    enabled: boolean;
    volume: number;
    eventSounds: Record<SoundEvent, string>;
    customSounds: Record<string, string>; // Base64 strings
    useSynthetic: boolean;
}

@Injectable({
    providedIn: 'root'
})
export class NotificationSoundService {
    private readonly STORAGE_KEY = 'pos_sound_settings';
    private audioCtx: AudioContext | null = null;
    
    // Default settings
    private defaultSettings: SoundSettings = {
        enabled: true,
        volume: 0.7,
        eventSounds: {
            'plato-listo': 'bell.mp3',
            'nueva-orden': 'kitchen.mp3',
            'llamado-mesero': 'alert.mp3',
            'orden-cobrar': 'notification.mp3',
            'notificacion-general': 'notification.mp3'
        },
        customSounds: {},
        useSynthetic: true // Por defecto beeps para asegurar que funcione
    };

    settings = signal<SoundSettings>(this.loadSettings());
    
    private audioQueue: { path: string, type: 'file' | 'base64' | 'synthetic', event?: SoundEvent }[] = [];
    private isPlaying = false;
    private lastPlayTime = 0;
    private readonly DEBOUNCE_TIME = 300; // ms

    constructor() { }

    private loadSettings(): SoundSettings {
        const saved = localStorage.getItem(this.STORAGE_KEY);
        if (saved) {
            try {
                return { ...this.defaultSettings, ...JSON.parse(saved) };
            } catch (e) {
                return this.defaultSettings;
            }
        }
        return this.defaultSettings;
    }

    saveSettings(newSettings: Partial<SoundSettings>) {
        const updated = { ...this.settings(), ...newSettings };
        this.settings.set(updated);
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(updated));
    }

    /**
     * Guarda un sonido personalizado en Base64
     */
    async uploadCustomSound(event: SoundEvent, file: File) {
        return new Promise<void>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
                const base64 = reader.result as string;
                const customSounds = { ...this.settings().customSounds };
                customSounds[event] = base64;
                this.saveSettings({ customSounds });
                resolve();
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    playSound(event: SoundEvent) {
        if (!this.settings().enabled) return;

        const now = Date.now();
        if (now - this.lastPlayTime < this.DEBOUNCE_TIME && this.audioQueue.length > 5) return;

        const customSound = this.settings().customSounds[event];
        const soundFile = this.settings().eventSounds[event];

        if (this.settings().useSynthetic) {
            this.audioQueue.push({ path: '', type: 'synthetic', event });
        } else if (customSound) {
            this.audioQueue.push({ path: customSound, type: 'base64' });
        } else {
            this.audioQueue.push({ path: `assets/sounds/${soundFile}`, type: 'file', event });
        }
        
        this.processQueue();
    }

    private processQueue() {
        if (this.isPlaying || this.audioQueue.length === 0) return;

        this.isPlaying = true;
        const next = this.audioQueue.shift();

        if (next) {
            if (next.type === 'synthetic') {
                this.playSyntheticBeep(next.event!).then(() => {
                    this.isPlaying = false;
                    this.lastPlayTime = Date.now();
                    setTimeout(() => this.processQueue(), 100);
                });
                return;
            }

            const audio = new Audio(next.path);
            audio.volume = this.settings().volume;
            
            audio.onended = () => {
                this.isPlaying = false;
                this.lastPlayTime = Date.now();
                setTimeout(() => this.processQueue(), 100);
            };

            audio.onerror = () => {
                console.warn(`Error playing sound, falling back to synthetic beep`);
                this.playSyntheticBeep(next.event || 'notificacion-general').then(() => {
                    this.isPlaying = false;
                    this.processQueue();
                });
            };

            audio.play().catch(() => {
                this.playSyntheticBeep(next.event || 'notificacion-general').then(() => {
                    this.isPlaying = false;
                    this.processQueue();
                });
            });
        }
    }

    private async playSyntheticBeep(event: SoundEvent) {
        if (!this.audioCtx) {
            this.audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        }

        if (this.audioCtx.state === 'suspended') {
            await this.audioCtx.resume();
        }

        const vol = this.settings().volume;
        
        // Diferentes patrones de beeps por evento
        switch(event) {
            case 'nueva-orden':
                await this.beep(880, 0.1, vol);
                await new Promise(r => setTimeout(r, 100));
                await this.beep(880, 0.1, vol);
                break;
            case 'plato-listo':
                await this.beep(660, 0.15, vol);
                await this.beep(880, 0.15, vol);
                break;
            case 'llamado-mesero':
                await this.beep(1000, 0.05, vol);
                await new Promise(r => setTimeout(r, 50));
                await this.beep(1000, 0.05, vol);
                await new Promise(r => setTimeout(r, 50));
                await this.beep(1000, 0.2, vol);
                break;
            case 'notificacion-general': // Usado para AGOTADO
                await this.beep(330, 0.4, vol); // Tono bajo y largo (alerta)
                break;
            case 'orden-cobrar':
                await this.beep(550, 0.1, vol);
                await new Promise(r => setTimeout(r, 100));
                await this.beep(750, 0.3, vol);
                break;
            default:
                await this.beep(440, 0.2, vol);
        }

    }

    private beep(freq: number, duration: number, volume: number) {
        return new Promise<void>(resolve => {
            if (!this.audioCtx) return resolve();
            
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);

            gain.gain.setValueAtTime(volume, this.audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + duration);

            osc.connect(gain);
            gain.connect(this.audioCtx.destination);

            osc.start();
            osc.stop(this.audioCtx.currentTime + duration);
            
            osc.onended = () => resolve();
        });
    }
}


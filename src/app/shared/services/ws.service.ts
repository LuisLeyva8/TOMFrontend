import { Injectable, NgZone } from '@angular/core';
import { Observable, Subject, filter } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface WsEvent {
  type: string;
  [key: string]: any;
}

@Injectable({ providedIn: 'root' })
export class WsService {
  private ws: WebSocket | null = null;
  private messages$ = new Subject<WsEvent>();
  private reconnectTimer: any;
  private heartbeatTimer: any;
  private intentionalClose = false;

  constructor(private ngZone: NgZone) {}

  connect(): void {
    if (
      this.ws?.readyState === WebSocket.OPEN ||
      this.ws?.readyState === WebSocket.CONNECTING
    ) {
      return;
    }
    const token = localStorage.getItem('jwt_token');
    if (!token) return;

    const apiUrl = (environment.apiUrl as string) || '';
    const wsBase = apiUrl
      ? apiUrl.replace(/^https:\/\//, 'wss://').replace(/^http:\/\//, 'ws://')
      : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;

    this.intentionalClose = false;

    try {
      this.ws = new WebSocket(`${wsBase}/api/ws?token=${encodeURIComponent(token)}`);
    } catch {
      return;
    }

    this.ws.onopen = () => {
      this.startHeartbeat();
      this.ngZone.run(() => this.messages$.next({ type: 'ws_connected' }));
    };

    this.ws.onmessage = (event) => {
      try {
        const msg: WsEvent = JSON.parse(event.data);
        if (msg.type === 'ping') return; // ignore server heartbeats
        this.ngZone.run(() => this.messages$.next(msg));
      } catch {}
    };

    this.ws.onclose = () => {
      this.stopHeartbeat();
      if (!this.intentionalClose) {
        this.reconnectTimer = setTimeout(() => this.connect(), 3000);
      }
    };

    this.ws.onerror = () => {
      this.ws?.close();
    };
  }

  on(type: string): Observable<WsEvent> {
    return this.messages$.pipe(filter((m) => m.type === type));
  }

  disconnect(): void {
    this.intentionalClose = true;
    clearTimeout(this.reconnectTimer);
    this.stopHeartbeat();
    this.ws?.close();
    this.ws = null;
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send('ping');
      }
    }, 25000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
}

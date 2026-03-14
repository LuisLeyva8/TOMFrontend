import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface CustomerRequest {
    table_id?: number | null;
    request_type: string;
    message?: string | null;
}

@Injectable({
    providedIn: 'root'
})
export class CustomerRequestService {
    private get apiUrl(): string {
        const host = window.location.hostname;
        const apiBase = (host.includes('.ms') || host.includes('.com') || environment.production) 
            ? '/api' 
            : (environment.apiUrl || '') + '/api';
        return apiBase;
    }

    constructor(private http: HttpClient) { }

    sendPublicRequest(token: string, request: any): Observable<any> {
        return this.http.post(`${this.apiUrl}/public/request/${token}`, request);
    }

    getPublicInfo(token: string): Observable<any> {
        return this.http.get(`${this.apiUrl}/public/info/${token}`);
    }

    getPublicTables(): Observable<any> {
        return this.http.get(`${this.apiUrl}/public/tables`);
    }

    getWaiterRequests(): Observable<any[]> {
        return this.http.get<any[]>(`${this.apiUrl}/mesero/requests`);
    }

    updateRequestStatus(id: number, status: string): Observable<any> {
        return this.http.patch(`${this.apiUrl}/mesero/requests/${id}`, { status });
    }

    generateQrToken(userId: number): Observable<any> {
        return this.http.post(`${this.apiUrl}/admin/usuario/${userId}/qr-token`, {});
    }
}

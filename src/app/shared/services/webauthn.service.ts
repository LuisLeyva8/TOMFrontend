import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, from, throwError } from 'rxjs';
import { switchMap, map, catchError } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class WebAuthnService {

  private apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) { }

  /**
   * Register a new credential
   */
  register(usuarioId: number): Observable<any> {
    return this.http.post(`${this.apiUrl}/api/webauthn/register-options`, { usuario_id: usuarioId }).pipe(
      switchMap((options: any) => {
        // Prepare options for navigator.credentials.create
        const creationOptions: any = {
          publicKey: {
            ...options,
            challenge: this.base64ToBuffer(options.challenge),
            user: {
              ...options.user,
              id: this.base64ToBuffer(options.user.id)
            }
          }
        };

        return from(navigator.credentials.create(creationOptions)).pipe(
          switchMap((credential: any) => {
            // Encode the credential to send back to the server
            const attestation = {
              id: credential.id,
              rawId: this.bufferToBase64(credential.rawId),
              type: credential.type,
              response: {
                attestationObject: this.bufferToBase64(credential.response.attestationObject),
                clientDataJSON: this.bufferToBase64(credential.response.clientDataJSON)
              }
            };

            return this.http.post(`${this.apiUrl}/api/webauthn/register-confirm`, {
              usuario_id: usuarioId,
              attestation: attestation
            });
          })
        );
      }),
      catchError(err => {
        console.error('WebAuthn Registration Error:', err);
        return throwError(() => err);
      })
    );
  }

  /**
   * Login with an existing credential
   */
  login(usuario?: string, credentialId?: string): Observable<any> {
    const payload: any = {};
    if (usuario) payload.usuario = usuario;
    if (credentialId) payload.credential_id = credentialId;

    return this.http.post(`${this.apiUrl}/api/webauthn/login-options`, payload).pipe(
      switchMap((options: any) => {
        console.log('WebAuthn Login Options:', options);
        
        const publicKey: any = {
          ...options,
          challenge: this.base64ToBuffer(options.challenge),
          userVerification: 'preferred'
        };

        // Solo añadir allowCredentials si vienen en la respuesta (flujo con usuario conocido)
        if (options.allowCredentials && options.allowCredentials.length > 0) {
          publicKey.allowCredentials = options.allowCredentials.map((cred: any) => ({
            ...cred,
            id: this.base64ToBuffer(cred.id)
          }));
        }

        const assertionOptions: any = { publicKey };

        console.log('Requesting credentials.get with options:', assertionOptions);
        return from(navigator.credentials.get(assertionOptions)).pipe(
          switchMap((credential: any) => {
            console.log('Credential received:', credential);
            const assertion = {
              id: credential.id,
              rawId: this.bufferToBase64(credential.rawId),
              type: credential.type,
              response: {
                authenticatorData: this.bufferToBase64(credential.response.authenticatorData),
                clientDataJSON: this.bufferToBase64(credential.response.clientDataJSON),
                signature: this.bufferToBase64(credential.response.signature),
                userHandle: credential.response.userHandle ? this.bufferToBase64(credential.response.userHandle) : null
              }
            };

            const confirmPayload: any = { assertion };
            if (usuario) confirmPayload.usuario = usuario;

            return this.http.post(`${this.apiUrl}/api/webauthn/login-confirm`, confirmPayload);
          })
        );
      }),
      catchError(err => {
        console.error('WebAuthn Login Error:', err);
        return throwError(() => err);
      })
    );
  }

  // --- Helpers ---

  private base64ToBuffer(base64: string): ArrayBuffer {
    // Handle base64url by replacing characters and adding padding if needed
    const str = base64.replace(/-/g, '+').replace(/_/g, '/');
    const binary = window.atob(str);
    const buffer = new ArrayBuffer(binary.length);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return buffer;
  }

  private bufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    // Return standard base64
    return window.btoa(binary);
  }

  /**
  /**
   * Check if WebAuthn is supported by this browser
   */
  isSupported(): boolean {
    // In many browsers, PublicKeyCredential is only defined in secure contexts.
    return !!window.PublicKeyCredential;
  }
}

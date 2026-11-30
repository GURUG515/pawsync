import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { OktaAuth } from '@okta/okta-auth-js';
import { environment } from '../../environments/environment';
import {
  OidcConfigResponse,
  TokenResponse,
  UserContext,
} from '../models/domain.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly oktaAuth = inject(OktaAuth, { optional: true });

  // Access token kept strictly in Angular memory (never localStorage/sessionStorage)
  private readonly _token = signal<string | null>(null);
  private readonly _user = signal<UserContext | null>(null);
  private readonly _oidcConfig = signal<OidcConfigResponse | null>(null);
  private readonly _loading = signal<boolean>(true);
  private readonly _error = signal<string | null>(null);

  readonly token = this._token.asReadonly();
  readonly user = this._user.asReadonly();
  readonly oidcConfig = this._oidcConfig.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly isAuthenticated = computed(() => this._user() !== null && this._token() !== null);
  readonly isAdmin = computed(() => this._user()?.role === 'TENANT_ADMIN');

  async initialize(): Promise<void> {
    this._loading.set(true);
    this._error.set(null);

    try {
      const cfg = await firstValueFrom(
        this.http.get<OidcConfigResponse>(`${environment.apiBaseUrl}/auth/oidc/config`)
      );
      this._oidcConfig.set(cfg);

      // Handle real Okta redirect callback if AUTH_MODE=okta
      if (cfg.mode === 'okta' && this.oktaAuth) {
        if (window.location.pathname === '/login/callback') {
          await this.oktaAuth.handleLoginRedirect();
          window.history.replaceState({}, document.title, '/');
        }
        const accessToken = this.oktaAuth.getAccessToken();
        if (accessToken) {
          this._token.set(accessToken);
          const me = await firstValueFrom(
            this.http.get<UserContext>(`${environment.apiBaseUrl}/me`)
          );
          this._user.set(me);
        }
        return;
      }

      // Support optional ?autostart=1 preview bootstrap for local simulator mode
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1' && cfg.accounts.length > 0) {
        await this.signInWithDirectoryEmail(cfg.accounts[0].email);
      }
    } catch (err) {
      console.log(err)
      this._error.set(this.extractMessage(err, 'Failed to load Okta OIDC configuration'));
    } finally {
      this._loading.set(false);
    }
  }

  async signInWithDirectoryEmail(email: string): Promise<void> {
    this._error.set(null);
    this._loading.set(true);

    try {
      // Clear current context first so child components never issue stale-tenant requests
      this._user.set(null);
      this._token.set(null);

      const tok = await firstValueFrom(
        this.http.post<TokenResponse>(`${environment.apiBaseUrl}/auth/oidc/token`, { email })
      );
      this._token.set(tok.accessToken);

      const me = await firstValueFrom(
        this.http.get<UserContext>(`${environment.apiBaseUrl}/me`)
      );
      this._user.set(me);
    } catch (err) {
      this._token.set(null);
      this._user.set(null);
      this._error.set(this.extractMessage(err, 'OIDC sign-in failed'));
      throw err;
    } finally {
      this._loading.set(false);
    }
  }

  async signInWithOktaPkce(): Promise<void> {
    if (!this.oktaAuth) {
      this._error.set('OktaAuth client is not configured');
      return;
    }
    await this.oktaAuth.signInWithRedirect();
  }

  async signOut(): Promise<void> {
    this._token.set(null);
    this._user.set(null);
    this._error.set(null);
    if (this._oidcConfig()?.mode === 'okta' && this.oktaAuth) {
      await this.oktaAuth.signOut();
    }
  }

  getToken(): string | null {
    return this._token();
  }

  private extractMessage(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { message?: string; error?: string } | null;
      return body?.message || body?.error || fallback;
    }
    return err instanceof Error ? err.message : fallback;
  }
}

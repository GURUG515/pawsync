import { Component, inject, signal } from '@angular/core';
import { AuthService } from '../services/auth.service';
import { environment } from '../../environments/environment';

@Component({
  selector: 'app-login',
  standalone: true,
  template: `
    <div class="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-10">
      <div class="max-w-lg w-full mx-auto bg-white border border-slate-200 rounded-xl shadow-sm p-8">
        <div class="flex items-center gap-3 mb-6">
          <div class="w-10 h-10 rounded-lg bg-teal-700 text-white flex items-center justify-center font-semibold text-base">
            PS
          </div>
          <div>
            <h1 class="text-xl font-semibold text-slate-900 tracking-tight">PawSync</h1>
            <p class="text-sm text-slate-600">Multi-Tenant Pet Care Scheduling</p>
          </div>
        </div>

        <div class="mb-6 pb-5 border-b border-slate-200">
          <h2 class="text-base font-semibold text-slate-900 mb-1">
            Sign in with Okta Single Sign-On
          </h2>
          <p class="text-sm text-slate-600 leading-relaxed">
            Tenant isolation is derived server-side from your verified OIDC identity token. Select a directory profile or connect via Okta PKCE.
          </p>
        </div>

        @if (auth.error()) {
          <div class="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {{ auth.error() }}
          </div>
        }

        @if (auth.oidcConfig()?.mode === 'okta') {
          <button
            type="button"
            (click)="auth.signInWithOktaPkce()"
            [disabled]="auth.loading()"
            class="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-medium text-sm transition cursor-pointer disabled:opacity-60"
          >
            Continue to Okta Login ({{ oidcIssuer }})
          </button>
        } @else {
          <div class="space-y-2.5 mb-5">
            @for (acct of auth.oidcConfig()?.accounts ?? []; track acct.oktaSubject) {
              <button
                type="button"
                (click)="signIn(acct.email)"
                [disabled]="signingInEmail() !== null"
                class="w-full text-left px-4 py-3 rounded-lg border border-slate-200 hover:border-teal-600 hover:bg-teal-50/40 transition flex items-center justify-between gap-4 cursor-pointer disabled:opacity-60"
              >
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="font-semibold text-sm text-slate-900 truncate">{{ acct.name }}</span>
                    <span class="text-xs font-mono text-slate-500">{{ acct.role }}</span>
                  </div>
                  <div class="text-xs text-slate-600 mt-0.5 truncate">
                    {{ acct.email }} · <span class="font-medium text-slate-800">{{ acct.tenantName }}</span>
                  </div>
                </div>
                <span class="text-xs font-medium text-teal-700 shrink-0">
                  {{ signingInEmail() === acct.email ? 'Signing in…' : 'Sign in →' }}
                </span>
              </button>
            } @empty {
              <p class="text-sm text-slate-500 py-4 text-center">
                No OIDC directory profiles loaded from backend.
              </p>
            }
          </div>

          <div class="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-3 text-xs text-slate-600 space-y-1">
            <div class="font-medium text-slate-800">Okta OIDC Configuration (Hardcoded Sandbox Defaults)</div>
            <div class="font-mono text-[11px] break-all">
              Issuer: {{ auth.oidcConfig()?.issuer ?? oidcIssuer }}
            </div>
            <div class="font-mono text-[11px] break-all">
              Client ID: {{ auth.oidcConfig()?.clientId ?? oidcClientId }}
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class LoginComponent {
  protected readonly auth = inject(AuthService);
  protected readonly signingInEmail = signal<string | null>(null);
  protected readonly oidcIssuer = environment.okta.issuer;
  protected readonly oidcClientId = environment.okta.clientId;

  async signIn(email: string): Promise<void> {
    this.signingInEmail.set(email);
    try {
      await this.auth.signInWithDirectoryEmail(email);
    } finally {
      this.signingInEmail.set(null);
    }
  }
}

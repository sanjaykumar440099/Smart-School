import { TenantConfigService } from '../tenant/tenant-config.service';
import { DOCUMENT } from '@angular/common';
import { HttpBackend, HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';

export type SessionKind = 'platform' | 'school';

interface TokenPair {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

export interface AuthSession extends TokenPair {
  kind: SessionKind;
  schoolId?: string;
  userId?: string;
  role?: string;
  permissions?:string[];
  expiresAt: number;
}

const SESSION_STORAGE_KEY = 'smart-school.auth-session.v1';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly tenant = inject(TenantConfigService);
  private readonly http = inject(HttpClient);
  private readonly refreshHttp = new HttpClient(inject(HttpBackend));
  private readonly document = inject(DOCUMENT);
  private readonly current = signal<AuthSession | null>(this.readStoredSession());
  private refreshInFlight: Promise<boolean> | null = null;

  readonly session = this.current.asReadonly();
  readonly platformRole = computed(() => {
    const session = this.current();
    if (session?.kind !== 'platform') return '';
    try { return JSON.parse(atob(session.accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role as string; } catch { return ''; }
  });
  readonly platformHome = computed(() => this.platformRole() === 'PLATFORM_SUPPORT' ? '/platform/support' : this.platformRole() === 'PLATFORM_BILLING' ? '/platform/billing' : '/platform/dashboard');
  readonly isAuthenticated = computed(() => this.current() !== null);
  readonly accessToken = computed(() => this.current()?.accessToken ?? null);

  async loginPlatform(email: string, password: string): Promise<void> {
    const tokens = await firstValueFrom(
      this.http.post<TokenPair>('/api/v1/auth/platform/login', { email, password }).pipe(timeout({ first: 15_000 })),
    );
    this.setSession({ ...tokens, kind: 'platform', expiresAt: Date.now() + tokens.expiresIn * 1000 });
  }

  async loginSchool(email: string, password: string): Promise<void> {
    const tokens = await firstValueFrom(
      this.http.post<TokenPair>('/api/v1/auth/school/login', { email, password }).pipe(timeout({ first: 15_000 })),
    );
    const sessionResponse = await firstValueFrom(
      this.http.post<{ user: { id: string; schoolId: string; role: string; permissions: string[] } }>('/api/v1/auth/school/session', {}, {
        headers: { Authorization: `Bearer ${tokens.accessToken}` },
      }).pipe(timeout({ first: 15_000 })),
    );
    if (!this.tenant.schoolId) await this.tenant.initialize();
    if (!this.tenant.schoolId || sessionResponse.user.schoolId !== this.tenant.schoolId) {
      this.clear();
      throw new Error('School identity could not be verified');
    }
    this.setSession({ ...tokens, kind: 'school', userId: sessionResponse.user.id, schoolId: sessionResponse.user.schoolId, role: sessionResponse.user.role, permissions:sessionResponse.user.permissions, expiresAt: Date.now() + tokens.expiresIn * 1000 });
  }

  validateSchool(): boolean {
    const session = this.current();
    if (session?.kind === 'school' && (!this.tenant.schoolId || session.schoolId !== this.tenant.schoolId)) {
      this.clear();
      return false;
    }
    return true;
  }

  async refreshIfNeeded(): Promise<boolean> {
    const session = this.current();
    if (!session || !this.validateSchool()) return false;
    return session.expiresAt - Date.now() > 60_000 ? true : this.refresh();
  }

  refresh(): Promise<boolean> {
    if (this.refreshInFlight) return this.refreshInFlight;
    const session = this.current();
    if (!session) return Promise.resolve(false);
    const endpoint = session.kind === 'platform' ? 'platform' : 'school';
    this.refreshInFlight = firstValueFrom(
      this.refreshHttp.post<TokenPair>(`${environment.apiUrl.replace(/\/+$/, '')}/auth/${endpoint}/refresh`, { refreshToken: session.refreshToken }, {
        headers: { 'X-Tenant-Host': environment.tenantHost || this.document.location.hostname },
      }).pipe(timeout({ first: 15_000 })),
    ).then((tokens) => {
      if (this.current() !== session) return false;
      this.setSession({ ...session, ...tokens, expiresAt: Date.now() + tokens.expiresIn * 1000 });
      return true;
    }).catch(() => {
      if (this.current() === session) this.clear();
      return false;
    }).finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  async logout(): Promise<void> {
    const session = this.current();
    this.clear();
    if (!session) return;
    const endpoint = session.kind === 'platform' ? 'platform' : 'school';
    await firstValueFrom(
      this.http.post(`/api/v1/auth/${endpoint}/logout`, { refreshToken: session.refreshToken }).pipe(timeout({ first: 15_000 })),
    ).catch(() => undefined);
  }

  clear(): void {
    this.current.set(null);
    this.removeStoredSession();
  }

  private setSession(session: AuthSession): void {
    this.current.set(session);
    try {
      this.sessionStorage()?.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Keep the in-memory session if browser storage is unavailable.
    }
  }

  private readStoredSession(): AuthSession | null {
    try {
      const stored = this.sessionStorage()?.getItem(SESSION_STORAGE_KEY);
      if (!stored) return null;

      const value: unknown = JSON.parse(stored);
      if (!value || typeof value !== 'object') return null;
      const session = value as Partial<AuthSession>;
      const valid =
        (session.kind === 'platform' || session.kind === 'school') &&
        typeof session.accessToken === 'string' &&
        session.accessToken.length > 0 &&
        typeof session.refreshToken === 'string' &&
        session.refreshToken.length > 0 &&
        session.tokenType === 'Bearer' &&
        typeof session.expiresIn === 'number' &&
        Number.isFinite(session.expiresIn) &&
        typeof session.expiresAt === 'number' &&
        Number.isFinite(session.expiresAt) &&
        (session.kind !== 'school' || (typeof session.schoolId === 'string' && typeof session.role === 'string'));

      if (valid) return session as AuthSession;
      this.removeStoredSession();
    } catch {
      this.removeStoredSession();
    }
    return null;
  }

  private removeStoredSession(): void {
    try {
      this.sessionStorage()?.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Session clearing must still work when browser storage is unavailable.
    }
  }

  private sessionStorage(): Storage | null {
    try {
      return this.document.defaultView?.sessionStorage ?? null;
    } catch {
      return null;
    }
  }
}

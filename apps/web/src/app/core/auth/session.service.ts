import { HttpBackend, HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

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
  role?: string;
  expiresAt: number;
}

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly http = inject(HttpClient);
  private readonly refreshHttp = new HttpClient(inject(HttpBackend));
  private readonly current = signal<AuthSession | null>(null);
  private refreshInFlight: Promise<boolean> | null = null;

  readonly session = this.current.asReadonly();
  readonly isAuthenticated = computed(() => this.current() !== null);
  readonly accessToken = computed(() => this.current()?.accessToken ?? null);

  async loginPlatform(email: string, password: string): Promise<void> {
    const tokens = await firstValueFrom(
      this.http.post<TokenPair>('/api/v1/auth/platform/login', { email, password }).pipe(timeout({ first: 15_000 })),
    );
    this.current.set({ ...tokens, kind: 'platform', expiresAt: Date.now() + tokens.expiresIn * 1000 });
  }

  async loginSchool(email: string, password: string): Promise<void> {
    const tokens = await firstValueFrom(
      this.http.post<TokenPair>('/api/v1/auth/school/login', { email, password }).pipe(timeout({ first: 15_000 })),
    );
    const sessionResponse = await firstValueFrom(
      this.http.post<{ user: { schoolId: string; role: string } }>('/api/v1/auth/school/session', {}, {
        headers: { Authorization: `Bearer ${tokens.accessToken}` },
      }).pipe(timeout({ first: 15_000 })),
    );
    this.current.set({ ...tokens, kind: 'school', schoolId: sessionResponse.user.schoolId, role: sessionResponse.user.role, expiresAt: Date.now() + tokens.expiresIn * 1000 });
  }

  async refreshIfNeeded(): Promise<boolean> {
    const session = this.current();
    if (!session) return false;
    return session.expiresAt - Date.now() > 60_000 ? true : this.refresh();
  }

  refresh(): Promise<boolean> {
    if (this.refreshInFlight) return this.refreshInFlight;
    const session = this.current();
    if (!session) return Promise.resolve(false);
    const endpoint = session.kind === 'platform' ? 'platform' : 'school';
    this.refreshInFlight = firstValueFrom(
      this.refreshHttp.post<TokenPair>(`/api/v1/auth/${endpoint}/refresh`, { refreshToken: session.refreshToken }).pipe(timeout({ first: 15_000 })),
    ).then((tokens) => {
      if (this.current() !== session) return false;
      this.current.set({ ...session, ...tokens, expiresAt: Date.now() + tokens.expiresIn * 1000 });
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
    this.current.set(null);
    if (!session) return;
    const endpoint = session.kind === 'platform' ? 'platform' : 'school';
    await firstValueFrom(
      this.http.post(`/api/v1/auth/${endpoint}/logout`, { refreshToken: session.refreshToken }).pipe(timeout({ first: 15_000 })),
    ).catch(() => undefined);
  }

  clear(): void {
    this.current.set(null);
  }
}

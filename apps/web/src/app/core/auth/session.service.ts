import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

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
}

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly http = inject(HttpClient);
  private readonly current = signal<AuthSession | null>(null);

  readonly session = this.current.asReadonly();
  readonly isAuthenticated = computed(() => this.current() !== null);
  readonly accessToken = computed(() => this.current()?.accessToken ?? null);

  async loginPlatform(email: string, password: string): Promise<void> {
    const tokens = await firstValueFrom(
      this.http.post<TokenPair>('/api/v1/auth/platform/login', { email, password }),
    );
    this.current.set({ ...tokens, kind: 'platform' });
  }

  async loginSchool(email: string, password: string): Promise<void> {
    const tokens = await firstValueFrom(
      this.http.post<TokenPair>('/api/v1/auth/school/login', { email, password }),
    );
    const sessionResponse = await firstValueFrom(
      this.http.post<{ user: { schoolId: string } }>('/api/v1/auth/school/session', {}, {
        headers: { Authorization: `Bearer ${tokens.accessToken}` },
      }),
    );
    this.current.set({ ...tokens, kind: 'school', schoolId: sessionResponse.user.schoolId });
  }

  async logout(): Promise<void> {
    const session = this.current();
    this.current.set(null);
    if (!session) return;
    const endpoint = session.kind === 'platform' ? 'platform' : 'school';
    await firstValueFrom(
      this.http.post(`/api/v1/auth/${endpoint}/logout`, { refreshToken: session.refreshToken }),
    ).catch(() => undefined);
  }

  clear(): void {
    this.current.set(null);
  }
}

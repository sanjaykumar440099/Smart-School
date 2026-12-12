import { HttpClient } from '@angular/common/http';
import { inject, Injectable, linkedSignal, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom, timeout } from 'rxjs';

export interface PlatformStats {
  totalSchools: number;
  inactiveSchools: number;
  subscriptions: { active: number; pending: number; other: number };
  growth: { key: string; label: string; value: number }[];
  activeSchools: number;
  provisioning: number;
  failedProvisioning: number;
}

@Injectable()
export class PlatformNavigationStateService {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly search = linkedSignal(() => this.query().get('search') ?? '');
  readonly overview = signal<PlatformStats | null>(null);
  private pending?: Promise<PlatformStats>;

  refresh(): Promise<PlatformStats> {
    return this.pending ??= firstValueFrom(
      this.http.get<PlatformStats>('/api/v1/platform/dashboard').pipe(timeout({ first: 8_000 })),
    ).then(stats => {
      this.overview.set(stats);
      return stats;
    }).finally(() => { this.pending = undefined; });
  }
}

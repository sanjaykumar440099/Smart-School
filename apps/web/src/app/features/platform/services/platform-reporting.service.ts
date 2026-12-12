import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

export interface Insights {
  previous: { date: string; active: number; students: number; parents: number; tracked: number } | null;
  priorRevenue: number;
  asOf: string;
  fiscalStart: string;
  registered: number;
  active: number;
  parents: number;
  ytd: number;
  newSchools: number;
  overdueJobs: number;
  series: { key: string; schools: number; revenue: number }[];
  activity: { id: string; action: string; createdAt: string; school: { name: string } | null }[];
  renewals: { start: string; end: string; schools: { id: string; name: string }[] }[];
  distribution: { name: string; count: number }[];
}
export interface FleetRow {
  id: string;
  name: string;
  students: number | null;
  buses: number | null;
  tracked: number | null;
}
@Injectable({ providedIn: 'root' })
export class PlatformReportingService {
  private readonly http = inject(HttpClient);
  overview() {
    return firstValueFrom(this.http.get<Insights>('/api/v1/platform/insights').pipe(timeout(8000)));
  }
  fleet() {
    return firstValueFrom(this.http.get<FleetRow[]>('/api/v1/platform/insights/fleet').pipe(timeout(60000)));
  }
}

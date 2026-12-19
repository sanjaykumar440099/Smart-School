import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, shareReplay } from 'rxjs';
import type { Options, Child, Lookup, Marksheet, Verification } from '../models/results';
@Injectable()
export class ResultsService {
  private http = inject(HttpClient);
  private root = '/api/v1/';
  readonly options = this.http
    .get<Options>(this.root + 'public/results/options')
    .pipe(shareReplay({ bufferSize: 1, refCount: true }));
  verify(token: string) {
    return this.http.get<Verification>(
      this.root + 'public/verify-result/' + encodeURIComponent(token),
    );
  }
  async login(email: string, password: string) {
    const pair = await firstValueFrom(
      this.http.post<{ accessToken: string; refreshToken: string }>(
        this.root + 'auth/school/login',
        { email, password },
      ),
    );
    await firstValueFrom(
      this.http.post(this.root + 'auth/school/logout', { refreshToken: pair.refreshToken }),
    );
    const children = await firstValueFrom(
      this.http.get<Child[]>(this.root + 'parent/results/children', {
        headers: this.headers(pair.accessToken),
      }),
    );
    return { token: pair.accessToken, children };
  }
  private headers(token: string) {
    return { Authorization: 'Bearer ' + token };
  }
  view(query: Lookup, token: string) {
    return firstValueFrom(
      this.http.post<Marksheet>(this.root + 'parent/results/view', query, {
        headers: this.headers(token),
      }),
    );
  }
  pdf(query: Lookup, token: string) {
    return firstValueFrom(
      this.http.post(this.root + 'parent/results/pdf', query, {
        headers: this.headers(token),
        responseType: 'blob',
      }),
    );
  }
}

import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
@Injectable({ providedIn: 'root' })
export class LayoutService {
  private http = inject(HttpClient);
  call(path: string, method = 'GET', body?: unknown) {
    return firstValueFrom(
      this.http.request<any>(
        method,
        '/api/v1/' + (path.startsWith('schools/') ? path : 'website-builder/' + path),
        { body, timeout: 15000 },
      ),
    );
  }
}

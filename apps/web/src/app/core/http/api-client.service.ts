import { HttpClient, HttpHeaders, HttpParams, HttpRequestOptions } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type ApiQueryParams = HttpParams | { [param: string]: string | number | boolean | ReadonlyArray<string | number | boolean> };

export type ApiRequestOptions = Omit<HttpRequestOptions, 'headers' | 'params' | 'responseType'> & {
  headers?: HttpHeaders | { [header: string]: string | string[] };
  params?: ApiQueryParams;
  observe?: 'body';
  responseType?: 'json';
};

@Injectable()
export abstract class ApiClientService {
  private readonly http = inject(HttpClient);

  protected abstract readonly apiRoot: string;

  get<T>(url: string, options?: ApiRequestOptions): Observable<T> {
    return this.http.get<T>(this.resolveUrl(url), options);
  }

  getBlob(url: string, options?: ApiRequestOptions): Observable<Blob> {
    return this.http.get(this.resolveUrl(url), { ...options, responseType: 'blob' });
  }

  post<T = unknown>(url: string, body: unknown, options?: ApiRequestOptions): Observable<T> {
    return this.http.post<T>(this.resolveUrl(url), body, options);
  }

  put<T = unknown>(url: string, body: unknown, options?: ApiRequestOptions): Observable<T> {
    return this.http.put<T>(this.resolveUrl(url), body, options);
  }

  patch<T = unknown>(url: string, body: unknown, options?: ApiRequestOptions): Observable<T> {
    return this.http.patch<T>(this.resolveUrl(url), body, options);
  }

  delete<T = unknown>(url: string, options?: ApiRequestOptions): Observable<T> {
    return this.http.delete<T>(this.resolveUrl(url), options);
  }

  private resolveUrl(url: string): string {
    return `${this.apiRoot}/${url.replace(/^\/+/, '')}`;
  }
}

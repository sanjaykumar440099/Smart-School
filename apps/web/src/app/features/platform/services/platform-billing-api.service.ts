import { Injectable } from '@angular/core';
import { ApiClientService } from '../../../core/http/api-client.service';

@Injectable({ providedIn: 'root' })
export class PlatformBillingApiService extends ApiClientService {
  protected readonly apiRoot = '/api/v1/platform';
}

import { Injectable } from '@angular/core';
import { ApiClientService } from '../../../core/http/api-client.service';

@Injectable({ providedIn: 'root' })
export class FeesService extends ApiClientService {
  protected readonly apiRoot = '/api/v1/school';
}

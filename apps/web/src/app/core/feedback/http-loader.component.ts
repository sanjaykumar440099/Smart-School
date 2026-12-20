import { Component, DOCUMENT, inject } from '@angular/core';
import { AdminFeedback } from './admin-feedback.interceptor';

@Component({
  selector: 'app-http-loader',
  templateUrl: './http-loader.component.html',
  styleUrl: './http-loader.component.scss',
})
export class HttpLoaderComponent {
  readonly feedback = inject(AdminFeedback);
  readonly document = inject(DOCUMENT);
}

import { Component, inject, input, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ResultsService } from '../services/results.service';
import { Verification } from '../models/results';
@Component({
  selector: 'result-verification',
  templateUrl: './result-verification.html',
  styleUrl: './result-verification.scss',
})
export class ResultVerification {
  hi = input(false);
  doc = signal<Verification | null>(null);
  busy = signal(true);
  constructor() {
    inject(ResultsService)
      .verify(inject(ActivatedRoute).snapshot.paramMap.get('token') || '')
      .subscribe({
        next: (d) => {
          this.doc.set(d);
          this.busy.set(false);
        },
        error: () => this.busy.set(false),
      });
  }
}

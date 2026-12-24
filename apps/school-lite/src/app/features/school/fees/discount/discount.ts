import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FeeWorkspace } from '../services/fee-workspace.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'fee-discount',
  imports: [FormsModule],
  templateUrl: './discount.html',
  styleUrl: './discount.scss',
})
export class FeeDiscount {
  s = inject(FeeWorkspace);
}

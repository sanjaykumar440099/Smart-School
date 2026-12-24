import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FeeWorkspace } from '../services/fee-workspace.service';

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'fee-setup',
  imports: [FormsModule],
  templateUrl: './setup.html',
  styleUrl: './setup.scss',
})
export class FeeSetup {
  s = inject(FeeWorkspace);
}

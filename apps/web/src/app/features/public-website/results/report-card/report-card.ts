import { Component, input, inject, computed, output } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
@Component({
  selector: 'school-report-card',
  templateUrl: './report-card.html',
  styleUrls: ['./report-card.scss', './print.scss'],
})
export class ReportCard {
  html = input.required<string>();
  hi = input(false);
  printable = input(false);
  downloadable = input(false);
  download = output<void>();
  private sanitizer = inject(DomSanitizer);
  // Only the authenticated report renderer supplies this escaped document.
  // The iframe independently blocks scripts, forms, network and navigation.
  document = computed(() => this.sanitizer.bypassSecurityTrustHtml(this.html()));
  print(frame: HTMLIFrameElement) {
    if (this.printable()) frame.contentWindow?.print();
  }
  resize(frame: HTMLIFrameElement) {
    frame.style.height = (frame.contentDocument?.body.scrollHeight || 940) + 16 + 'px';
  }
}

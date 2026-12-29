import { Directive, ElementRef, InjectionToken, inject, input, signal } from '@angular/core';

// The CMS resolves private assets through authenticated HTTP. Native loading="lazy"
// only defers the browser's src request, after the blob has already downloaded.
export const DEFER_PRIVATE_IMAGES = new InjectionToken<boolean>('Defer private website images');

@Directive({
  selector: 'img[siteImage]',
  host: { '[attr.src]': 'visible() ? resolveImage()(siteImage()) || null : null' },
})
export class SiteImage {
  readonly siteImage = input.required<string>();
  readonly resolveImage = input.required<(id: string) => string>();
  readonly visible = signal(true);
  private observer?: IntersectionObserver;

  constructor() {
    if (!inject(DEFER_PRIVATE_IMAGES, { optional: true }) || typeof IntersectionObserver === 'undefined') return;
    this.visible.set(false);
    this.observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        this.visible.set(true);
        this.observer?.disconnect();
      }
    }, { rootMargin: '120px' });
    this.observer.observe(inject(ElementRef<HTMLImageElement>).nativeElement);
  }

  ngOnDestroy() {
    this.observer?.disconnect();
  }
}

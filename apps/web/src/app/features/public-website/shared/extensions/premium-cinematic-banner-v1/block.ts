import { SiteImage } from '../../site-image';
import { Component, computed, effect, input, signal } from '@angular/core';
import type { WebsiteView } from '../../site';
import type { Block } from '../../../models/site';
import type { Parts } from '../../layout-tree';

@Component({
  selector: 'school-premium-cinematic-banner',
  imports: [SiteImage],
  templateUrl: './block.html',
  styleUrl: './block.scss',
})
export class PremiumCinematicBanner {
  readonly view = input.required<WebsiteView>();
  readonly block = input.required<Block>();
  readonly parts = input.required<Parts>();
  readonly slides = computed(() =>
    this.view()
      .list('banners')
      .filter((r) => !!r['image']),
  );
  readonly index = signal(0);
  readonly active = computed(() => (this.index() < this.slides().length ? this.index() : 0));
  readonly current = computed(() => this.slides()[this.active()]);
  readonly style = computed(() => this.block().style);
  readonly buttonInk = computed(() => {
    const hex = String(this.style()['accentColor'] || '#ffda86');
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.18 ? '#000' : '#fff';
  });
  readonly stopped = signal(false);
  readonly hovering = signal(false);
  readonly reduced = signal(false);
  readonly autoplay = computed(
    () => this.view().s()['auto'] === '1' && !this.reduced() && !this.view().editing(),
  );
  private start?: { x: number; y: number };

  constructor() {
    effect((cleanup) => {
      if (typeof matchMedia !== 'function') return;
      const media = matchMedia('(prefers-reduced-motion: reduce)');
      const sync = () => this.reduced.set(media.matches);
      sync();
      media.addEventListener('change', sync);
      cleanup(() => media.removeEventListener('change', sync));
    });
    effect((cleanup) => {
      const settings = this.view().s();
      if (
        !this.autoplay() ||
        this.stopped() ||
        this.slides().length < 2 ||
        (this.hovering() && settings['pause'] === '1')
      )
        return;
      const timer = setInterval(
        () => this.step(1),
        Math.max(2, Number(settings['duration']) || 6) * 1000,
      );
      cleanup(() => clearInterval(timer));
    });
  }

  step(delta: number) {
    const size = this.slides().length;
    if (size) this.index.set((this.active() + delta + size) % size);
  }

  number(value: number) {
    return value.toLocaleString(this.view().hi() ? 'hi-IN-u-nu-deva' : 'en-IN', {
      minimumIntegerDigits: 2,
    });
  }

  touch(e: TouchEvent) {
    const point = e.touches[0];
    this.start = e.touches.length === 1 ? { x: point.clientX, y: point.clientY } : undefined;
  }

  swipe(e: TouchEvent) {
    const origin = this.start;
    this.start = undefined;
    if (!origin || !e.changedTouches.length) return;
    const point = e.changedTouches[0];
    const distance = origin.x - point.clientX;
    if (Math.abs(distance) > Math.max(45, Math.abs(origin.y - point.clientY) * 1.4)) {
      this.stopped.set(true);
      this.step(Math.sign(distance));
    }
  }
}

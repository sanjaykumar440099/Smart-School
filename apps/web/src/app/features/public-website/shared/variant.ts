import { Component, computed, input, signal, effect } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { Block, Row } from '../models/site';
import type { WebsiteView } from './site';
import type { Parts } from './layout-tree';
import { variants } from './variants';
@Component({
  selector: 'school-variant',
  imports: [NgTemplateOutlet],
  templateUrl: './variant.html',
  styleUrl: './variant.scss',
})
export class Variant {
  readonly view = input.required<WebsiteView>();
  readonly block = input.required<Block>();
  readonly parts = input.required<Parts>();
  readonly spec = computed(() =>
    variants.find((x) => x.key === this.block().key && x.version === this.block().version)!,
  );
  readonly category = computed(() => this.spec().category);
  readonly index = signal(0);
  readonly progress = signal(1);
  readonly config = computed(() => {
    const n = Number(this.block().key.slice(-2)),
      s = this.view().s();
    return {
      ...s,
      header: ['stacked', 'centered', 'transparent', 'classic'][n - 1],
      banner: ['slider', 'fullscreen', 'split', 'video', 'panorama'][n - 1],
      footer: ['three', 'four', 'dark', 'map'][n - 1],
      ...(this.category() === 'header' && n !== 4
        ? { announcement: '', announcementHi: '', phone: '', email: '' }
        : {}),
    };
  });
  readonly record = computed(
    () =>
      this.view()
        .list('sections')
        .find((x) => (x['instance'] || x['id']) === this.block().id) ??
      this.view()
        .list('sections')
        .find(
          (x) =>
            !x['instance'] &&
            (x['type'] ===
              ({ notice: 'notices', enquiry: 'contact' } as Record<string, string>)[
                this.category()
              ] ||
              x['type'] === this.category()),
        ) ??
      ({} as Row),
  );
  readonly rows = computed(() => {
    const v = this.view(),
      k = this.category(),
      source = this.spec().source;
    let rows = v.list(source);
    if (k === 'gallery' || k === 'videos')
      rows = rows.filter((x) => x[k === 'gallery' ? 'image' : 'video']);
    if (source === 'sections' && k !== 'accordion') rows = [this.record()];
    return rows.slice(0, this.block().style['limit'] || 100);
  });
  readonly carousel = computed(() =>
    ['events-03', 'gallery-03', 'faculty-02', 'testimonials-01', 'notice-03'].includes(
      this.block().key,
    ),
  );
  readonly visible = computed(() =>
    this.carousel() ? this.rows().slice(this.index(), this.index() + 1) : this.rows(),
  );
  next(step: number) {
    this.index.update((x) => (x + step + this.rows().length) % this.rows().length);
  }
  count(value: string) {
    return /^\d+$/.test(value) ? Math.round(+value * this.progress()) : value;
  }
  constructor() {
    effect((clean) => {
      if (
        this.block().key !== 'statistics-01' ||
        matchMedia('(prefers-reduced-motion: reduce)').matches
      )
        return;
      const start = performance.now();
      const timer = setInterval(() => {
        const p = Math.min(1, (performance.now() - start) / 1200);
        this.progress.set(p);
        if (p === 1) clearInterval(timer);
      }, 32);
      clean(() => clearInterval(timer));
    });
  }
}

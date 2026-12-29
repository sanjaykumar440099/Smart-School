import { SiteImage } from './site-image';
import { Component, computed, input, signal, effect } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { Block, Row } from '../models/site';
import type { WebsiteView } from './site';
import type { Parts } from './layout-tree';
import { variants } from './variants';
@Component({
  selector: 'school-variant',

  imports: [SiteImage, NgTemplateOutlet],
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
  readonly album=signal('');
  readonly premium=computed(()=>this.view().premium());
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
    if(this.premium()){

      if(k==='about'&&!rows[0]?.['title'])rows=v.list('sections').filter(r=>r['type']==='welcome').slice(0,1);
      if(k==='gallery'&&this.album())rows=rows.filter(r=>r['album']===this.album());
      if(k==='events'){
        const today=v.today();
        rows=rows.filter(r=>(r['end']||r['start'])>=today).sort((a,b)=>a['start'].localeCompare(b['start']));
      }
    }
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
  heading(k:string){
    const labels:Record<string,[string,string]>={
    principal:["Principal’s message","प्रधानाचार्य का संदेश"],academics:['Academic programs','शैक्षणिक कार्यक्रम'],links:['Why choose our school','हमारा विद्यालय क्यों चुनें'],facilities:['Campus facilities','परिसर की सुविधाएँ'],notice:['Notice board','सूचना पट्ट'],news:['Latest news','ताज़ा समाचार'],gallery:['Life on campus','परिसर की झलकियाँ'],events:['Upcoming events','आगामी कार्यक्रम'],testimonials:['Parent voices','अभिभावकों के अनुभव'],achievements:['Student achievements','विद्यार्थियों की उपलब्धियाँ']};
    return labels[k]?this.view().tr(...labels[k]):'';
  }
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

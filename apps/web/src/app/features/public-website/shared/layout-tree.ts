import { extensions } from './extensions';
import { Component, effect, input, signal, Type, TemplateRef } from '@angular/core';
import { NgTemplateOutlet, NgComponentOutlet, NgStyle } from '@angular/common';
import type { WebsiteView } from './site';
import type { Block } from '../models/site';
import { variants } from './variants';
export type Parts = Record<string, TemplateRef<unknown>>;
export const loaders: Record<string, () => Promise<Type<unknown>>> = Object.fromEntries(
  variants.map((v) => [v.key + '@' + v.version, () => import('./variant').then((m) => m.Variant)]),
);
Object.assign(loaders, extensions);
@Component({
  selector: 'layout-tree',
  imports: [NgTemplateOutlet, NgComponentOutlet, NgStyle],
  templateUrl: './layout-tree.html',
  styleUrl: './layout-tree.scss',
})
export class LayoutTree {
  readonly view = input.required<WebsiteView>();
  readonly parts = input.required<Parts>();
  readonly types = signal<Record<string, Type<unknown>>>({});
  constructor() {
    const requested = new Set<string>();
    effect(() => {
      const visit = (n: Block) => {
        const key = n.key + '@' + n.version;
        if (n.columns) n.columns.flat().forEach(visit);
        else if (!requested.has(key) && loaders[key]) {
          requested.add(key);
          loaders[key]()
            .then((t) => this.types.update((x) => ({ ...x, [key]: t })))
            .catch(() => console.warn('Unavailable component', key));
        }
      };
      this.view().blocks().forEach(visit);
    });
  }
  known(n: Block) {
    return !!loaders[n.key + '@' + n.version];
  }
  drop(event: DragEvent, list: Block[], index: number) {
    if (!this.view().editing()) return;
    event.preventDefault();
    event.stopPropagation();
    this.view().move.emit({ event, list, index });
  }
  select(e: MouseEvent, n: Block) {
    if (this.view().editing()) {
      e.preventDefault();
      e.stopPropagation();
      this.view().pick.emit(n);
    }
  }
  drag(e: DragEvent, n: Block) {
    if (!this.view().editing()) return;
    e.stopPropagation();
    e.dataTransfer?.setData('text/plain', 'move:' + n.id);
  }
  grid(n: Block) {
    return n.widths?.map((x) => 'minmax(0,' + x + 'fr)').join(' ');
  }
  styles(n: Block) {
    const s = n.style,
      px = (k: string) => (s[k] == null ? null : s[k] + 'px');
    const image = this.view().banner()?.['image'],
      opacity = (s['overlay'] ?? 30) / 100;
    const shade = 'rgba(0,0,0,' + opacity + ')';
    return {
      padding: px('padding'),
      margin: px('margin'),
      maxWidth: px('maxWidth'),
      minHeight: px('minHeight'),
      borderRadius: px('radius'),
      backgroundColor: s['background'],
      color: s['color'],
      textAlign: s['align'],
      fontFamily: s['font'],
      fontSize: px('fontSize'),
      border: s['border'] ? px('border') + ' solid currentColor' : null,
      boxShadow:
        s['shadow'] === 'soft'
          ? '0 6px 25px #15245115'
          : s['shadow'] === 'deep'
            ? '0 12px 30px #15245140'
            : null,
      backgroundImage:
        (s['image'] === 'banner' || n.key === 'statistics-02') && image
          ? 'linear-gradient(' + shade + ',' + shade + '),url("' + this.view().media()(image) + '")'
          : null,
    };
  }
}

import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { PremiumCinematicBanner } from './block';
import type { Row } from '../../../models/site';

function render(rows: Row[], hi = false) {
  const fixture = TestBed.createComponent(PremiumCinematicBanner);
  fixture.componentRef.setInput('block', { style: { motion: 'still', focus: 'right' } });
  fixture.componentRef.setInput('parts', {});
  fixture.componentRef.setInput('view', {
    list: () => rows,
    hi: () => hi,
    editing: () => false,
    preview: () => false,
    s: () => ({ auto: '0', dots: '1', arrows: '1' }),
    media: () => (id: string) => '/assets/' + id,
    text: (r: Row, k = 'title') => (hi && r[k + 'Hi']) || r[k] || '',
    tr: (en: string, hindi: string) => (hi ? hindi : en),
    href: (r: Row) => r['url'],
    navigate: vi.fn(),
  });
  fixture.detectChanges();
  return fixture;
}

describe('Premium cinematic banner', () => {
  const first = {
    id: 'one',
    image: 'one.webp',
    mobile: 'portrait.webp',
    title: 'Discover',
    titleHi: 'खोजें',
    alt: 'Campus',
  };
  it('uses Hindi, mobile art direction and single-image mode', () => {
    const el = render([first], true).nativeElement;
    expect(el.querySelector('h1').textContent).toContain('खोजें');
    expect(el.querySelector('source').srcset).toContain('portrait.webp');
    expect(el.querySelector('img').style.objectPosition).toMatch(/^right( center)?$/);
    expect(el.querySelector('.rail')).toBeNull();
  });
  it('wraps backwards and forwards and ignores records without images', () => {
    const f = render([first, { id: 'empty' }, { id: 'two', image: 'two.webp', title: 'Learn' }]);
    f.nativeElement.querySelector('button[aria-label="Previous slide"]').click();
    f.detectChanges();
    expect(f.nativeElement.querySelector('h1').textContent).toBe('Learn');
    f.nativeElement.querySelector('button[aria-label="Next slide"]').click();
    f.detectChanges();
    expect(f.nativeElement.querySelector('h1').textContent).toBe('Discover');
    expect(f.componentInstance.stopped()).toBe(true);
  });
  it('hides empty public banners', () => {
    expect(render([]).nativeElement.querySelector('section')).toBeNull();
  });
});

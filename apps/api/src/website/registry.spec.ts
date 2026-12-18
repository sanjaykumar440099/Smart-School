import { it, expect, describe } from 'vitest';
import {
  blank,
  check,
  protect,
  registry,
  latestComponents,
  type Block,
} from './registry.js';

const node = (key: string): Block => ({
  id: 'section-1',
  key,
  version: 1,
  locked: false,
  editable: [],
  hide: [],
  style: {},
});
const page = (...blocks: Block[]) => ({
  schemaVersion: 1,
  pages: [{ slug: 'home', blocks }],
});
describe('Website builder', () => {
  it('accepts the premium category and rejects unknown layout categories', () => {
    const design = page(node('academics-01'));
    expect(() => check({ ...design, category: 'Premium' })).not.toThrow();
    expect(() => check({ ...design, category: 'Unknown' })).toThrow();
    expect(() => check(page(node('news-01')))).not.toThrow();
  });
  it('keeps older component contracts available while offering the newest revision', () => {
    const original = registry[0];
    const next = { ...original, version: 2, fields: ['title'] };
    const all = [next, registry[1], original];
    expect(latestComponents(all)).toEqual([next, registry[1]]);
    expect(all[2]).toBe(original);
    expect(() => check(page(node(original.key)))).not.toThrow();
  });
  it('accepts the initial registry and keeps version keys unique', () => {
    expect(registry.length).toBeGreaterThanOrEqual(50);
    expect(new Set(registry.map((x) => x.key + '@' + x.version)).size).toBe(
      registry.length,
    );
    for (const c of registry)
      expect(() =>
        check(page({ ...node(c.key), version: c.version, editable: c.fields })),
      ).not.toThrow();
  });
  it('validates cinematic controls without changing the original banner contract', () => {
    const banner = node('premium-cinematic-banner');
    const spec = registry.find((c) => c.key === banner.key)!;
    expect(spec.source).toBe('banners');
    expect(() =>
      check(page({ ...banner, style: spec.defaultConfig })),
    ).not.toThrow();
    const invalidStyles: Block['style'][] = [
      { framing: 'compact' },
      { motion: 'flash' },
      { focus: 'url(x)' },
      { accentColor: 'red' },
    ];
    for (const style of invalidStyles) {
      expect(() => check(page({ ...banner, style }))).toThrow();
    }
    expect(() =>
      check(page({ ...node('banner-01'), style: { motion: 'still' } })),
    ).toThrow();
    const original = blank('School');
    const updated = structuredClone(original);
    updated.lists.banners.push({ id: 'two', image: 'new' });
    expect(() =>
      protect(page({ ...banner, editable: spec.fields }), original, updated),
    ).not.toThrow();
    expect(() =>
      protect(page({ ...banner, locked: true }), original, updated),
    ).toThrow();
  });
  it('rejects duplicate instances and unsupported structure or styling', () => {
    const b = node('events-01');
    for (const bad of [
      page(b, b),
      page({ ...b, style: { background: 'url(unsafe)' } }),
      page({ ...b, version: 0 }),
      page({ ...b, columns: [] }),
      page({ ...node('row'), columns: [[], []], widths: [20, 20] }),
      page({ ...b, editable: ['image', 'image'] }),
      page({ ...b, style: { script: 'alert(0)' } }),
    ])
      expect(() => check(bad)).toThrow();
  });
  it('allows only delegated edits without leaking permissions between records', () => {
    const before = blank('School');
    before.lists.events.push({
      id: 'event-1',
      title: 'Before',
      description: 'Original',
    });
    const after = structuredClone(before);
    after.lists.events[0].title = 'After';
    const block = { ...node('events-01'), editable: ['title'] };
    expect(() => protect(page(block), before, after)).not.toThrow();
    expect(() =>
      protect(page({ ...block, locked: true }), before, after),
    ).toThrow();
    after.lists.events[0].descriptionHi = 'नया';
    expect(() => protect(page(block), before, after)).toThrow();
  });
});

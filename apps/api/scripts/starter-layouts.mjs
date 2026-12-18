import { registry, check } from '../dist/website/registry.js';
import { randomUUID } from 'node:crypto';
export const starters = [
  [
    'Academic Excellence',
    'header-01 banner-01 about-01 principal-01+notice-01 admissions-01 facilities-02 events-01 gallery-01 statistics-01 testimonials-02 enquiry-01 footer-01',
  ],
  [
    'International Academy',
    'header-03 banner-02 statistics-02 about-02 faculty-02 events-02 notice-03 facilities-01 admissions-01 gallery-02 contact-01 footer-03',
  ],
  [
    'Little Learners',
    'header-02 banner-03 about-03 facilities-01 gallery-03 events-03 notice-02 admissions-01 testimonials-01 faculty-01 enquiry-01 footer-02',
  ],
  [
    'Digital Campus',
    'header-04 banner-05 statistics-01 notice-03+principal-02 events-03 admissions-01 facilities-02 downloads-01 gallery-01 enquiry-01 footer-03',
  ],
  [
    'Green Campus',
    'header-02 banner-01 about-01 gallery-02 facilities-02 events-02 principal-02+notice-01 achievements-01 admissions-01 enquiry-01 footer-04',
  ],
];
export function starter(index) {
  const node = (key) => ({
    key,
    id: randomUUID(),
    version: 1,
    style: {},
    hide: [],
    locked: false,
    editable: registry.find((c) => c.key === key)?.fields || [],
  });
  const blocks = starters[index][1]
    .split(' ')
    .map((k) =>
      k.includes('+')
        ? {
            ...node('row'),
            columns: k.split('+').map((key) => [node(key)]),
            widths: [50, 50],
            style: { gap: 20, padding: 26, background: '#f0f5fa' },
          }
        : node(k),
    );
  return check({ schemaVersion: 1, pages: [{ slug: 'home', blocks }] }, true);
}

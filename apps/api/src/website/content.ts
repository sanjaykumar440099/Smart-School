import { BadRequestException } from '@nestjs/common';
export type Row = Record<string, string>;
export interface Site {
  settings: Row;
  lists: Record<string, Row[]>;
}
const fonts = [
  'Poppins',
  'Playfair Display',
  'Georgia',
  'Arial',
  'Verdana',
  'Trebuchet MS',
  'system-ui',
];
const sections =
  'hero welcome about principal vision statistics academics facilities admissions news events notices achievements faculty gallery videos testimonials links history downloads disclosures contact map'.split(
    ' ',
  );
export const contentSchema = {
  sections,
  options: {
    headingFont: fonts,
    bodyFont: fonts,
    button: ['square', 'soft', 'pill'],
    language: ['en', 'hi'],
    position: ['header', 'footer'],
    layout: ['cards', 'wide', 'split'],
    align: ['left', 'center', 'right'],
    effect: ['fade', 'slide'],
    column: ['1', '2', '3', '4'],
  },
  colors: [
    'primary',
    'secondary',
    'accent',
    'background',
    'headerColor',
    'footerColor',
    'footerText',
  ],
  required: {
    settings: ['title'],
    pages: ['title', 'slug'],
    menus: ['title', 'position'],
    banners: ['title', 'image', 'alt'],
    sections: ['type', 'title'],
    media: ['album', 'title'],
    other: ['title'],
  },
};
export const collections =
  'menus banners sections pages principal history vision academics admissions facilities faculty albums media news events notices achievements testimonials downloads disclosures social statistics links'.split(
    ' ',
  );
const localized =
  'title tagline affiliation address announcement about copyright privacy terms description subtitle buttonText alt venue category seoTitle seoDescription heading'
    .split(' ')
    .flatMap((x) => [x, x + 'Hi']);
const common = new Set([
  ...localized,
  ...'image logo favicon mobile cover document url video map phone email'.split(
    ' ',
  ),
]);
export const legacyKeys = ['header', 'footer', 'gallery', 'banner'] as const;
const settingsKeys = new Set([
  ...common,
  ...legacyKeys,
  ...contentSchema.colors,
  ...'headingFont bodyFont button radius language duration effect auto arrows dots pause login apply sticky'.split(
    ' ',
  ),
  'footerLogo',
  'admissionUrl',
  'footerAbout',
  'footerAboutHi',
  'footerAddress',
  'footerAddressHi',
  'footerEmail',
  'footerPhone',
  'scroll',
  'keywords',
  'columns',
  'footerMap',
  'footerHeading',
  'footerHeadingHi',
]);
const itemKeys = new Set([
  ...common,
  ...'instance id active public parent position column blank page slug album align overlay opacity textColor background start end time endTime featured pinned priority type layout value bannerImage images'.split(
    ' ',
  ),
]);
const assetKeys = new Set(
  'image logo favicon mobile cover document footerLogo bannerImage'.split(' '),
);
const reject = (msg: string): never => {
  throw new BadRequestException(msg);
};
export function assets(site: Site) {
  const result = new Set<string>();
  for (const row of [site.settings, ...Object.values(site.lists).flat()])
    for (const [k, v] of Object.entries(row)) {
      if (v && assetKeys.has(k)) result.add(v);
      if (k === 'images' && v) v.split(',').forEach((x) => result.add(x));
    }
  return [...result];
}
export function validate(site: Site) {
  const t = contentSchema;
  if (
    !site ||
    !site.settings ||
    !site.lists ||
    Object.keys(site).some((k) => !['settings', 'lists'].includes(k)) ||
    Object.keys(site.lists).some((k) => !collections.includes(k))
  )
    reject('Invalid site');
  const ids = new Set<string>(),
    slugs = new Set<string>();
  for (const group of ['settings', ...collections]) {
    const rows = group === 'settings' ? [site.settings] : site.lists[group];
    if (!Array.isArray(rows) || rows.length > 500) reject('Invalid ' + group);
    for (const r of rows) {
      if (!r || typeof r !== 'object' || Array.isArray(r)) reject(group);
      for (const [k, v] of Object.entries(r)) {
        if (
          !(group === 'settings' ? settingsKeys : itemKeys).has(k) ||
          typeof v !== 'string' ||
          v.length > (k.startsWith('description') ? 40000 : 1500)
        )
          reject('Invalid ' + k);
        if (!v) continue;
        if (
          ['url', 'admissionUrl'].includes(k) &&
          !/^(https?:\/\/[^\s\\]+|#[\w-]+|\/(?!\/)[\w/-]*)$/i.test(v)
        )
          reject('Invalid link');
        if (
          k === 'video' &&
          !/^https:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|vimeo\.com\/)[\w-]+$/.test(
            v,
          )
        )
          reject('Use a YouTube or Vimeo link');
        if (
          ['map', 'footerMap'].includes(k) &&
          !/^https:\/\/www\.google\.com\/maps\/embed\?[^\s]+$/.test(v)
        )
          reject('Use Google Maps embed URL');
        if (
          [...t.colors, 'overlay', 'textColor'].includes(k) &&
          !/^#[\da-f]{6}$/i.test(v)
        )
          reject('Invalid colour');
        if (
          Object.hasOwn(t.options, k) &&
          !(t.options as Record<string, string[]>)[k].includes(v)
        )
          reject('Invalid ' + k);
        if (
          ['radius', 'duration', 'opacity', 'columns'].includes(k) &&
          (!/^\d+$/.test(v) || +v > 100)
        )
          reject(k);
        if (
          ['start', 'end'].includes(k) &&
          (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v)))
        )
          reject('Invalid date');
        if (
          ['time', 'endTime'].includes(k) &&
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)
        )
          reject('Invalid time');
      }
      const required =
        (t.required as Record<string, string[]>)[group] ?? t.required.other;
      for (const key of required)
        if (!r[key]?.trim()) reject(group + ' requires ' + key);
      if (group === 'settings') continue;
      if (!/^[a-zA-Z0-9-]{1,80}$/.test(r.id || '') || ids.has(r.id))
        reject('Duplicate item');
      ids.add(r.id);
      if (r.end && r.start > r.end) reject('Invalid date range');
      if (group === 'sections' && !sections.includes(r.type))
        reject('Unsupported section');
      if (group === 'pages') {
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.slug) || slugs.has(r.slug))
          reject('Invalid or duplicate page slug');
        slugs.add(r.slug);
      }
      if (
        group === 'media' &&
        (!site.lists.albums.some((x) => x.id === r.album) ||
          (!r.image && !r.video))
      )
        reject('Album and media required');
      if (group === 'menus') {
        if (
          !r.page &&
          !r.url &&
          !r.document &&
          !rows.some((x) => x.parent === r.id)
        )
          reject('Add a menu destination');
        if (r.page && !site.lists.pages.some((x) => x.id === r.page))
          reject('Missing page');
      }
      if (['menus', 'pages'].includes(group)) {
        let next = r.parent;
        const seen = new Set([r.id]);
        while (next) {
          const parent = rows.find((x) => x.id === next);
          if (!parent || seen.has(next) || parent.position !== r.position)
            throw new BadRequestException('Invalid parent');
          seen.add(next);
          next = parent.parent;
        }
      }
    }
  }
  if (
    assets(site).some(
      (v) =>
        !/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(
          v,
        ),
    )
  )
    reject('Invalid media');
}
export function renderable(input: Site, components=false) {
  const site = structuredClone(input),
    lists = site.lists;
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Kolkata',
  }).format(new Date());
  for (const k of collections)
    lists[k] = lists[k].filter(
      (r) =>
        r.active === '1' &&
        r.public === '1' &&
        (!['notices', 'banners'].includes(k) ||
          ((!r.start || r.start <= today) && (!r.end || r.end >= today))),
    );
  for (const k of ['pages', 'menus']) {
    if (k === 'menus')
      lists[k] = lists[k].filter(
        (x) => !x.page || lists.pages.some((p) => p.id === x.page),
      );
    while (
      lists[k].some((x) => x.parent && !lists[k].some((p) => p.id === x.parent))
    )
      lists[k] = lists[k].filter(
        (x) => !x.parent || lists[k].some((p) => p.id === x.parent),
      );
  }
  lists.media = lists.media.filter((x) =>
    lists.albums.some((a) => a.id === x.album),
  );

  if (!components && site.settings.banner !== 'video')
    for (const b of lists.banners) delete b.video;

  return site;
}
